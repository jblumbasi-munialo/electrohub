import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, updateProfile } from "../js/firebase-init.js";
import { db, doc, getDoc, setDoc, FieldValue } from "../js/firebase-init.js";
import { updateWishlistUI, userFavorites, renderProducts } from "./product-listing.js";
import { requestNotificationPermission } from "./notifications.js";
import { openModal, closeModal } from "./utils.js";

const auth = getAuth();

export function setupAuthObserver() {
    onAuthStateChanged(auth, async (user) => {
        const userIcon = document.getElementById('userIcon');
        if (user) {
            userIcon.className = 'fas fa-user-check';
            userIcon.style.color = '#2e7d32';
            userIcon.title = `Profile (${user.email})`;
            loadFavorites(user.uid);
            requestNotificationPermission(user);
        } else {
            userIcon.className = 'far fa-user';
            userIcon.style.color = '';
            userIcon.title = 'Login / Profile';
            userFavorites.length = 0; // Clear favorites array
            updateWishlistUI();
            renderProducts(); // Re-render to update heart icons
        }
    });
}

export async function loadFavorites(uid) {
    const docRef = doc(db, 'users', uid);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists() && docSnap.data().favorites) {
        userFavorites.splice(0, userFavorites.length, ...docSnap.data().favorites); // Efficiently update array
    } else {
        userFavorites.length = 0;
    }
    updateWishlistUI();
    renderProducts();
}

export async function saveFavorites() {
    const user = auth.currentUser;
    if (!user) return;
    const userRef = doc(db, 'users', user.uid);
    await setDoc(userRef, { email: user.email, name: user.displayName || '', favorites: userFavorites }, { merge: true });
}

export function toggleFavorite(id) {
    const idx = userFavorites.indexOf(id);
    if (idx > -1) {
        userFavorites.splice(idx, 1);
    } else {
        userFavorites.push(id);
    }
    saveFavorites();
    updateWishlistUI();
    renderProducts();
}

export async function handleSignup() {
    const name = document.getElementById('signupName').value.trim();
    const email = document.getElementById('signupEmail').value.trim();
    const pass = document.getElementById('signupPassword').value;
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
        await updateProfile(userCredential.user, { displayName: name });
        closeModal('signupModal');
        alert('Account created!');
    } catch (e) {
        alert('Signup failed: ' + e.message);
    }
}

export async function handleLogin() {
    const email = document.getElementById('loginEmail').value.trim();
    const pass = document.getElementById('loginPassword').value;
    try {
        await signInWithEmailAndPassword(auth, email, pass);
        closeModal('loginModal');
    } catch (e) {
        alert('Login failed: ' + e.message);
    }
}

export async function handleSaveProfile() {
    const user = auth.currentUser; 
    if (!user) return;

    const name = document.getElementById('profileName').value.trim();
    const phone = document.getElementById('profilePhone').value.trim();
    const street = document.getElementById('profileStreet').value.trim();
    const city = document.getElementById('profileCity').value.trim();

    if (!phone) return alert('Phone number is required.');
    if (!/^(\+254|0)\d{9}$/.test(phone.replace(/\s/g, ''))) return alert('Invalid Kenyan phone number format. Use 07xxxxxxxx or +2547xxxxxxxx.');

    await updateProfile(user, { displayName: name });
    const userRef = doc(db, 'users', user.uid);
    await setDoc(userRef, { name, phone, street, city, email: user.email, favorites: userFavorites }, { merge: true });
    alert('Profile updated successfully!');
}

export function handleLogout() {
    signOut(auth);
    closeModal('profileModal');
}
