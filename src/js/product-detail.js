import { products, incrementProductCounter, userFavorites, loadPopularProducts, updateWishlistUI } from "./product-listing.js";
import { addToCart, cart, updateCartUI } from "./cart.js";
import { openModal, closeModal } from "./utils.js";
import { db, auth, FieldValue } from "./firebase-init.js";

// Global variables for the detail slider within the modal
let _detailSliderIndex = 0;
let _detailSliderTotal = 0;

export async function openDetailModal(id) {
    const p = products.find(pp => pp.id === id);
    if (!p) return;

    incrementProductCounter(p.id);

    const allImages = (p.images && p.images.length) ? p.images : [p.image];
    let sliderHTML = '';

    if (allImages.length === 1) {
        sliderHTML = `<img src="${allImages[0]}" loading="lazy" decoding="async" style="max-width:100%; max-height:300px; border-radius:12px;" alt="${p.name}">`;
    } else {
        sliderHTML = `
          <div style="position:relative; overflow:hidden; border-radius:12px;">
            <div id="detailSlider" style="display:flex; transition: transform 0.3s ease;">
              ${allImages.map(img => `<img src="${img}" loading="lazy" decoding="async" style="min-width:100%; max-height:300px; object-fit:contain;" alt="${p.name}">`).join('')}
            </div>
            <button class="slider-btn left" data-direction="-1" aria-label="Previous image">‹</button>
            <button class="slider-btn right" data-direction="1" aria-label="Next image">›</button>
          </div>
        `;
    }

    const inStock = p.stock > 0;
    const stockStatusHTML = inStock
        ? `<p style="color:#2e7d32; font-weight:bold;">In Stock: ${p.stock} units</p>`
        : `<p style="color:#c62828; font-weight:bold;">Out of Stock</p>`;

    const detailContent = document.getElementById('detailContent');
    if (detailContent) {
        detailContent.innerHTML = `
            <div style="text-align:center;">
              ${sliderHTML}
              <h2 style="margin-top:1rem;">${p.name}</h2>
              <p style="font-size:1.4rem; font-weight:bold; color:#1b5e20;">KES ${p.priceKES.toLocaleString()}</p>
              <p><i class="fas fa-star" style="color:#ffb300;"></i> ${p.rating || '4.5'} | ${p.category}</p>
              ${stockStatusHTML}
              <p style="margin-top: 0.5rem; color:#000;">🚚 Free standard shipping on orders over KES 10,000.</p>
              <p style="margin:1rem 0; color:#555;">${p.description || 'No description available.'}</p>
              <button class="add-to-cart-btn" data-product-id="${p.id}" style="width:auto; padding:0.8rem 2rem;" ${!inStock ? 'disabled' : ''}>
                <i class="fas fa-cart-plus"></i> ${inStock ? 'Add to Cart' : 'Out of Stock'}
              </button>
              <hr style="margin:1.5rem 0;">
              <h3>Customer Reviews</h3>
              <div id="reviews-${p.id}" style="text-align:left; max-height: 150px; overflow-y: auto; margin-bottom: 1rem;"></div>
              <div id="reviewForm-${p.id}" style="display:none; text-align:left; border-top: 1px solid #eee; padding-top: 1rem;">
                <h4>Your Review</h4>
                <div class="rating-stars" data-product-id="${p.id}" data-rating="0">
                  <span class="star" data-value="1">★</span><span class="star" data-value="2">★</span><span class="star" data-value="3">★</span><span class="star" data-value="4">★</span><span class="star" data-value="5">★</span>
                </div>
                <textarea id="reviewComment-${p.id}" placeholder="Share your thoughts..." rows="3" style="width:100%; padding:0.5rem; margin-top:0.5rem; border:1px solid #ccc; border-radius:8px;"></textarea>
                <button class="submit-review-btn" data-product-id="${p.id}" style="width:auto; padding:0.5rem 2rem; margin-top:0.5rem;">Submit Review</button>
                <button class="cancel-review-btn" data-product-id="${p.id}" style="width:auto; padding:0.5rem 1rem; margin-left:0.5rem; margin-top:0.5rem;">Cancel</button>
              </div>
              <button class="write-review-btn" data-product-id="${p.id}" style="width:auto; padding:0.5rem 2rem; margin-top:0.5rem;">Write a Review</button>
              <div id="crosssell-${p.id}" style="margin-top:1rem;"></div>
            </div>`;
    }

    openModal('detailModal');
    loadReviews(p.id);
    loadCrossSell(p.id);

    if (allImages.length > 1) {
        _detailSliderIndex = 0;
        _detailSliderTotal = allImages.length;
        setupDetailSliderEvents();
    }
    setupReviewFormEvents(p.id);
    setupAddToCartButton(p.id);
}

export function closeDetailModal() {
    closeModal('detailModal');
}

function setupDetailSliderEvents() {
    const slider = document.getElementById('detailSlider');
    if (slider) {
        document.querySelectorAll('.slider-btn').forEach(button => {
            button.onclick = (event) => {
                event.stopPropagation();
                const direction = parseInt(button.dataset.direction, 10);
                _detailSliderIndex = (_detailSliderIndex + direction + _detailSliderTotal) % _detailSliderTotal;
                slider.style.transform = `translateX(-${_detailSliderIndex * 100}%)`;
            };
        });
    }
}

function setupAddToCartButton(productId) {
    document.querySelector(`#detailModal .add-to-cart-btn`).onclick = async (event) => {
        event.stopPropagation();
        await addToCart(productId);
        closeDetailModal();
    };
}

function setupReviewFormEvents(productId) {
    const writeReviewBtn = document.querySelector(`.write-review-btn[data-product-id="${productId}"]`);
    const cancelReviewBtn = document.querySelector(`.cancel-review-btn[data-product-id="${productId}"]`);
    const submitReviewBtn = document.querySelector(`.submit-review-btn[data-product-id="${productId}"]`);

    if (writeReviewBtn) {
        writeReviewBtn.onclick = () => toggleReviewForm(productId, true);
    }
    if (cancelReviewBtn) {
        cancelReviewBtn.onclick = () => toggleReviewForm(productId, false);
    }
    if (submitReviewBtn) {
        submitReviewBtn.onclick = () => submitReview(productId);
    }

    document.querySelectorAll(`#reviewForm-${productId} .rating-stars .star`).forEach(star => {
        star.addEventListener('click', function() {
            const rating = parseInt(this.dataset.value, 10);
            const parent = this.parentNode;
            parent.dataset.rating = rating;
            parent.querySelectorAll('.star').forEach(s => {
                if (parseInt(s.dataset.value, 10) <= rating) {
                    s.classList.add('active');
                } else {
                    s.classList.remove('active');
                }
            });
        });
    });
}

export function toggleReviewForm(productId, show) {
    const reviewForm = document.getElementById(`reviewForm-${productId}`);
    const writeReviewBtn = document.getElementById(`writeReviewBtn-${productId}`);
    if (reviewForm) reviewForm.style.display = show ? 'block' : 'none';
    if (writeReviewBtn) writeReviewBtn.style.display = show ? 'none' : 'block';
    if (!show) {
        const reviewComment = document.getElementById(`reviewComment-${productId}`);
        if (reviewComment) reviewComment.value = '';
        const ratingStars = document.querySelector(`#reviewForm-${productId} .rating-stars`);
        if (ratingStars) {
            ratingStars.dataset.rating = '0';
            ratingStars.querySelectorAll('.star').forEach(s => s.classList.remove('active'));
        }
    }
}

export async function submitReview(productId) {
    if (!auth || !auth.currentUser) {
        alert('Please login to write a review.');
        return;
    }
    if (!db || !db.collection) {
        alert('Reviews are unavailable in this local/static mode.');
        return;
    }
    const ratingElement = document.querySelector(`#reviewForm-${productId} .rating-stars`);
    const rating = parseInt(ratingElement?.dataset.rating || '0', 10);
    if (rating === 0) {
        alert('Please select a star rating.');
        return;
    }
    const comment = document.getElementById(`reviewComment-${productId}`)?.value.trim();

    try {
        await db.collection('reviews').add({
            productId: Number(productId), // Ensure productId is stored as a number
            userId: auth.currentUser.uid,
            userName: auth.currentUser.displayName || auth.currentUser.email,
            rating: rating,
            comment: comment || '',
            timestamp: FieldValue.serverTimestamp(),
            status: 'pending' // New reviews are pending by default
        });
        alert('Your review has been submitted for moderation and will appear after approval.');
        toggleReviewForm(productId, false);
    } catch (e) {
        console.error('Error submitting review:', e);
        alert('Error submitting review: ' + e.message);
    }
}

export async function loadReviews(productId) {
    const revContainer = document.getElementById(`reviews-${productId}`);
    if (!revContainer) return;

    if (!db || !db.collection) {
        revContainer.innerHTML = '<div style="margin-top:1rem;"><strong>Rating:</strong> ★★★★☆ (reviews unavailable in local mode)</div>';
        return;
    }

    revContainer.innerHTML = '<div class="spinner"></div>'; // Display spinner for reviews

    try {
        const snapshot = await db.collection('reviews')
            .where('productId', '==', Number(productId))
            .where('status', '==', 'approved')
            .orderBy('timestamp', 'desc')
            .get();
        const reviews = snapshot.docs.map(d => d.data());
        const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / (reviews.length || 1);
        let stars = '';
        for (let i = 1; i <= 5; i++) stars += i <= Math.round(avg) ? '⭐' : '☆';

        if (reviews.length === 0) {
            revContainer.innerHTML = '<p style="margin-top:1rem;">No approved reviews yet. Be the first to review!</p>';
        } else {
            revContainer.innerHTML = `
                <div style="margin-top:1rem;">
                    <strong>Rating:</strong> ${stars} (${reviews.length} review${reviews.length === 1 ? '' : 's'})
                </div>
                <ul style="list-style:none; padding:0;">${reviews.map(r => `
                    <li style="border-bottom:1px solid #eee; padding:0.5rem 0;">
                        <strong>${r.userName || 'User'}:</strong> ${r.rating}⭐ - ${r.comment || ''}
                        <p style="font-size:0.8em; color:#888;">${new Date(r.timestamp.seconds * 1000).toLocaleString()}</p>
                    </li>`).join('')}
                </ul>`;
        }
    } catch (e) {
        console.error('Error loading reviews:', e);
        revContainer.innerHTML = '<p style="color:red; margin-top:1rem;">Error loading reviews.</p>';
    }
}

export async function loadCrossSell(productId) {
    const relatedDiv = document.getElementById(`crosssell-${productId}`);
    if (!relatedDiv) return;

    relatedDiv.innerHTML = '<div class="spinner"></div>'; // Display spinner

    try {
        if (!db || !db.collection) {
            relatedDiv.innerHTML = ''; // Hide section if DB is not available
            return;
        }

        const ordersSnap = await db.collection('orders')
            .where('items', 'array-contains', { id: Number(productId) })
            .limit(20)
            .get();

        const coProducts = {};
        ordersSnap.forEach(doc => {
            const order = doc.data();
            if (order.items && Array.isArray(order.items)) {
                order.items.forEach(item => {
                    if (Number(item.id) !== Number(productId)) {
                        coProducts[item.id] = (coProducts[item.id] || 0) + 1;
                    }
                });
            }
        });

        const topIds = Object.entries(coProducts)
            .sort(([, countA], [, countB]) => countB - countA)
            .slice(0, 4)
            .map(([id,]) => Number(id));

        const crossSellProducts = products.filter(p => topIds.includes(p.id));

        if (crossSellProducts.length > 0) {
            relatedDiv.innerHTML = `
                <h3 style="margin-top:1rem;">🛒 Frequently Bought Together</h3>
                <div style="display:flex; gap:1rem; flex-wrap:wrap; justify-content:center;">
                  ${crossSellProducts.map(p => `
                    <div style="text-align:center; cursor:pointer;" onclick="window.openDetailModal(${p.id})">
                      <img src="${p.images?.[0] || p.image}" alt="${p.name}" loading="lazy" decoding="async" style="width:80px;height:80px;object-fit:cover;border-radius:8px;">
                      <div style="font-size:0.8rem; max-width:80px; overflow:hidden; text-overflow:ellipsis;">${p.name}</div>
                      <div style="font-weight:bold;">KES ${p.priceKES.toLocaleString()}</div>
                    </div>
                  `).join('')}
                </div>
            `;
        } else {
            relatedDiv.innerHTML = '';
        }
    } catch (e) {
        console.warn('Cross-sell load failed:', e);
        relatedDiv.innerHTML = '';
    }
}
