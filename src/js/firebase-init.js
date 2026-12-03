import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, FieldValue } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { getMessaging, getToken } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging.js";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-storage.js";

let firebaseConfig = {};

async function fetchFirebaseConfig() {
    try {
        const res = await fetch('/api/config');
        firebaseConfig = await res.json();
        if (!firebaseConfig.apiKey) throw new Error('Invalid Firebase config');
        if (!firebaseConfig.storageBucket) {
            console.warn('[firebase-init] storageBucket missing from /api/config — image uploads will fail');
        }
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
const storage = getStorage(app);
const messaging = (() => { try { return getMessaging(app); } catch { return null; } })();

export {
    app, auth, db, storage, messaging,
    onAuthStateChanged, signOut,
    doc, getDoc, setDoc, updateDoc, FieldValue,
    getToken,
    storageRef, uploadBytes, getDownloadURL,
};
