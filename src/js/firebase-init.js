import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, FieldValue } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { getMessaging, getToken } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging.js";

let firebaseConfig = {};

async function fetchFirebaseConfig() {
    try {
        const res = await fetch('/api/config');
        firebaseConfig = await res.json();
        if (!firebaseConfig.apiKey) throw new Error('Invalid Firebase config');
    } catch (e) {
        console.error("Failed to load Firebase config:", e);
        // Fallback or error handling for UI
    }
}

await fetchFirebaseConfig();

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const messaging = getMessaging(app);

export { app, auth, db, messaging, onAuthStateChanged, doc, getDoc, setDoc, updateDoc, FieldValue, getToken };
