/* =============================================================================
   FIREBASE CONFIG (public site) — this MUST match the same project as
   erp/js/firebase-config.js, since the website reads the notices, banners,
   and event photos your admin manages from inside the ERP's "Website
   Content" page. If you ever change Firebase projects, update both files
   with the same values.

   This is safe to be public: it only allows reading content that's meant
   to be public anyway (see erp/SETUP.md's Firestore rules — cms_notices,
   cms_banners, and cms_events are all public-read, admin-write only).
   ============================================================================= */
const PUBLIC_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAoq629XN7W3KADljuQp4ONu5YlrRdAaX4",
  authDomain: "pw-agrotech-erp.firebaseapp.com",
  projectId: "pw-agrotech-erp",
  storageBucket: "pw-agrotech-erp.firebasestorage.app",
  messagingSenderId: "980641974493",
  appId: "1:980641974493:web:e882d2939794313d637334"
};
