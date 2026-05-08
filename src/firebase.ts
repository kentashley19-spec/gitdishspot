import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Test connection
async function testConnection() {
  try {
    console.log("Testing Firestore connection...");
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log("Firestore connection successful.");
  } catch (error: any) {
    console.error("Firestore connectivity check failed:", error);
    if (error.code === 'unavailable') {
      console.error("CRITICAL: The Firestore backend is unreachable. This may be due to network issues or your project setup.");
    } else if (error.message.includes('the client is offline')) {
      console.error("Please check your Internet connection.");
    }
  }
}
testConnection();
