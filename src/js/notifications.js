import { getToken } from "../js/firebase-init.js";
import { db, doc, updateDoc } from "../js/firebase-init.js";

// This should ideally be stored securely, e.g., in an environment variable.
// For this example, it's hardcoded, but in production, use a more secure method.
const VAPID_KEY = 'BGyDIoMTln02DpzsaubSsi5-tQIDWlPDwNndS4YJrutwziNlc4x77OIHrQuRhxzaE6jsy51dfKJXGtVO2rQKB3Q'; // Replace with your actual VAPID key

export async function requestNotificationPermission(user) {
    if (!('Notification' in window) || Notification.permission === 'denied') {
        console.warn("Notifications not supported or denied.");
        return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
        console.log("Notification permission granted.");
        try {
            const currentToken = await getToken(firebase.messaging(), { vapidKey: VAPID_KEY });
            if (currentToken) {
                console.log("FCM registration token:", currentToken);
                const userRef = doc(db, 'users', user.uid);
                await updateDoc(userRef, { fcmToken: currentToken });
            } else {
                console.warn('No FCM registration token available. Request permission to generate one.');
            }
        } catch (error) {
            console.error('An error occurred while retrieving token:', error);
        }
    } else {
        console.warn("Notification permission denied.");
    }
}
