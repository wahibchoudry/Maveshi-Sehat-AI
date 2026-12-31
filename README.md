<div align="center">

<img src="maveshi-sehat-admin/src/assets/logo_circular.png" alt="Maveshi Sehat AI logo" width="130">

# Maveshi Sehat AI · مویشی صحت

**A livestock health platform for farmers in Pakistan, in English and Urdu**

[![Tests](https://github.com/AwaisShahbir/Maveshi-Sehat-AI-/actions/workflows/tests.yml/badge.svg)](https://github.com/AwaisShahbir/Maveshi-Sehat-AI-/actions/workflows/tests.yml)

[Admin portal](https://maveshi-sehat-admin.vercel.app) · [Pharmacy portal](https://maveshi-sehat-pharmacy.vercel.app) · [API](https://maveshi-sehat-api.onrender.com)

</div>

Many farmers live far from a veterinarian. With Maveshi Sehat AI they photograph a sick cow or buffalo, get a first assessment within a minute, talk to a verified vet by chat or call, and order the medicine, all from one Android app. An AI result is only a first assessment and does not replace a vet.

## Contents

- [Who uses it](#who-uses-it)
- [Features](#features)
- [How it is built](#how-it-is-built)
- [Getting started](#getting-started)
- [Tests](#tests)
- [Security](#security)
- [Current limits](#current-limits)

## Who uses it

| Role | Where | What they do |
| :--- | :--- | :--- |
| Farmer | Android app | Scan animals, consult vets, keep vaccination records, order medicine |
| Veterinarian | Android app | Accept cases, chat and call, write prescriptions, plan vaccinations |
| Pharmacy | Web portal | Manage medicines, stock and orders |
| Admin | Web portal | Verify vets and pharmacies, follow diseases by region, approve payments |

## Features

### AI disease scan
- A Roboflow model trained on cattle diseases looks for known signs. Google Gemini then examines the same photo together with those findings and writes the result in both languages.
- The result shows the disease, confidence, risk, visible signs, breed, first aid, what to avoid, how it spreads and how soon a vet is needed.
- When the two models disagree, or the confidence is low, the scan is marked for a vet's review. If the photo cannot be checked, the app says so and no scan is used up.
- Each animal has its own ID, so its scans form a history.
- Ten scans are free. A monthly or yearly plan removes the limit.

### Sehat Assistant
- A chat assistant for livestock questions in English, Urdu and Roman Urdu, by text or voice.
- Its answers can link to pages of the app, for example the list of vets.

### Consultations
- Farmers choose a verified vet for a chat, a video consultation or a visit, and can attach a scan.
- One account can have both sides. A farmer who is a licensed vet applies from the profile page, and after an admin's approval switches between the two with one tap.
- Chat with photos, prescriptions, voice and video calls. Calls also ring on a locked phone.
- The vet closes a case with an outcome, advice and a follow-up date. The farmer is reminded on that day and can rate the consultation.

### Vaccinations
- One list with the farmer's own entries and those a vet advised in the chat.
- Reminders come three days before a dose, on the day, and when it was missed.

### Medicine orders
- Farmers buy from approved pharmacies, paying on delivery or by uploading a payment receipt.
- The server works out prices, stock, delivery and commission itself and never trusts the app's numbers.

### Heat stress alerts
- The server checks the weather of districts across Pakistan every two hours, calculates the Temperature-Humidity Index (THI) and warns farmers in districts where it is dangerous.

### Also in the platform
- A community forum, push notifications, dark mode, and reports that can be printed or saved as PDF.
- Full right-to-left layout in Urdu, with Noto Nastaliq titles and Noto Naskh text.
- Outbreak alerts for admins when one disease appears repeatedly in a district.

## How it is built

```mermaid
flowchart LR
    App["Android app<br>React Native"] -->|HTTPS, Socket.IO| API
    Admin["Admin portal<br>React"] -->|HTTPS| API
    Pharmacy["Pharmacy portal<br>React"] -->|HTTPS| API
    API["Backend<br>Express, Socket.IO"] --> DB[("PostgreSQL")]
    API --> AI["Gemini, Roboflow, Groq"]
    API --> Services["Firebase, Safepay, Brevo, Open-Meteo"]
    App <-->|Voice and video| Agora
```

| Folder | Content |
| :--- | :--- |
| [`maveshi-sehat-app`](maveshi-sehat-app) | Android app for farmers and vets |
| [`maveshi-sehat-backend`](maveshi-sehat-backend) | API, database and automated tests |
| [`maveshi-sehat-admin`](maveshi-sehat-admin) | Admin portal |
| [`maveshi-sehat-pharmacy`](maveshi-sehat-pharmacy) | Pharmacy portal |

| Part | Technology |
| :--- | :--- |
| App | React Native 0.83, React 19, Kotlin modules for audio, printing, storage and incoming calls |
| Backend | Node.js, Express 5, PostgreSQL, Socket.IO |
| Portals | React 19, Vite, Tailwind CSS 4, Recharts |
| Disease scan | Roboflow, Google Gemini |
| Assistant | Google Gemini, with Llama 3.3 70B on Groq as the fallback |
| Voice | Speech to text: Gemini, then Whisper on Groq. Text to speech: Microsoft Edge voices, then Google |
| Calls | Agora |
| Notifications, email, payments | Firebase Cloud Messaging, Brevo, Safepay |
| Hosting | Render (backend), Neon (database), Vercel (portals) |

## Getting started

You need [Node.js](https://nodejs.org) 24 and [PostgreSQL](https://www.postgresql.org/download/). The app also needs [Android Studio](https://developer.android.com/studio) with Android SDK 36. The four parts are separate npm packages, so run each command inside its own folder.

### 1. Backend

Create an empty database, copy `.env.example` to `.env`, and fill in `JWT_SECRET` and the `DB_*` values.

```bash
cd maveshi-sehat-backend
npm install
node setupDatabase.js   # creates the tables, needed once
npm start               # http://localhost:5000
```

The other settings are optional, and each one turns on its own feature:

| Setting | Needed for |
| :--- | :--- |
| `GEMINI_API_KEY` | Disease scan, assistant, voice |
| `ROBOFLOW_API_KEY` | The second model of the scan |
| `GROQ_API_KEY` | Fallback for the assistant and voice |
| `BREVO_API_KEY` | Emails, including the code that confirms a new account |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Push notifications |
| `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE` | Voice and video calls |
| `SAFEPAY_*` | Online payments |

### 2. Portals

```bash
cd maveshi-sehat-admin   # or maveshi-sehat-pharmacy
npm install
npm run dev
```

The portals use the live server unless `VITE_API_URL=http://localhost:5000` is set.

### 3. App

Connect an Android phone or start an emulator, then:

```bash
cd maveshi-sehat-app
npm install
npm start               # keep this running
npm run android         # in a second terminal
```

The app uses the live server. Release versions are signed with a private key that is not in this repository.

## Tests

```bash
cd maveshi-sehat-backend
npm test                # everything, about 15 seconds
npm test orders calls   # only some areas
```

70 tests call the real server over HTTP and sockets. They cover login and access, disease scans, orders, payments, consultations, vaccinations and calls. They use a temporary PostgreSQL database and replace all outside services, so they need no keys and never touch real data. GitHub runs them on every push.

## Security

- Every route needs a login unless it is on a short public list, which a test checks. The account's role and status are read from the database on each request.
- Passwords are hashed. Codes sent by email expire after ten minutes and allow five attempts, and repeated failed logins are blocked.
- Farmers, vets and pharmacies only reach their own data.
- An online payment counts only after Safepay itself has confirmed the amount. The payer's number is never stored.
- Uploads are limited in size, and the web portals are the only websites that may call the API.

## Current limits

- The app is for Android only.
- Online payments run in Safepay's test mode, so no real money moves.
- The automated tests cover the backend. The app and the portals are tested by hand.

---

Developed by Awais Shahbir and team.
