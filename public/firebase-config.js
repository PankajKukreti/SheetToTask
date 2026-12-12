/*
  SheetToTask — optional cloud sync.

  Leave this as null and tasks stay in the browser on each device (no sign-in).

  To sync across your devices with your own free Firebase project:
  1. Follow "Make it yours" in README.md
  2. Replace null below with the config Firebase gives you, like:

  window.SHEETTOTASK_FIREBASE = {
    apiKey: "AIza...",
    authDomain: "your-project.firebaseapp.com",
    projectId: "your-project",
    appId: "1:1234567890:web:abc123"
  };

  These values are not secret: Firebase web configs are meant to be public.
  Your data is protected by the rules in firestore.rules.
*/
window.SHEETTOTASK_FIREBASE = null;
