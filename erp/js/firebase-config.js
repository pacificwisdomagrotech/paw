/* =============================================================================
   FIREBASE CONFIG — REPLACE WITH YOUR OWN PROJECT
   Create a free project at https://console.firebase.google.com
   Enable: Authentication > Email/Password, and Firestore Database.
   See SETUP.md for the full step-by-step + security rules.
   This is the ONLY file you need to touch to connect a Firebase project.
   ============================================================================= */
const firebaseConfig = {
  apiKey: "AIzaSyAoq629XN7W3KADljuQp4ONu5YlrRdAaX4",
  authDomain: "pw-agrotech-erp.firebaseapp.com",
  projectId: "pw-agrotech-erp",
  storageBucket: "pw-agrotech-erp.firebasestorage.app",
  messagingSenderId: "980641974493",
  appId: "1:980641974493:web:e882d2939794313d637334"
};

/* Your WhatsApp number (with country code, e.g. 91XXXXXXXXXX) — used by the
 * "Forgot password?" link on the login screen. Since accounts don't use
 * real email inboxes, password recovery goes through you on WhatsApp
 * instead of an email link. */
const SUPPORT_WHATSAPP = "91XXXXXXXXXX";
