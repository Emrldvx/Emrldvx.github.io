/* Firebase web config for Google sign-in and sync. These values identify the project; they are not secrets.
   Access is enforced by the Firestore security rules in firestore.rules and by the authorised domains list.
   Leave `firebase` as null to run Kiroku as a device-only app (no sign-in UI is shown). */
window.KIRO_CLOUD = {
  firebase: {
    apiKey: "AIzaSyCUrJ2QroGSxY0nF9MlPnVYiCpvfA0JZvU",
    authDomain: "kiroku-4b92a.firebaseapp.com",
    projectId: "kiroku-4b92a",
    storageBucket: "kiroku-4b92a.firebasestorage.app",
    messagingSenderId: "773138803102",
    appId: "1:773138803102:web:1a6282b2af8c0a6f3d0e8f"
  },
  prodHost: ''   // set to the production hostname only if sign-in is proxied through it (see README)
};
