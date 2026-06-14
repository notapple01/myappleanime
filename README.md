# MyAppleAnime 🌸

Una mini-app (PWA) per tenere traccia degli anime che guardi, episodio per episodio.
Funziona sull'iPhone come una vera app, **senza App Store** e **senza installare nulla sul PC**.

- 🏠 **Home** — spotlight rotante degli anime di punta in onda, «Continua a guardare» con +1 rapido, e righe curate: Stagione attuale, per Genere, I più popolari, In onda adesso, Film da non perdere, I preferiti di tutti. Tocca il ❤️ per salvarli; toccando il logo torni sempre qui.
- 💗 **Preferiti** — i tuoi anime con l'avanzamento (es. 7/12) e i filtri (Tutti / Nuovi episodi / In corso / Completati / Da iniziare). Gli anime in onda con episodi nuovi da vedere risaltano con il badge **«Nuovo episodio»** (sparisce quando li hai visti tutti). Episodi raggruppati a blocchi per i titoli lunghi (anche One Piece!), e nel dettaglio c'è il **trailer**.
- 🆕 **Novità** — feed con filtri (Tutto / Episodi / Trailer / In arrivo) e card in evidenza: episodi e stagioni appena usciti, nuovi trailer, prossime uscite (senza duplicati).
- ✨ **Scopri** — statistiche (episodi visti, ore, in corso, completati, i tuoi generi), anime casuale e **classifiche** (In onda / Serie TV / Film / Più amati).
- 🔎 **Ricerca** — trova qualsiasi anime dalla lente in alto.
- ☁️ **Salvataggi con Firebase** (gratuito) — vedi il passaggio 3 qui sotto.

I dati degli anime arrivano da **Jikan / MyAnimeList**, gratis e senza registrazioni.

---

## Passaggio 1 — Metti online l'app (scegli UNA strada)

L'app deve stare su un sito web. Entrambe le opzioni sono **gratuite** e si fanno **dal browser**.

### Opzione A — Netlify (la più semplice)

1. Vai su **https://app.netlify.com/drop**
2. Trascina **l'intera cartella `anime-tracker`** nel riquadro.
3. In pochi secondi ottieni un link tipo `https://nome-a-caso.netlify.app`. ✅

> Per cambiare nome al sito: *Site settings* → *Change site name*.

### Opzione B — GitHub Pages

1. Crea un account su **https://github.com**.
2. **+ → New repository** → nome es. `myappleanime`, lascia **Public**, crea.
3. Nella pagina del repository: **uploading an existing file** → trascina **tutti i file e le cartelle** del progetto → **Commit changes**.
4. **Settings → Pages** → Branch: **main**, cartella **/ (root)** → **Save**.
5. Dopo 1-2 minuti compare il link: `https://tuonome.github.io/myappleanime/` ✅

---

## Passaggio 2 — Installa l'app sull'iPhone

1. Apri il link con **Safari** (deve essere Safari).
2. Pulsante **Condividi** (quadrato con freccia in alto).
3. **«Aggiungi a Home»** → **Aggiungi**.

Ora MyAppleAnime ha la sua icona e si apre a tutto schermo. 🎉

---

## Passaggio 3 — Attiva i salvataggi cloud con Firebase (consigliato, gratuito)

Senza questo passaggio l'app salva comunque tutto **sul dispositivo**.
Con Firebase invece i tuoi dati si sincronizzano e non li perdi mai.
Gli script sono **già pronti** nell'app: devi solo creare il tuo progetto e incollare la configurazione.

1. Vai su **https://console.firebase.google.com** (accedi con un account Google) → **Crea progetto** (nome a piacere; Analytics può restare disattivato).
2. Nel menu **Build → Firestore Database → Crea database** → scegli **modalità test** → crea.
3. **Build → Authentication → Get started → Sign-in method** → abilita **Anonimo** → salva.
4. Icona **ingranaggio → Impostazioni progetto** → sezione *Le tue app* → icona **`</>`** (Web) → registra l'app (nome a piacere, senza hosting) → ti mostra un blocco `firebaseConfig` → **copia i valori**.
5. Apri il file **`js/firebase-config.js`** (puoi farlo anche dal sito GitHub: clic sul file → matita per modificare) e incolla i tuoi valori seguendo l'esempio dentro al file.
6. Ricarica online il file modificato. Alla prossima apertura vedrai **«☁️ Sincronizzazione cloud attiva»**.

> I valori di `firebaseConfig` non sono segreti: è normale che stiano nel codice. La sicurezza si imposta dalle *Regole* di Firestore (la modalità test va bene per uso personale; dopo 30 giorni Firebase ti chiederà di confermarle).

---

## Aggiornare l'app in futuro

Ricarica i file modificati nello stesso posto (Netlify o GitHub).
Per forzare l'iPhone a scaricare la nuova versione, apri `sw.js` e alza il numero di versione (`myappleanime-v4` → `myappleanime-v5`).

---

## Problemi comuni

- **Le sezioni non si caricano:** l'API gratuita ha un limite di richieste; aspetta qualche secondo e riprova.
- **«Aggiungi a Home» non compare:** usa **Safari**, non Chrome.
- **Non vedo le modifiche:** chiudi e riapri l'app, oppure alza la versione in `sw.js`.
- **La sincronizzazione non parte:** ricontrolla di aver abilitato *Firestore* e l'accesso *Anonimo*, e che la config incollata non abbia errori.

**Dal PC:** l'app funziona anche dal browser del computer — le file di anime si scorrono trascinandole col mouse.

Buona visione! 🍿
