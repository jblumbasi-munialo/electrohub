import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, FieldValue } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import { getMessaging, getToken } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging.js";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-storage.js";

let firebaseConfig = {};

async function fetchFirebaseConfig() {
    const res = await fetch('/api/config');
    if (!res.ok) throw new Error(`/api/config returned ${res.status}`);
    firebaseConfig = await res.json();
    if (!firebaseConfig.apiKey) throw new Error('Invalid Firebase config: apiKey missing');
    if (!firebaseConfig.storageBucket) {
        console.warn('[firebase-init] storageBucket missing — image uploads will fail');
    }
}

try {
    await fetchFirebaseConfig();
} catch (e) {
    console.error('[firebase-init] Config load failed. App will not function.', e);
    document.body.insertAdjacentHTML('afterbegin',
        `<div style="padding:16px;background:#fee2e2;color:#991b1b;font-family:system-ui;font-size:14px;border-bottom:1px solid #fca5a5" role="alert">
        <strong>Configuration error.</strong> Firebase could not initialize. ${e.message}
        </div>`);
    throw e;
}

const app       = initializeApp(firebaseConfig);
const auth      = getAuth(app);
const db        = getFirestore(app);
const storage   = getStorage(app);
const messaging = (() => { try { return getMessaging(app); } catch { return null; } })();

export {
    app, auth, db, storage, messaging,
    onAuthStateChanged, signOut,
    doc, getDoc, setDoc, updateDoc, FieldValue,
    getToken,
    storageRef, uploadBytes, getDownloadURL,
};
