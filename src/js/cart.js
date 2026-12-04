import { blockchain } from "./blockchain.js";
import { products, incrementProductCounter, loadPopularProducts } from "./product-listing.js";
import { openModal, closeModal } from "./utils.js";
import { auth } from "./firebase-init.js";

export let cart = [];

export function saveCart() {
    localStorage.setItem('electrohub_cart', JSON.stringify(cart));
}

export function loadCart() {
    const saved = localStorage.getItem('electrohub_cart');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            cart = parsed.filter(item => products.some(p => p.id === item.id));
            cart.forEach(item => {
                const product = products.find(p => p.id === item.id);
                if (product) {
                    item.name = product.name;
                    item.priceKES = product.priceKES;
                    item.image = product.image;
                    item.quantity = Math.max(1, parseInt(item.quantity, 10) || 1);
                }
            });
        } catch (e) {
            console.error("Error loading cart from localStorage:", e);
            cart = [];
        }
    } else {
        cart = [];
    }
}

export async function addToCart(productId) {
    const existingItem = cart.find(item => item.id === productId);
    if (existingItem) {
        existingItem.quantity++;
    } else {
        const productToAdd = products.find(p => p.id === productId);
        if (productToAdd) {
            cart.push({ ...productToAdd, quantity: 1 });
        } else {
            console.warn(`Product with ID ${productId} not found.`);
            return;
        }
    }
    saveCart();
    updateCartUI();
    
    const productName = products.find(p => p.id === productId)?.name || `Product ${productId}`;
    await blockchain.addBlock({ type: 'cart_add', productId, productName });
    
    incrementProductCounter(productId);
    loadPopularProducts();
}

export function removeFromCart(productId) {
    cart = cart.filter(item => item.id !== productId);
    saveCart();
    updateCartUI();
}

export function updateCartUI() {
    const cartCountSpan = document.getElementById('cartCount');
    const cartItemsList = document.getElementById('cartItemsList');
    const cartTotalSpan = document.getElementById('cartTotal');
    const placeOrderBtn = document.getElementById('placeOrderBtn');

    if (!cartCountSpan || !cartItemsList || !cartTotalSpan || !placeOrderBtn) return;

    const totalQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);
    cartCountSpan.textContent = totalQuantity;

    if (cart.length === 0) {
        cartItemsList.innerHTML = '<li style="justify-content:center;color:#666;">Your cart is empty.</li>';
        cartTotalSpan.textContent = 'Total: KES 0.00';
        placeOrderBtn.disabled = true;
    } else {
        cartItemsList.innerHTML = cart.map(item => `
            <li>
                <span>${item.name} (x${item.quantity})</span>
                <span>KES ${(item.priceKES * item.quantity).toLocaleString()}
                    <i class="fas fa-trash-alt" style="color:#c62828;cursor:pointer;margin-left:0.5rem;" onclick="window.removeFromCart(${item.id})"></i>
                </span>
            </li>
        `).join('');
        const totalAmount = cart.reduce((sum, item) => sum + (item.priceKES * item.quantity), 0);
        cartTotalSpan.textContent = `Total: KES ${totalAmount.toLocaleString()}`;
        placeOrderBtn.disabled = false;
    }
}

export async function placeOrder(userId, customerInfo) {
    const currentUser = auth.currentUser;
    if (!currentUser) {
        alert('Please sign in to place an order.');
        return;
    }
    const token = await currentUser.getIdToken();

    const orderPayload = {
        items: cart.map(i => ({ id: i.id, quantity: i.quantity })),
        customer: {
            name: customerInfo.name || currentUser.displayName || 'Customer',
            email: customerInfo.email || currentUser.email || '',
            phone: customerInfo.phone || ''
        }
    };

    try {
        const response = await fetch('/api/orders', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(orderPayload)
        });

        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || 'Failed to place order.');
        }

        const orderId = data.order.id;
        const total = data.order.total_kes;

        await blockchain.addBlock({ type: 'order_placed', orderId, totalKES: total });

        if (customerInfo.phone) {
            try {
                await fetch('/api/mpesa-stk', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        orderId: String(orderId),
                        phone: customerInfo.phone
                    })
                });
            } catch (err) {
                console.error("M-Pesa STK push error:", err);
            }
        }

        alert(`Order #${orderId} placed successfully! Total: KES ${total.toLocaleString()}`);
        cart = []; 
        saveCart(); 
        updateCartUI();
        closeModal('cartModal');
        closeModal('guestCheckoutModal');
    } catch (e) {
        console.error("Error placing order:", e);
        alert('Order failed: ' + e.message);
    }
}