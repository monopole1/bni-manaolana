import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  initializeAuth,
  browserLocalPersistence,
  browserPopupRedirectResolver
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDqVXBRQ0DCcoMN-GX-TvDvGOfODmhYH6Q',
  authDomain: 'manaolana-e271b.firebaseapp.com',
  projectId: 'manaolana-e271b',
  storageBucket: 'manaolana-e271b.firebasestorage.app',
  messagingSenderId: '608069404042',
  appId: '1:608069404042:web:3aa47231db701716233473',
  measurementId: 'G-QNJXJ8PG9K'
};

export const app = initializeApp(firebaseConfig);
export const auth = initializeAuth(app, {
  persistence: browserLocalPersistence,
  popupRedirectResolver: browserPopupRedirectResolver
});
export const db = getFirestore(app);
