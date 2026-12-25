
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "firebase/auth";
import { getAnalytics } from "firebase/analytics";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCfZcPG6_ua1BLZh_81un7UuzyTm3ABPEc",
  authDomain: "alhanylawedara.firebaseapp.com",
  projectId: "alhanylawedara",
  storageBucket: "alhanylawedara.firebasestorage.app",
  messagingSenderId: "263465710818",
  appId: "1:263465710818:web:e10faa252533b3fb6adabb",
  measurementId: "G-23SJNFM3VW"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = typeof window !== 'undefined' ? getAnalytics(app) : null;
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

// Whitelist Logic: Only allow this email
const AUTHORIZED_EMAIL = "hanymohamed669@gmail.com";

/**
 * Google Sign-In function with Whitelist logic
 */
export const loginWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;

    if (user.email.toLowerCase() === AUTHORIZED_EMAIL.toLowerCase()) {
      console.log("Access Granted:", user.email);
      return user;
    } else {
      // Unauthorized user
      alert("Access Denied: عذراً، هذا البريد الإلكتروني غير مصرح له بالدخول.");
      await signOut(auth);
      return null;
    }
  } catch (error) {
    console.error("Login Error:", error);
    throw error;
  }
};

/**
 * Logout function
 */
export const logout = async () => {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Logout Error:", error);
  }
};

export { auth, onAuthStateChanged };
