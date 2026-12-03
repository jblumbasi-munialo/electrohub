import { db, FieldValue, doc, getDoc } from "../js/firebase-init.js";
import { userFavorites, updateWishlistUI, toggleFavorite } from "./auth.js";
import { loadCart, updateCartUI } from "./cart.js";
import { openDetailModal } from "./product-detail.js";
import { toggleCompare, compareList } from "./compare.js";

export let products = [];
export let currentCategory = 'all';
export let searchTerm = '';
export let sortMode = 'default';
export let priceMin = null;
export let priceMax = null;
// Helper to set product-related global state
export function setProducts(newProducts) { products = newProducts; }
export function setCurrentCategory(category) { currentCategory = category; }
export function setSearchTerm(term) { searchTerm = term; }
export function setSortMode(mode) { sortMode = mode; }
export function setPriceMin(min) { priceMin = min; }
export function setPriceMax(max) { priceMax = max; }
export function setCompareList(list) { compareList = list; }


export async function loadProducts() {
    try {
        const res = await fetch('/api/products');
        if (!res.ok) throw new Error('Failed to load products');
        products = await res.json();
        loadCart();
        populateCategories();
        applyFiltersAndSort();
        updateCartUI();
        loadPopularProducts();
        document.querySelector('.sidebar li[data-category="all"]').style.fontWeight = 'bold';
    } catch (e) {
        console.error("Error loading products:", e);
        document.getElementById('productGrid').innerHTML = '<p style="color:red;">Error loading products.</p>';
    }
}

export function populateCategories() {
    const cats = [...new Set(products.map(p => p.category))];
    let html = '<li data-category="all"><i class="fas fa-th-large"></i> All</li>';
    cats.forEach(c => html += `<li data-category="${c}"><i class="fas fa-tag"></i> ${c}</li>`);
    document.getElementById('categoryList').innerHTML = html;
    document.querySelectorAll('.sidebar li[data-category]').forEach(item => {
        item.addEventListener('click', function() {
            document.querySelectorAll('.sidebar li[data-category]').forEach(li => li.style.fontWeight='normal');
            this.style.fontWeight='bold';
            currentCategory = this.getAttribute('data-category');
            applyFiltersAndSort();
        });
    });
}

export function applyFiltersAndSort() {
    let filtered = products.filter(p => {
        const mc = currentCategory === 'all' || p.category === currentCategory;
        const ms = p.name.toLowerCase().includes(searchTerm.toLowerCase());
        const inRange = (priceMin === null || priceMin === '' || p.priceKES >= Number(priceMin)) &&
                        (priceMax === null || priceMax === '' || p.priceKES <= Number(priceMax));
        return mc && ms && inRange;
    });

    switch (sortMode) {
        case 'price_asc': filtered.sort((a, b) => a.priceKES - b.priceKES); break;
        case 'price_desc': filtered.sort((a, b) => b.priceKES - a.priceKES); break;
        case 'rating_desc': filtered.sort((a, b) => b.rating - a.rating); break;
        case 'name_asc': filtered.sort((a, b) => a.name.localeCompare(b.name)); break;
    }
    renderProducts(filtered);
}

export function renderProducts(filtered = null) {
    const display = filtered || products;
    const grid = document.getElementById('productGrid');
    grid.innerHTML = display.map(p => {
        const isFav = userFavorites.includes(p.id);
        const isCompared = compareList.includes(p.id);
        const firstImg = p.images?.[0] || p.image;
        return `
                        <div class="product-card" onclick="openDetailModal(${p.id})">
                <div class="product-img">
                    <img src="${firstImg}" alt="${p.name}" loading="lazy" decoding="async" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" />
                    <i class="fas ${p.icon||'fa-box'} fallback-icon" style="display:none;"></i>
                    <div class="fav-btn ${isFav?'active':''}" onclick="event.stopPropagation(); window.toggleFavorite(${p.id})">
                        <i class="${isFav?'fas':'far'} fa-heart"></i>
                    </div>
                    <input type="checkbox" class="compare-checkbox" data-id="${p.id}" onchange="window.toggleCompare(${p.id})" onclick="event.stopPropagation();" ${isCompared ? 'checked' : ''}>
                </div>
                <div class="product-info">
                    <div class="product-name" title="${p.name}">${p.name}</div>
                    <div class="product-price">KES ${p.priceKES.toLocaleString()}</div>
                    <div class="product-meta">
                        <span><i class="fas fa-tag"></i> ${p.category}</span>
                        <span><i class="fas fa-star" style="color:#ffb300;"></i> ${p.rating||'4.5'}</span>
                    </div>
                    <button class="add-to-cart" data-id="${p.id}" onclick="event.stopPropagation(); window.addToCart(${p.id})">
                        <i class="fas fa-cart-plus"></i> Add to Cart
                    </button>
                </div>
            </div>`;
    }).join('');
}

export async function loadPopularProducts() {
    try {
        const productCountersRef = db.collection('productCounters');
        const snapshot = await productCountersRef.orderBy('count', 'desc').limit(6).get();
        
        if (snapshot.empty) {
            document.getElementById('popularGrid').innerHTML = '<p>No trending items yet.</p>';
            return;
        }

        const popularIds = snapshot.docs.map(d => parseInt(d.id));
        const popular = products.filter(p => popularIds.includes(p.id));
        const grid = document.getElementById('popularGrid');
        
        if (popular.length === 0) { 
            grid.innerHTML = '<p>No trending items yet.</p>'; 
            return; 
        }

        grid.innerHTML = popular.map(p => {
            const isFav = userFavorites.includes(p.id);
            const firstImg = p.images?.[0] || p.image;
            return `
                <div class="product-card" onclick="window.openDetailModal(${p.id})">
                    <div class="product-img">
                        <img src="${firstImg}" alt="${p.name}" loading="lazy" decoding="async" onerror="this.style.display='none';this.nextElementSibling.style.display='block';" />
                        <i class="fas ${p.icon||'fa-box'} fallback-icon" style="display:none;"></i>
                        <div class="fav-btn ${isFav?'active':''}" onclick="event.stopPropagation(); window.toggleFavorite(${p.id})">
                            <i class="${isFav?'fas':'far'} fa-heart"></i>
                        </div>
                    </div>
                    <div class="product-info">
                        <div class="product-name">${p.name}</div>
                        <div class="product-price">KES ${p.priceKES.toLocaleString()}</div>
                        <button class="add-to-cart" onclick="event.stopPropagation(); window.addToCart(${p.id})">Add to Cart</button>
                    </div>
                </div>`;
        }).join('');
    } catch (e) {
        console.warn('Error loading popular products:', e);
        document.getElementById('popularGrid').innerHTML = '<p>Failed to load trending items.</p>';
    }
}

export async function incrementProductCounter(productId) {
    const productCounterRef = doc(db, 'productCounters', productId.toString());
    try {
        const docSnap = await getDoc(productCounterRef);
        if (!docSnap.exists()) {
            await setDoc(productCounterRef, { count: 1 });
        } else {
            await updateDoc(productCounterRef, { count: FieldValue.increment(1) });
        }
    } catch (e) {
        console.warn('Error incrementing product counter', e);
    }
}

