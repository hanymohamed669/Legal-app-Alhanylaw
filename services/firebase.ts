
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getAnalytics } from 'firebase/analytics';

// Firebase configuration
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
if (typeof window !== 'undefined') {
  try {
    getAnalytics(app);
  } catch {
    // Analytics may be unavailable in restricted/preview environments
  }
}

export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// Single designated application owner email
export const OWNER_EMAIL = 'hanymohamed669@gmail.com';

// List of directly authorized emails (owner)
export const authorizedUsers = [
  OWNER_EMAIL,
];

export const isOwnerEmail = (email?: string | null): boolean =>
  Boolean(email && email.trim().toLowerCase() === OWNER_EMAIL.toLowerCase());

export const firebaseProjectId = firebaseConfig.projectId;
export { signInWithPopup, signOut, onAuthStateChanged };
