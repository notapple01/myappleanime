/* ============================================================
   FIREBASE — OPZIONALE (lascialo così se non ti serve la sincronizzazione)

   AniTrack funziona benissimo senza Firebase: salva tutto sul tuo
   dispositivo. Configura Firebase SOLO se vuoi ritrovare i tuoi dati
   anche cambiando telefono / aprendo da PC.

   COME ATTIVARLO (gratis):
   1) Vai su https://console.firebase.google.com e crea un progetto.
   2) Nel progetto: "Build" → "Firestore Database" → Crea database
      (scegli "modalità test" per iniziare).
   3) "Build" → "Authentication" → Sign-in method → abilita "Anonimo".
   4) Impostazioni progetto (icona ingranaggio) → "Le tue app" →
      icona  </>  (Web) → registra l'app → COPIA l'oggetto firebaseConfig.
   5) Incolla qui sotto i tuoi valori (sostituendo "INCOLLA_QUI...").
   6) Fatto! Gli script di Firebase sono GIÀ attivi in index.html:
      non devi toccare altro. Ricarica i file online e riapri l'app.

   ⚠️ Questi valori NON sono segreti: è normale che siano nel codice
   pubblico. La sicurezza si imposta dalle "Regole" di Firestore.
   ============================================================ */

window.__ANITRACK_FIREBASE__ = null;

/*  ↓↓↓  TOGLI le barre della riga sopra e di sotto e incolla la tua config  ↓↓↓

window.__ANITRACK_FIREBASE__ = {
  apiKey: "INCOLLA_QUI",
  authDomain: "INCOLLA_QUI.firebaseapp.com",
  projectId: "INCOLLA_QUI",
  storageBucket: "INCOLLA_QUI.appspot.com",
  messagingSenderId: "INCOLLA_QUI",
  appId: "INCOLLA_QUI"
};

*/
