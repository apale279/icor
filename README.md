# INVESTIGATIO CORDIS — Database Clinico

Applicazione React per la raccolta dati clinici di pazienti
con arresto cardiaco e/o ECMO.

## Stack tecnologico
- React + Vite
- Firebase Firestore (database)
- Firebase Authentication
- Vercel (hosting)

## Setup locale

### 1. Clona il repository
```bash
git clone [url-repository]
cd [nome-cartella]
```

### 2. Installa le dipendenze
```bash
npm install
```

### 3. Configura Firebase
Copia `.env.example` in `.env.local` (Vite legge anche `.env`):
```bash
cp .env.example .env.local
```

Apri `.env.local` e compila tutte le variabili con i valori
del tuo progetto Firebase (vedi sezione Firebase Setup).
Dopo ogni modifica alle variabili, **riavvia** `npm run dev`.

### 4. Avvia in locale
```bash
npm run dev
```

L'app sarà disponibile su http://localhost:5173

## Firebase Setup

### Crea il progetto
1. Vai su https://firebase.google.com
2. Clicca "Aggiungi progetto"
3. Scegli un nome (es: cardicu-db)
4. Disabilita Google Analytics (non necessario)
5. Clicca "Crea progetto"

### Configura Firestore
1. Nel menu laterale: Build → Firestore Database
2. Clicca "Crea database"
3. Scegli "Inizia in modalità produzione"
4. Scegli la region: eur3 (europe-west)
5. Clicca "Avanti" poi "Crea"

### Configura le regole Firestore
1. Vai su Firestore → Regole
2. Sostituisci il contenuto con le regole del file
   `firestore.rules` incluso nel progetto
3. Clicca "Pubblica"

### Configura Authentication
1. Nel menu laterale: Build → Authentication
2. Clicca "Inizia"
3. Vai su Sign-in method
4. Abilita "Email/Password"
5. Salva

### Ottieni le credenziali
1. Vai su Impostazioni progetto (icona ingranaggio)
2. Scorri fino a "Le tue app"
3. Clicca "</>" per aggiungere un'app web
4. Dai un nickname (es: cardicu-web)
5. NON spuntare Firebase Hosting
6. Clicca "Registra app"
7. Copia i valori di firebaseConfig nel file `.env`

## Deploy su Vercel

### Prima volta
1. Vai su https://vercel.com
2. Clicca "Add New Project"
3. Importa il repository GitHub del progetto
4. Nella sezione "Environment Variables" aggiungi
   tutte le variabili `VITE_FIREBASE_*` con i valori
   del tuo progetto Firebase
5. Clicca "Deploy"

### Deploy successivi
Ogni push sul branch main fa deploy automatico.
Non serve fare nulla manualmente.

### Variabili d'ambiente su Vercel
Le variabili devono essere aggiunte su Vercel con
gli stessi nomi esatti del file `.env`:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_GOOGLE_MAPS_API_KEY` (opzionale, per distanza chiamate AREU)

## Google Maps Setup (opzionale)

Il calcolo automatico della distanza (chiamate AREU → IRCCS San Gerardo Monza) richiede una Google Maps API key.

1. Vai su https://console.cloud.google.com
2. Abilita **Distance Matrix API**
3. Crea una API key
4. Aggiungi `VITE_GOOGLE_MAPS_API_KEY=la_tua_key` in `.env.local`
5. Su Vercel aggiungi la stessa variabile in Settings → Environment Variables

Se la key non è presente, il campo distanza resta modificabile manualmente.

## Modulo Chiamate AREU

Registro chiamate ECMO dalla centrale AREU: route `/chiamate`, collection Firestore `chiamate/{chiamataId}` (ID formato `C_YYYY_NNN`).

## Struttura database
Vedi `SCHEMA.md` per la struttura completa
del database Firestore con tutte le 23 collezioni
e i 492 campi.
