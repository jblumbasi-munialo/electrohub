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
    products = [];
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
