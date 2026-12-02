import { blockchain } from "./blockchain.js";
import { products, incrementProductCounter, loadPopularProducts } from "./product-listing.js";
import { openModal, closeModal } from "./utils.js";

export let cart = [];

export function saveCart() {
    localStorage.setItem('electrohub_cart', JSON.stringify(cart));
}

export function loadCart() {
    const saved = localStorage.getItem('electrohub_cart');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            // Filter out items that no longer exist in the products list
            cart = parsed.filter(item => products.some(p => p.id === item.id));
            // Update item details in cart from current product data (e.g., name, price, image)
            cart.forEach(item => {
                const product = products.find(p => p.id === item.id);
                if (product) {
                    item.name = product.name;
                    item.priceKES = product.priceKES;
                    item.image = product.image;
                    // Ensure quantity is a number and positive
                    item.quantity = Math.max(1, parseInt(item.quantity, 10) || 1);
                }
            });
        } catch (e) {
            console.error("Error loading cart from localStorage:", e);
            cart = []; // Reset cart on error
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
    
    // Blockchain integration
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
    const total = cart.reduce((s, i) => s + (i.priceKES * i.quantity), 0);
    const orderData = {
        items: cart.map(i => ({ id: i.id, name: i.name, priceKES: i.priceKES, quantity: i.quantity })),
        totalKES: total,
        timestamp: new Date().toISOString(),
        status: 'pending',
        customer: customerInfo,
        userId: userId || null
    };

    try {
        const docRef = await db.collection('orders').add(orderData);
        await blockchain.addBlock({ type: 'order_placed', orderId: docRef.id, totalKES: total });

        // Send confirmation email via API
        await fetch('/api/send-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                to: customerInfo.email,
                subject: `ElectroHub Order Confirmation – #${docRef.id.slice(0, 6)}`,
                html: `<h2>Thank you, ${customerInfo.name}!</h2><p>Your order total is <strong>KES ${total.toLocaleString()}</strong>.</p><p>We'll notify you when it ships.</p><ul>${cart.map(i => `<li>${i.name} x${i.quantity} – KES ${(i.priceKES * i.quantity).toLocaleString()}</li>`).join('')}</ul>`
            })
        });

        alert('Order placed successfully! Check your email for confirmation.');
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
