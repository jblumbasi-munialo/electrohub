let firebaseReady = false;
let auth = null;
let db = null;
let products = [];
let cart = [];
let userFavorites = [];
let compareList = [];
let currentCategory = 'all';
let searchTerm = '';
let sortMode = 'default';
let priceMin = null;
let priceMax = null;
let currentSupplier = 'all';

const $ = (id) => document.getElementById(id);

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function openModal(id) {
  const modal = $(id);
  if (modal) modal.style.display = 'flex';
}

function closeModal(id) {
  const modal = $(id);
  if (modal) modal.style.display = 'none';
}

function saveCart() {
  localStorage.setItem('electrohub_cart', JSON.stringify(cart));
}

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem('electrohub_cart') || '[]');
    cart = Array.isArray(saved)
      ? saved.filter(item => products.some(product => String(product.id) === String(item.id)))
      : [];
  } catch (error) {
    cart = [];
  }
  cart.forEach(item => {
    const product = products.find(candidate => String(candidate.id) === String(item.id));
    if (product) {
      item.name = product.name;
      item.priceKES = Number(product.priceKES);
      item.image = product.image || product.images?.[0] || '';
      item.quantity = Math.max(1, Number.parseInt(item.quantity, 10) || 1);
    }
  });
  updateCartUI();
}

function updateCartUI() {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  if ($('cartCount')) $('cartCount').textContent = count;
  if ($('cartItemsList')) {
    $('cartItemsList').innerHTML = cart.length
      ? cart.map(item => `
          <li>
            <span>${escapeHTML(item.name)} (x${item.quantity})</span>
            <span>KES ${(item.priceKES * item.quantity).toLocaleString()}
              <i class="fas fa-trash-alt" style="color:#c62828;cursor:pointer;margin-left:0.5rem;" onclick="window.removeFromCart(${item.id})"></i>
            </span>
          </li>`).join('')
      : '<li style="justify-content:center;color:#666;">Your cart is empty.</li>';
  }
  const total = cart.reduce((sum, item) => sum + item.priceKES * item.quantity, 0);
  if ($('cartTotal')) $('cartTotal').textContent = `Total: KES ${total.toLocaleString()}`;
  if ($('placeOrderBtn')) $('placeOrderBtn').disabled = cart.length === 0;
}

async function initializeFirebase() {
  try {
    if (!window.firebase) throw new Error('Firebase scripts are unavailable.');
    const response = await fetch('/api/config');
    if (!response.ok) throw new Error('Firebase configuration request failed.');
    const config = await response.json();
    if (!config.apiKey) throw new Error('Invalid Firebase configuration.');
    if (!firebase.apps?.length) firebase.initializeApp(config);
    auth = firebase.auth();
    db = firebase.firestore();
    firebaseReady = true;
    setupAuthObserver();
  } catch (error) {
    console.warn('Firebase is unavailable; storefront will run in catalog mode.', error);
  }
}

function setupAuthObserver() {
  if (!auth) return;
  auth.onAuthStateChanged(async user => {
    if (user) {
      $('userIcon').className = 'fas fa-user-check';
      $('userIcon').title = `Profile (${user.email})`;
      try {
        const snapshot = await db.collection('users').doc(user.uid).get();
        userFavorites = snapshot.exists && Array.isArray(snapshot.data().favorites)
          ? snapshot.data().favorites
          : [];
      } catch (error) {
        userFavorites = [];
      }
    } else {
      $('userIcon').className = 'far fa-user';
      $('userIcon').title = 'Login / Profile';
      userFavorites = [];
    }
    updateWishlistUI();
    renderProducts();
  });
}

async function loadProducts() {
  if ($('productGrid')) $('productGrid').innerHTML = '<div class="spinner"></div>';
  if ($('popularGrid')) $('popularGrid').innerHTML = '<div class="spinner"></div>';
  try {
    const response = await fetch('/api/products');
    if (!response.ok) throw new Error('Product API unavailable.');
    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0) throw new Error('No products returned.');
    products = data.map(product => ({
      ...product,
      id: Number(product.id),
      priceKES: Number(product.priceKES || 0),
      rating: Number(product.rating || 4.5),
      images: Array.isArray(product.images)
        ? product.images
        : (product.image ? [product.image] : [])
    }));
  } catch (error) {
    console.warn('Unable to load server catalog.', error);
    try {
      const fallbackResponse = await fetch('/products.json');
      const fallback = await fallbackResponse.json();
      products = Array.isArray(fallback)
        ? fallback.map(product => ({
            ...product,
            id: Number(product.id),
            priceKES: Number(product.priceKES || 0),
            rating: Number(product.rating || 4.5),
            images: Array.isArray(product.images)
              ? product.images
              : (product.image ? [product.image] : [])
          }))
        : [];
    } catch (fallbackError) {
      products = [];
    }
  }
  populateCategories();
  populateSuppliers();
  applyFiltersAndSort();
  populateSearchSuggestions();
  loadCart();
  loadPopularProducts();
}

function populateCategories() {
  const categories = [...new Set(products.map(product => product.category).filter(Boolean))];
  $('categoryList').innerHTML = [
    '<li data-category="all"><i class="fas fa-th-large"></i> All</li>',
    ...categories.map(category =>
      `<li data-category="${escapeHTML(category)}"><i class="fas fa-tag"></i> ${escapeHTML(category)}</li>`
    )
  ].join('');
  document.querySelectorAll('[data-category]').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('[data-category]').forEach(candidate => candidate.style.fontWeight = 'normal');
      item.style.fontWeight = 'bold';
      currentCategory = item.dataset.category;
      applyFiltersAndSort();
    });
  });
}

function populateSuppliers() {
  const suppliers = [...new Set(products.map(product => product.supplier).filter(Boolean))];
  $('supplierSelect').innerHTML = [
    '<option value="all">All Suppliers</option>',
    ...suppliers.map(supplier =>
      `<option value="${escapeHTML(supplier)}">${escapeHTML(supplier)}</option>`
    )
  ].join('');
  $('supplierSelect').value = 'all';
  $('supplierSelect').addEventListener('change', event => {
    currentSupplier = event.target.value;
    applyFiltersAndSort();
  });
}

function populateSearchSuggestions() {
  if (!$('productSuggestions')) return;
  $('productSuggestions').innerHTML = products
    .map(product => `<option value="${escapeHTML(product.name)}"></option>`)
    .join('');
}

function applyFiltersAndSort() {
  let filtered = products.filter(product => {
    const matchesCategory = currentCategory === 'all' || product.category === currentCategory;
    const searchable = [product.name, product.category, product.supplier, product.description]
      .filter(Boolean).join(' ').toLowerCase();
    const matchesSearch = searchable.includes(searchTerm.toLowerCase());
    const matchesPrice =
      (priceMin === null || priceMin === '' || product.priceKES >= Number(priceMin)) &&
      (priceMax === null || priceMax === '' || product.priceKES <= Number(priceMax));
    const matchesSupplier = currentSupplier === 'all' || product.supplier === currentSupplier;
    return matchesCategory && matchesSearch && matchesPrice && matchesSupplier;
  });
  if (sortMode === 'price_asc') filtered.sort((a, b) => a.priceKES - b.priceKES);
  if (sortMode === 'price_desc') filtered.sort((a, b) => b.priceKES - a.priceKES);
  if (sortMode === 'rating_desc') filtered.sort((a, b) => b.rating - a.rating);
  if (sortMode === 'name_asc') filtered.sort((a, b) => a.name.localeCompare(b.name));
  if ($('productResultsStatus')) {
    $('productResultsStatus').textContent = filtered.length
      ? `Showing ${filtered.length} of ${products.length} products.`
      : 'No products match. Try changing or clearing your filters.';
  }
  renderProducts(filtered);
}

function renderProducts(filtered = null) {
  const display = filtered || products;
  if (!$('productGrid')) return;
  if (!display.length) {
    $('productGrid').innerHTML = '<p style="color:#666;">No products match your current filters.</p>';
    return;
  }
  $('productGrid').innerHTML = display.map(product => {
    const isFavorite = userFavorites.includes(product.id);
    const isCompared = compareList.includes(product.id);
    const firstImage = product.images?.[0] || product.image;
    return `
      <div class="product-card" onclick="window.openDetailModal(${product.id})">
        <div class="product-img">
          <img src="${escapeHTML(firstImage)}" alt="${escapeHTML(product.name)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" />
          <i class="fas ${escapeHTML(product.icon || 'fa-box')} fallback-icon" style="display:none;"></i>
          <div class="fav-btn ${isFavorite ? 'active' : ''}" onclick="event.stopPropagation(); window.toggleFavorite(${product.id})">
            <i class="${isFavorite ? 'fas' : 'far'} fa-heart"></i>
          </div>
          <input type="checkbox" class="compare-checkbox" data-id="${product.id}" onchange="window.toggleCompare(${product.id})" onclick="event.stopPropagation();" ${isCompared ? 'checked' : ''}>
        </div>
        <div class="product-info">
          <div class="product-name" title="${escapeHTML(product.name)}">${escapeHTML(product.name)}</div>
          <div class="product-price">KES ${product.priceKES.toLocaleString()}</div>
          <div class="product-meta">
            <span><i class="fas fa-tag"></i> ${escapeHTML(product.category)}</span>
            <span><i class="fas fa-star" style="color:#ffb300;"></i> ${product.rating || 4.5}</span>
          </div>
          <button class="add-to-cart" onclick="event.stopPropagation(); window.addToCart(${product.id})">
            <i class="fas fa-cart-plus"></i> Add to Cart
          </button>
        </div>
      </div>`;
  }).join('');
}

async function loadPopularProducts() {
  const popular = [...products].sort((a, b) =>
    (Number(b.rating) || 0) - (Number(a.rating) || 0) ||
    (Number(b.priceKES) || 0) - (Number(a.priceKES) || 0)
  ).slice(0, 6);
  if (!$('popularGrid')) return;
  $('popularGrid').innerHTML = popular.length
    ? popular.map(product => {
        const isFavorite = userFavorites.includes(product.id);
        return `
          <div class="product-card" onclick="window.openDetailModal(${product.id})">
            <div class="product-img">
              <img src="${escapeHTML(product.images?.[0] || product.image)}" alt="${escapeHTML(product.name)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" />
              <i class="fas ${escapeHTML(product.icon || 'fa-box')} fallback-icon" style="display:none;"></i>
              <div class="fav-btn ${isFavorite ? 'active' : ''}" onclick="event.stopPropagation(); window.toggleFavorite(${product.id})">
                <i class="${isFavorite ? 'fas' : 'far'} fa-heart"></i>
              </div>
            </div>
            <div class="product-info">
              <div class="product-name">${escapeHTML(product.name)}</div>
              <div class="product-price">KES ${product.priceKES.toLocaleString()}</div>
              <button class="add-to-cart" onclick="event.stopPropagation(); window.addToCart(${product.id})">Add to Cart</button>
            </div>
          </div>`;
      }).join('')
    : '<p>No trending items yet.</p>';
}

async function saveFavorites() {
  if (!firebaseReady || !auth?.currentUser) return;
  await db.collection('users').doc(auth.currentUser.uid).set({
    email: auth.currentUser.email,
    name: auth.currentUser.displayName || '',
    favorites: userFavorites
  }, { merge: true });
}

function toggleFavorite(productId) {
  const index = userFavorites.indexOf(productId);
  if (index >= 0) userFavorites.splice(index, 1);
  else userFavorites.push(productId);
  saveFavorites().catch(error => console.warn('Unable to save favorites.', error));
  updateWishlistUI();
  renderProducts();
  loadPopularProducts();
}

function updateWishlistUI() {
  const count = $('wishlistCount');
  if (count) {
    count.style.display = userFavorites.length ? 'inline' : 'none';
    count.textContent = userFavorites.length;
  }
  if (!$('wishlistContent')) return;
  const favorites = products.filter(product => userFavorites.includes(product.id));
  $('wishlistContent').innerHTML = favorites.length
    ? favorites.map(product => `
        <div style="display:flex;align-items:center;gap:1rem;margin-bottom:0.8rem;">
          <img src="${escapeHTML(product.images?.[0] || product.image)}" alt="${escapeHTML(product.name)}" loading="lazy" style="width:50px;height:50px;object-fit:cover;border-radius:8px;" />
          <span style="flex:1;">${escapeHTML(product.name)}</span>
          <span style="font-weight:700;">KES ${product.priceKES.toLocaleString()}</span>
          <i class="fas fa-trash-alt" style="color:#c62828;cursor:pointer;" onclick="window.toggleFavorite(${product.id})"></i>
        </div>`).join('')
    : '<p>No favorites yet.</p>';
}

function addToCart(productId) {
  const product = products.find(candidate => candidate.id === productId);
  if (!product) return;
  const existing = cart.find(item => item.id === productId);
  if (existing) existing.quantity += 1;
  else cart.push({ ...product, quantity: 1 });
  saveCart();
  updateCartUI();
  incrementProductCounter(productId);
  loadPopularProducts();
}

function removeFromCart(productId) {
  cart = cart.filter(item => item.id !== productId);
  saveCart();
  updateCartUI();
}

async function incrementProductCounter(productId) {
  if (!firebaseReady) return;
  const reference = db.collection('productCounters').doc(String(productId));
  try {
    await db.runTransaction(async transaction => {
      const snapshot = await transaction.get(reference);
      if (snapshot.exists) {
        transaction.update(reference, { count: firebase.firestore.FieldValue.increment(1) });
      } else {
        transaction.set(reference, { count: 1 });
      }
    });
  } catch (error) {
    console.warn('Unable to update trending counter.', error);
  }
}

function toggleCompare(productId) {
  const index = compareList.indexOf(productId);
  if (index >= 0) compareList.splice(index, 1);
  else if (compareList.length < 4) compareList.push(productId);
  else return alert('You can compare a maximum of 4 products.');
  updateCompareUI();
  renderProducts();
}

function updateCompareUI() {
  const count = compareList.length;
  if ($('compareBar')) $('compareBar').style.display = count ? 'flex' : 'none';
  if ($('compareCount')) $('compareCount').textContent = count;
  if ($('compareSelectedCount')) $('compareSelectedCount').textContent = count;
  if ($('compareBtn')) $('compareBtn').style.display = count ? 'inline-block' : 'none';
  document.querySelectorAll('.compare-checkbox').forEach(input => {
    input.checked = compareList.includes(Number(input.dataset.id));
  });
}

function clearCompare() {
  compareList = [];
  updateCompareUI();
  renderProducts();
}

function openCompareModal() {
  if (compareList.length < 2) return alert('Select at least two products to compare.');
  const selected = products.filter(product => compareList.includes(product.id));
  const features = [
    ['Price', product => `KES ${product.priceKES.toLocaleString()}`],
    ['Rating', product => String(product.rating || '4.5')],
    ['Category', product => product.category || 'N/A'],
    ['Supplier', product => product.supplier || 'ElectroHub'],
    ['Description', product => product.description || 'No description']
  ];
  $('compareTable').innerHTML = `
    <table style="width:100%;border-collapse:collapse;">
      <tr><th>Feature</th>${selected.map(product => `<th>${escapeHTML(product.name)}</th>`).join('')}</tr>
      ${features.map(([label, formatter]) =>
        `<tr><td style="font-weight:bold;">${label}</td>${selected.map(product =>
          `<td>${escapeHTML(formatter(product))}</td>`).join('')}</tr>`
      ).join('')}
    </table>`;
  openModal('compareModal');
}

function openDetailModal(productId) {
  const product = products.find(candidate => candidate.id === productId);
  if (!product) return;
  const images = product.images?.length ? product.images : (product.image ? [product.image] : []);
  $('detailContent').innerHTML = `
    <div style="text-align:center;">
            ${images.length
        ? `<img src="${escapeHTML(images[0])}" alt="${escapeHTML(product.name)}" loading="lazy" style="max-width:100%;max-height:300px;border-radius:12px;" />`
        : ''}
      <h2 style="margin-top:1rem;">${escapeHTML(product.name)}</h2>
      <p style="font-size:1.4rem;font-weight:bold;color:#1b5e20;">KES ${product.priceKES.toLocaleString()}</p>
      <p><i class="fas fa-star" style="color:#ffb300;"></i> ${product.rating || 4.5} | ${escapeHTML(product.category)}</p>
      <p style="margin:1rem 0;color:#555;">${escapeHTML(product.description || 'No description available.')}</p>
      <button class="add-to-cart" style="width:auto;padding:0.8rem 2rem;" onclick="window.addToCart(${product.id}); window.closeDetailModal();">Add to Cart</button>
    </div>`;
  openModal('detailModal');
}

function closeDetailModal() {
  closeModal('detailModal');
}

async function handleSignup() {
  if (!firebaseReady) return alert('Account services are unavailable.');
  const name = $('signupName').value.trim();
  const email = $('signupEmail').value.trim();
  const password = $('signupPassword').value;
  if (!name || !email || password.length < 6) return alert('Enter your name, a valid email, and a password of at least 6 characters.');
  try {
    const credential = await auth.createUserWithEmailAndPassword(email, password);
    await credential.user.updateProfile({ displayName: name });
    closeModal('signupModal');
  } catch (error) {
    alert(error.message || 'Account creation failed.');
  }
}

async function handleLogin() {
  if (!firebaseReady) return alert('Account services are unavailable.');
  try {
    await auth.signInWithEmailAndPassword($('loginEmail').value.trim(), $('loginPassword').value);
    closeModal('loginModal');
  } catch (error) {
    alert(error.message || 'Login failed.');
  }
}

async function handleSaveProfile() {
  if (!firebaseReady || !auth.currentUser) return alert('Please sign in first.');
  const name = $('profileName').value.trim();
  const phone = $('profilePhone').value.trim().replace(/\s/g, '');
  const street = $('profileStreet').value.trim();
  const city = $('profileCity').value.trim();
  if (!/^(\+254|0)\d{9}$/.test(phone)) return alert('Enter a valid Kenyan phone number.');
  try {
    await auth.currentUser.updateProfile({ displayName: name });
    await db.collection('users').doc(auth.currentUser.uid).set({
      name, phone, street, city, email: auth.currentUser.email
    }, { merge: true });
    closeModal('profileModal');
  } catch (error) {
    alert(error.message || 'Profile update failed.');
  }
}

async function placeOrder(userId, customer) {
  if (!firebaseReady) {
    alert('Checkout is unavailable until Firebase is configured.');
    return;
  }
  if (!cart.length) return;
  const button = $('confirmGuestOrderBtn');
  if (button) button.disabled = true;
  if ($('placeOrderBtn')) $('placeOrderBtn').disabled = true;
  try {
    const total = cart.reduce((sum, item) => sum + item.priceKES * item.quantity, 0);
    const orderData = {
      items: cart.map(item => ({
        id: item.id,
        name: item.name,
        priceKES: item.priceKES,
        quantity: item.quantity
      })),
      totalKES: total,
      timestamp: firebase.firestore.FieldValue.serverTimestamp(),
      status: 'pending',
      paymentStatus: 'pending',
      paymentMethod: 'mpesa',
      customer,
      userId: userId || null
    };
    const orderReference = await db.collection('orders').add(orderData);
    let paymentPromptSent = false;
    try {
      const paymentResponse = await fetch('/api/mpesa-stk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: customer.phone,
          amount: total,
          orderId: orderReference.id,
          email: customer.email
        })
      });
      const paymentData = await paymentResponse.json();
      if (!paymentResponse.ok || !paymentData.id) throw new Error(paymentData.error || 'M-Pesa prompt failed.');
      await orderReference.update({ paymentReference: String(paymentData.id) });
      paymentPromptSent = true;
    } catch (error) {
      console.warn('M-Pesa prompt failed.', error);
    }
    try {
      await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: customer.email,
          subject: `ElectroHub Order Confirmation - #${orderReference.id.slice(0, 6)}`,
          html: `<h2>Thank you, ${escapeHTML(customer.name)}!</h2><p>Your order total is <strong>KES ${total.toLocaleString()}</strong>.</p><p>Payment remains pending until manually verified.</p>`
        })
      });
    } catch (error) {
      console.warn('Confirmation email unavailable.', error);
    }
    alert(paymentPromptSent
      ? `Order #${orderReference.id.slice(0, 6)} placed. Check your phone for the M-Pesa prompt. Payment remains pending until verified.`
      : `Order #${orderReference.id.slice(0, 6)} was saved, but the M-Pesa prompt could not be started. Contact ElectroHub to arrange payment.`);
    cart = [];
    saveCart();
    updateCartUI();
    closeModal('cartModal');
    closeModal('guestCheckoutModal');
  } catch (error) {
    console.error('Order failed.', error);
    alert(error.message || 'Order failed. Please try again.');
  } finally {
    if (button) button.disabled = false;
    if ($('placeOrderBtn')) $('placeOrderBtn').disabled = cart.length === 0;
  }
}

async function viewOrders() {
  if (!firebaseReady || !auth?.currentUser) return alert('Please sign in to view orders.');
  $('ordersContent').innerHTML = '<div class="spinner"></div>';
  try {
    const snapshot = await db.collection('orders')
      .where('userId', '==', auth.currentUser.uid)
      .orderBy('timestamp', 'desc')
      .get();
    if (snapshot.empty) {
      $('ordersContent').innerHTML = '<p>No orders found.</p>';
    } else {
      const statuses = ['pending', 'confirmed', 'shipped', 'delivered'];
      $('ordersContent').innerHTML = snapshot.docs.map(documentSnapshot => {
        const order = documentSnapshot.data();
        const current = statuses.indexOf(order.status || 'pending');
        const progress = statuses.map((status, index) => `
          <span style="display:inline-block;width:22%;padding:0.25rem;text-align:center;border-radius:12px;margin:0 1%;${index <= current ? 'background:#2e7d32;color:white;' : 'background:#e0e0e0;color:#555;' }">${status}</span>`
        ).join('');
        const timestamp = order.timestamp?.toDate ? order.timestamp.toDate() : new Date(order.timestamp || Date.now());
        const paymentStatus = ['pending', 'paid', 'failed', 'refunded'].includes(order.paymentStatus)
          ? order.paymentStatus
          : 'Not recorded';
        return `
          <div style="border:1px solid #c8e6c9;border-radius:8px;padding:0.8rem;margin-bottom:0.8rem;">
            <div style="display:flex;justify-content:space-between;font-weight:bold;">
              <span>Order #${documentSnapshot.id.slice(0, 6)}</span>
              <span>${timestamp.toLocaleDateString()}</span>
            </div>
            <div style="margin:0.8rem 0;">${progress}</div>
            <div>KES ${Number(order.totalKES || 0).toLocaleString()} · Payment: ${escapeHTML(paymentStatus)}</div>
          </div>`;
      }).join('');
    }
  } catch (error) {
    console.error('Unable to load orders.', error);
    $('ordersContent').innerHTML = '<p style="color:red;">Unable to load your orders.</p>';
  }
  openModal('ordersModal');
}

async function handleLogout() {
  if (!firebaseReady) return;
  await auth.signOut();
  closeModal('profileModal');
}

document.addEventListener('DOMContentLoaded', async () => {
  await initializeFirebase();
  await loadProducts();

  window.toggleFavorite = toggleFavorite;
  window.removeFavorite = toggleFavorite;
  window.addToCart = addToCart;
  window.removeFromCart = removeFromCart;
  window.toggleCompare = toggleCompare;
  window.clearCompare = clearCompare;
  window.openCompareModal = openCompareModal;
  window.openDetailModal = openDetailModal;
  window.closeDetailModal = closeDetailModal;

  $('closeDetailBtn')?.addEventListener('click', closeDetailModal);
  $('closeCompareBtn')?.addEventListener('click', () => closeModal('compareModal'));
  $('closeCartBtn')?.addEventListener('click', () => closeModal('cartModal'));
  $('cartIcon')?.addEventListener('click', () => openModal('cartModal'));
  $('closeLoginBtn')?.addEventListener('click', () => closeModal('loginModal'));
  $('closeSignupBtn')?.addEventListener('click', () => closeModal('signupModal'));
  $('closeProfileBtn')?.addEventListener('click', () => closeModal('profileModal'));
  $('closeOrdersBtn')?.addEventListener('click', () => closeModal('ordersModal'));
  $('closeGuestCheckoutBtn')?.addEventListener('click', () => closeModal('guestCheckoutModal'));
  $('loginBtn')?.addEventListener('click', handleLogin);
  $('signupBtn')?.addEventListener('click', handleSignup);
  $('saveProfileBtn')?.addEventListener('click', handleSaveProfile);
  $('logoutBtn')?.addEventListener('click', handleLogout);
  $('viewOrdersBtn')?.addEventListener('click', viewOrders);

  $('userIcon')?.addEventListener('click', async () => {
    if (!firebaseReady || !auth.currentUser) return openModal('loginModal');
    const snapshot = await db.collection('users').doc(auth.currentUser.uid).get();
    const profile = snapshot.exists ? snapshot.data() : {};
    $('profileName').value = auth.currentUser.displayName || profile.name || '';
    $('profilePhone').value = profile.phone || '';
    $('profileStreet').value = profile.street || '';
    $('profileCity').value = profile.city || '';
    openModal('profileModal');
  });
  $('showSignup')?.addEventListener('click', () => {
    closeModal('loginModal');
    openModal('signupModal');
  });
  $('showLogin')?.addEventListener('click', () => {
    closeModal('signupModal');
    openModal('loginModal');
  });

  $('wishlistIcon')?.addEventListener('click', () => {
    updateWishlistUI();
    openModal('wishlistModal');
  });
  $('closeWishlistBtn')?.addEventListener('click', () => closeModal('wishlistModal'));

  function updateSearch() {
    searchTerm = $('searchInput').value.trim();
    applyFiltersAndSort();
  }
  $('searchBtn')?.addEventListener('click', updateSearch);
  $('searchInput')?.addEventListener('input', () => {
    populateSearchSuggestions();
    updateSearch();
  });
  $('searchInput')?.addEventListener('keydown', event => {
    if (event.key === 'Enter') updateSearch();
  });
  $('sortSelect')?.addEventListener('change', event => {
    sortMode = event.target.value;
    applyFiltersAndSort();
  });

  function applyPriceFilters() {
    const minimumText = $('priceMin').value;
    const maximumText = $('priceMax').value;
    const minimum = minimumText === '' ? null : Number(minimumText);
    const maximum = maximumText === '' ? null : Number(maximumText);
    if ((minimum !== null && (!Number.isFinite(minimum) || minimum < 0)) ||
        (maximum !== null && (!Number.isFinite(maximum) || maximum < 0))) {
      if ($('productResultsStatus')) $('productResultsStatus').textContent = 'Enter a valid, non-negative price range.';
      return;
    }
    if (minimum !== null && maximum !== null && minimum > maximum) {
      if ($('productResultsStatus')) $('productResultsStatus').textContent = 'Minimum price must be less than or equal to maximum price.';
      return;
    }
    priceMin = minimumText;
    priceMax = maximumText;
    applyFiltersAndSort();
  }
  $('filterBtn')?.addEventListener('click', applyPriceFilters);
  $('clearFiltersBtn')?.addEventListener('click', () => {
    $('sortSelect').value = 'default';
    $('priceMin').value = '';
    $('priceMax').value = '';
    $('searchInput').value = '';
    $('supplierSelect').value = 'all';
    searchTerm = '';
    sortMode = 'default';
    priceMin = null;
    priceMax = null;
    currentSupplier = 'all';
    currentCategory = 'all';
    document.querySelectorAll('[data-category]').forEach(item => item.style.fontWeight = 'normal');
    document.querySelector('[data-category="all"]')?.style && (document.querySelector('[data-category="all"]').style.fontWeight = 'bold');
    applyFiltersAndSort();
  });

  $('placeOrderBtn')?.addEventListener('click', async () => {
    if (!cart.length) return;
    if (!firebaseReady) return alert('Checkout is unavailable until Firebase is configured.');
    if (!auth?.currentUser) return openModal('guestCheckoutModal');
    try {
      const snapshot = await db.collection('users').doc(auth.currentUser.uid).get();
      const profile = snapshot.exists ? snapshot.data() : {};
      if (!profile.phone) {
        $('profileName').value = auth.currentUser.displayName || profile.name || '';
        $('profilePhone').value = '';
        $('profileStreet').value = profile.street || '';
        $('profileCity').value = profile.city || '';
        closeModal('cartModal');
        openModal('profileModal');
        return alert('Update your profile with a Kenyan M-Pesa phone number before checkout.');
      }
      await placeOrder(auth.currentUser.uid, {
        name: profile.name || auth.currentUser.displayName || 'Customer',
        email: auth.currentUser.email,
        phone: profile.phone,
        street: profile.street || '',
        city: profile.city || ''
      });
    } catch (error) {
      alert(error.message || 'Unable to prepare checkout.');
    }
  });

  $('confirmGuestOrderBtn')?.addEventListener('click', async () => {
    const name = $('guestName').value.trim();
    const email = $('guestEmail').value.trim();
    const phone = $('guestPhone').value.trim().replace(/\s/g, '');
    const street = $('guestStreet').value.trim();
    const city = $('guestCity').value.trim();
    if (name.length < 2) return alert('Enter your full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return alert('Enter a valid email address.');
    if (!/^(\+254|0)\d{9}$/.test(phone)) return alert('Enter a valid Kenyan M-Pesa phone number.');
    await placeOrder(null, { name, email, phone, street, city });
  });

  $('sendChatBtn')?.addEventListener('click', async () => {
    const message = $('chatInput').value.trim();
    if (!message) return;
    $('chatMessages').insertAdjacentHTML('beforeend', `<p><strong>You:</strong> ${escapeHTML(message)}</p>`);
    $('chatInput').value = '';
    const typingId = `typing-${Date.now()}`;
    $('chatMessages').insertAdjacentHTML('beforeend', `<p id="${typingId}" class="typing-indicator">AI thinking...</p>`);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, products })
      });
      const data = await response.json();
      $(typingId)?.remove();
      $('chatMessages').insertAdjacentHTML('beforeend',
        `<p><strong>AI:</strong> ${escapeHTML(response.ok ? data.reply || 'No reply.' : data.reply || 'Assistant unavailable.')}</p>`
      );
    } catch (error) {
      $(typingId)?.remove();
      $('chatMessages').insertAdjacentHTML('beforeend', '<p><strong>AI:</strong> Assistant unavailable right now.</p>');
    }
  });
  $('chatToggle')?.addEventListener('click', () => {
    $('chatWindow').style.display = $('chatWindow').style.display === 'flex' ? 'none' : 'flex';
  });

  $('closeInfoBtn')?.addEventListener('click', () => closeModal('infoModal'));
  $('blockchainIcon')?.addEventListener('click', () => {
    let chain = [];
    try { chain = JSON.parse(localStorage.getItem('electrohub_chain') || '[]'); } catch (error) { chain = []; }
    $('blockchainContent').innerHTML = Array.isArray(chain) && chain.length
      ? chain.map(block => `
          <div style="border-bottom:1px solid #ccc;padding:0.3rem 0;">
            <strong>Block #${block.index}</strong> ${escapeHTML(String(block.hash || '').slice(0, 10))}
            <br><small>Data: ${escapeHTML(JSON.stringify(block.data || {}))}</small>
          </div>`).join('')
      : '<p>No blocks.</p>';
    openModal('blockchainModal');
  });
  $('closeBlockchainBtn')?.addEventListener('click', () => closeModal('blockchainModal'));
  $('validateChainBtn')?.addEventListener('click', () => {
    let chain = [];
    try { chain = JSON.parse(localStorage.getItem('electrohub_chain') || '[]'); } catch (error) { chain = []; }
    const valid = Array.isArray(chain) && chain.length > 0 &&
      chain.every((block, index) => block.index === index &&
        (index === 0 ? block.previousHash === '0' : block.previousHash === chain[index - 1].hash));
    alert(`Blockchain integrity: ${valid ? 'VALID ✅' : 'INVALID ❌'}`);
  });
  window.openInfoModal = (title, content) => {
    $('infoModalTitle').textContent = title;
    $('infoModalContent').textContent = content;
    openModal('infoModal');
  };

  window.addEventListener('click', event => {
    if (event.target.classList.contains('modal-overlay')) event.target.style.display = 'none';
  });
});
