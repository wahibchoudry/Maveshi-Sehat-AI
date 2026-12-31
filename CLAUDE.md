# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Maveshi Sehat AI is a bilingual (English/Urdu) livestock health platform for cows and buffaloes in Pakistan. It has four independent npm packages, with no root workspace; run commands from inside each one:

- `maveshi-sehat-backend/`: Express 5 + PostgreSQL + Socket.IO API (CommonJS), deployed on Render with a Neon database
- `maveshi-sehat-app/`: bare React Native 0.83 app (not Expo) for farmers and vets. Only an `android/` project exists.
- `maveshi-sehat-admin/`, `maveshi-sehat-pharmacy/`: React 19 + Vite portals (ESM, `vercel.json` SPA rewrites)

Everything is plain JavaScript/JSX.

## Commands

```bash
# Backend (port 5000)
node setupDatabase.js     # create base tables; required once on a fresh DB
npm start                 # node server.js, no watch mode
npm test                  # all tests, about 15 seconds
npm test orders calls     # only tests/orders.test.js and tests/calls.test.js

# App
npm start                 # Metro
npm run android
npm run bundle:android    # write the offline JS bundle into android assets
adb reverse tcp:8081 tcp:8081   # physical device/emulator -> Metro (tcp:5000 for a local API)

# Admin / Pharmacy
npm run dev
npm run build
npm run lint              # both portals already have existing lint errors
```

Only the backend has automated tests, and lint is configured only in the two portals. GitHub runs the tests on every push (`.github/workflows/tests.yml`).

The tests (`maveshi-sehat-backend/tests/`, Node's own test runner) call the real server over HTTP and sockets. `run.js` starts an empty PostgreSQL from the programs installed on the computer and deletes it afterwards; it never uses the database in `.env`. The server runs from a copy without `.env`, and `helpers/fakes.js` replaces Brevo, Firebase, Roboflow, Gemini and Safepay, so nothing leaves the computer. Each test file gets its own database and server from `startServer`. Add a test when you add or change a rule about access, money, stock, scans, dates or calls. A new public route must also be added to the list in `auth.test.js`.

`node setupDatabase.js --reset` (or `--force`) drops the core tables. It uses `DATABASE_URL` when set, which may be the hosted database, so check `.env` first.

### Pointing clients at a local backend

- Portals: set `VITE_API_URL=http://localhost:5000`; the default is the production Render URL.
- App: there is no single switch. `src/config.js` exports `API_BASE_URL`, but only `utils/apiClient.js` imports it; the production URL is also hardcoded in individual screens and `utils/`. Grep for `maveshi-sehat-api.onrender.com`. Running the app unmodified talks to production.

### Backend environment

See `.env.example`. `JWT_SECRET` is required (the server exits without it). `DATABASE_URL`, or `DB_USER`/`DB_PASSWORD`/`DB_HOST`/`DB_PORT`/`DB_NAME`; `GEMINI_API_KEY`; `GROQ_API_KEY`; `ROBOFLOW_API_KEY`/`ROBOFLOW_MODEL_ID`/`ROBOFLOW_MODEL_VERSION`; `BREVO_API_KEY`/`BREVO_SENDER_EMAIL`/`BREVO_SENDER_NAME`; `FIREBASE_SERVICE_ACCOUNT_JSON` or `FIREBASE_SERVICE_ACCOUNT_PATH`; `AGORA_APP_ID`/`AGORA_APP_CERTIFICATE`; `SAFEPAY_PUBLIC_KEY`/`SAFEPAY_SECRET_KEY`/`SAFEPAY_WEBHOOK_SECRET`/`SAFEPAY_ENVIRONMENT`.

## Where the docs are stale

`README.md` was checked against the code in December 2026; update it when a service or main feature changes. Email goes through the Brevo HTTPS API (`config/mail.js`), because Render's free tier blocks SMTP. `MAVESHI_SEHAT_SYSTEM_DOCUMENTATION.md` has per-feature walkthroughs; check them against the code.

## Backend architecture

**Routing.** Each `routes/*.js` exports a factory taking `(pool)` or `(pool, io)`. `server.js` mounts almost all of them at `/`, so route files declare full paths (`/api/...`). The exception is `chatbot.js`, which uses relative paths and is mounted at both `/api/chatbot` and `/api/chat`. `POST /api/chat/message` is therefore shared: `chat.routes.js` handles it when `conversationId` is present and otherwise calls `next()` to reach the AI chatbot. SQL is written inline in the handlers; there is no model layer.

**Auth.** `middleware/auth.js` is a deny-by-default gate mounted in `server.js` before every router: a new route needs a token unless it is added to `PUBLIC_ROUTES`. `/api/admin/*` requires an admin and `/api/vet/*` someone with a vet side (`req.user.is_vet`); other role checks sit on individual routes. The account's role and status are re-read from the database on each request. Tokens carry a `kind` (`user` or `pharmacy`) because the two tables have overlapping ids: handlers use `req.user` or `req.pharmacy`, and pharmacy tokens only work under `/api/pharmacy/*`. Always take the caller's identity from there, never from the body or query (older clients still send `userId`, `ownerName` and similar, which are ignored). Use `findOwnConversation`/`findOwnConsultation` before touching chat data. Socket connections authenticate the same way. `detections` belong to `owner_id`; `owner_name` is only a label (names repeat and can change). Rows from before that column, whose name matched several accounts, have no `owner_id`. Login, registration and guest upload limits are in `utils/rateLimits.js`.

Clients also expire idle sessions themselves: app 14 days (`sessionStore.js`), admin 15 minutes, pharmacy 3 minutes. OTP issuing, expiry and attempt limits live in `utils/otpStore.js`; never log codes.

**Accounts.** `users` holds farmers, vets and admins, distinguished by `role`. Farmers go `unverified` -> OTP -> `approved`; vets start `pending` until an admin verifies them. Pharmacies are a separate table with their own login. Names are in English letters in both languages: registration and both profile pages refuse others (`utils/personName.js`, one in the backend and one in the app). Show a vet as `doctorName(name)`, always "Dr.", never "ڈاکٹر".

**Two sides of one account.** Everyone can use the farmer side; the vet side needs an admin's approval (`services/vetAccess.js`). `users.role` is only how the person registered: ask `req.user.is_vet`, or use `IS_VET`/`IS_FARMER` (`utils/accountSides.js`) in SQL, never `role = 'vet'`. In a case, chat or call the person's side is the column they are in (`vet_id` or `farmer_id`). A farmer applies through `POST /api/account/vet-application` (`vet_status`: `pending`, `info_requested`, `rejected`, `verified`, `removed`; the admin's reason is in `vet_message`), and the admin decides with the `*_vet` actions, which leave the farmer side alone; `status = 'blocked'` closes both. `farmer_since` is set when a vet first opens the farmer side. The login token is the same for both. In the app `profile.role` is the side that is open; change it only with `openSide` (`utils/accountSides.js`).

**Schema lives in several places.** `setupDatabase.js` creates the base tables. `config/db.js` runs a large block of idempotent `ALTER`/`CREATE ... IF NOT EXISTS` statements on every startup; add new columns there. It is sent as one multi-statement query, so one failing statement rolls back the whole block, and the server only logs the error and carries on. Some tables are created by their owning module (`admin_settings`, `system_settings`, `chat_logs`, `heat_stress_alerts`).

**Uploads.** Render's disk is ephemeral, so files written to `uploads/` must also be saved with `persistUploadedFile` (`utils/fileStore.js`) into the `uploaded_files` table. `GET /uploads/:filename` serves from disk and falls back to the database.

Uploads are limited to `MAX_UPLOAD_BYTES` (`utils/fileStore.js`, 8 MB). Browser origins are limited to the two live portals and localhost; add others with `CORS_ORIGINS`.

**Shared handlers.** `utils/routeHelpers.js` has `listHandler` (run a query, return its rows), `notifyAdmin` and `saveBase64Image` (writes an upload to disk and the database).

**AI services**, each a provider fallback chain:
- Chat: `aiRouterService.js` applies a regex domain guardrail, detects the language (Urdu script / Roman Urdu / English), builds a farmer or vet prompt, then tries a list of Gemini models, then Groq Llama. Prompt text is spread across `config/systemPrompt.js`, `buildLanguageDirective` in the router, and `getPlatformContext` in `routes/chatbot.js`; keep them consistent. The persona must use masculine Urdu grammar.
- Replies can contain `[Text](app:ScreenName)` links, which the app turns into navigation. Screen names must match the routes in the app's `App.jsx`.
- Disease scan: `diseaseScanService.js` asks the Roboflow model first, then Gemini vision examines the photo together with Roboflow's findings and writes the whole result in English and Urdu. No disease texts or confidence numbers are stored in the code; keep it that way. The confidence is Roboflow's when both found the same disease, otherwise Gemini's own estimate; if they disagree the scan needs a vet's review. When Roboflow is unavailable Gemini works alone (the log says so); when Gemini is unavailable there is no result (503). Only a real result is saved and counted by `POST /api/ai/scan-disease`, which enforces the 10-free-scan limit. Breed origin, visible signs, what to avoid, spread and vet urgency are in `detections.details`. Urdu texts containing Hindi or Bengali letters are dropped (`cleanUrdu`), and the app then translates the English. The app shows a scan through `utils/scanResult.js`. An animal ID (`detections.animal_tag`) stands for one animal of one farmer (`services/animalIds.js`): when it is already saved the app asks whether it is the same animal (`ANIMAL_ID_USED`), and another species is refused. `detections.id` is only the key of one scan; older rows used the animal ID.
- Voice: speech-to-text is Gemini then Groq Whisper; text-to-speech is Edge neural male voices then Google TTS.
- Gemini model names are listed separately in the chat, speech-to-text and vision services.

**Realtime and notifications.** Socket rooms are the conversation ID and `user_<id>`. Chat messages can be sent by socket (`socketHandler.js`) or by the REST fallback in `chat.routes.js`, so message changes usually need both. Send user notifications through `notificationService.sendNotification`, which stores the row, emits on the socket and pushes through `pushService.js` (Firebase, in the language of the app on that phone, `user_push_tokens.language`). Without `FIREBASE_SERVICE_ACCOUNT_JSON` nothing reaches a phone whose app is closed. A user who turned notifications off (`user_notification_preferences`) still gets the row and the socket event, marked `muted: true`, but no push and no pop-up; heat alerts ignore this. The log says for each push whether Firebase accepted it, it was muted, or no phone is registered. `firebase-admin` 14 has only the modular API (`firebase-admin/app`, `firebase-admin/messaging`). `heatStressService.js` starts an in-process interval at boot that polls Open-Meteo and sends district heat alerts.

**Orders** go through `services/orderService.js` inside `withTransaction` (`utils/transaction.js`). The server works out prices, the Rs. 150 delivery charge, commission and payment status, and never trusts the app's. An order has one pharmacy, and cancelling it returns the stock and the commission. Never update `orders.status` directly. Deleting a medicine only hides it (`medicines.deleted_at`), so orders keep their items: leave hidden ones out of every medicine list. Installed older apps still send `totalPrice`, which is only compared: a mismatch answers 409 `PRICE_CHANGED`.

**Settings with effects.** Pharmacy store settings are JSON in `pharmacies.settings` (`utils/pharmacySettings.js`). Admin alert switches and the scan confidence threshold are read in `services/adminAlerts.js`.

**Consultations** go through `services/consultationService.js`; never update `consultations.status` directly. A case is `pending` -> `approved` or `rejected`, then `completed` when the vet closes it with an outcome and advice; a farmer can cancel a pending one (`cancelled`). Chat and calls are open only while it is `approved` (`isChatOpen`), except that installed older vet apps may still send their closing message for one minute. Each case has its own conversation. Removing a closed case only hides it for the caller (`hidden_by_farmer`/`hidden_by_vet`); nothing is deleted. A follow-up is a new case with `follow_up_of`, and `startFollowUpReminders` reminds the farmer when the date the vet set arrives. Visit times are Pakistani clock time without a zone: read `appointment_at`, not `appointment_date`.

**Vaccinations** go through `services/vaccinationService.js`. `farmer_vaccinations` holds one row per dose: the farmer's own, and those a vet sent as a chat message (`message_id`). A row stays `Upcoming`, even when late, until the farmer marks it as given; a dose given with a next one due is two rows. The vet decides the dose after a planned one (`repeat_days`), which is added when the farmer marks the first as given, counted from that day; the farmer chooses it only for their own entries. `reminder_stage` sends each reminder once: three days before, on the day and when missed (Pakistani dates, from 8 am). Removing a vet's entry only hides it. Installed older apps send `administeredDate` and always a date given, even for a planned dose; `readVaccination` handles that.

**Voice and video calls** share one system; `isVideo: false` marks a voice call. The Agora project requires tokens, so nothing connects (error 110) unless the server has `AGORA_APP_CERTIFICATE`. `POST /api/calls/token` gives the two people in a conversation the room and token. Ringing, answering and hanging up go through `services/callService.js`, reached by socket (`socketHandler.js`) or, for a call declined on the lock screen, by `POST /api/calls/reject`. It sends call events to both people's personal rooms, re-sends a still-ringing call to a phone that connects late, and turns the notification of an unanswered call into a missed call. Phones whose app rings by itself (`user_push_tokens.rings_calls`) get data-only pushes (`incoming_call`, `call_over`); older apps get an ordinary notification. In the app, `CallContext` owns the incoming-call popup while the app is on screen; otherwise `IncomingCall.kt` rings, with `IncomingCallActivity` on a locked phone. That part works without React Native and must not keep its state in memory, because Android may remove the app while it rings. An accepted call opens the app over the lock screen until the call ends (`leaveLockScreen`). `ChatScreen` places and answers calls, and rings the other phone only after its own side has joined.

**Online payments** for a subscription go through Safepay: `safepayService.js` talks to its API, `paymentService.js` holds the rules, and `payments` stores each attempt. JazzCash/Easypaisa is a Raast payment request the farmer approves in their wallet app; cards are paid on Safepay's page in the browser, which returns through `/payments/return` and `maveshisehat://payment`. Nothing is unlocked until `refreshPayment` has asked Safepay and the amount matches; the signed webhook only triggers that check. Never store or log the payer's number. Without the `SAFEPAY_*` keys the app offers only proof upload. In `sandbox` anyone can pay with a published test card. The plans on sale (monthly Rs. 300, yearly Rs. 3,000) and their prices are in `PLANS` in `subscriptionService.js`; look one up with `findPlan` and turn it on only through `activateSubscription`. `findPurchaseProblem` refuses a payment or proof while a plan is running (only a longer plan can be bought until its last 7 days) or while a proof is under review; the app shows the plans listed in `buyablePlans`. The app's texts for them are in `utils/plans.js`. Only the number of scans depends on the plan, so list no other paid features.

**All other payments are manual.** Users upload JazzCash proof for subscriptions, orders and pharmacy commission settlements, which is then approved or rejected through the API. Pharmacies can be locked over unpaid commission.

## Mobile app architecture

- `App.jsx` registers every screen in one native stack. Screens are grouped into `screens/shared`, `screens/user` (farmer) and `screens/vet`, with most styles in matching `src/styles/<Screen>Styles.js` files.
- State is held in small module-level stores with subscribe functions (`utils/profileStore.js`, `cartStore.js`, `recordsStore.js`), not Redux. `profileStore` is the source of the current user, language and dark mode.
- Resolve stored image paths with `resolveAppImageUrl` (`utils/imageUrl.js`); release builds block `http://`.
- Call the backend with `apiFetch` and open sockets with `createSocket` (`utils/apiClient.js`): they attach the token and send the user to Login on a 401. Use plain `fetch` for third-party APIs so the token never leaves our backend.
- Log out only through `utils/logout.js`: it unregisters the phone's push token before clearing the session.
- Consultations: `MyConsultationsScreen` (farmer) and `VetConsultationsScreen` list cases, not people, with `useConsultations`; `ConsultationDetailsScreen` holds everything that is not in the list or chat. Status labels, colours, names and actions are in `utils/consultations.js`, the shared parts in `components/consultation/`.
- Vaccinations: vet (in the chat) and farmer use the same `VaccinationForm`; it, `DoneSheet` and `VaccinationCard` are in `components/vaccination/`. Choose from a list that can grow with `SelectField` (a dropdown with search) and dates with `DateField`; calculate with `utils/days.js`, where a day is `YYYY-MM-DD` on the phone's calendar.
- Disease scan: `AiScanScreen` goes photo -> animal ID -> result, with its parts in `components/scan/`. The plan belongs under Profile -> Subscription; the scan page mentions it only when three or fewer free scans are left (`useSubscription`).
- `HeatAlertScreen` gets its weather straight from Open-Meteo through `utils/weather.js`; `GET /api/weather/heat-stress` serves older apps and answers 503 when there is none. Never fill in a missing measurement.
- Use `BottomSheet` with `FormParts` for forms in a pop-up, and `KeyboardPadding` around a screen with a text box at the bottom: targeting Android 16, the window no longer resizes for the keyboard. Do not use React Native's `KeyboardAvoidingView`: it leaves a gap after the keyboard closes. Take colours from the theme (green for main actions, amber for waiting, red for declining and errors, grey for the rest). Give every transparent `Modal` `statusBarTranslucent`, so its shading covers the whole screen.
- Notifications are displayed only by `notificationService.js` while the app is on screen, and by Android itself otherwise (icon `drawable-*/ic_notification.png`, a one-colour version of the logo because Android shows only its shape; channel and colour in `firebase.json`); screens listen to `new_notification` just to refresh. The profile switch is `NotificationsRow`, which reads and saves the server's setting. Notifee's `BlockStateBroadcastReceiver` is removed in the manifest, because its job never ended and Android repeated it for ever; `MainApplication` ends the jobs that older versions left. The app has no other WorkManager jobs. A new notification type needs its channel in both `pushService.js` and `notificationService.js`, and its screen in `TARGET_SCREENS`.
- `CallContext` wraps the navigator to handle incoming calls on any screen; Agora video logic is in `hooks/useAgoraCall.js`.
- Custom Kotlin modules in `android/app/src/main/java/com/maveshisehatapp/` provide audio record/playback (`AudioModule`), printing or saving a page as PDF (`DocumentPrinterModule`) and persistent storage (`SessionStorageModule`, used instead of AsyncStorage), call support (`CallSupportModule`, the way from JavaScript to `IncomingCall.kt`, with `CallService` keeping the microphone on in the background) and the layout direction (`LayoutDirectionModule`). Changing them needs a native rebuild.
- Reuse the shared pieces before copying a screen: `components/common/` (headers, bottom navs, info sheets), `components/consultation/CaseParts.jsx`, `hooks/useSyncedRecords.js`, and the style builders in `styles/shared.js`, which most `<Screen>Styles.js` files spread in.
- Release versions are signed with the key in `~/.maveshi-sehat/` (`release.jks` and `signing.properties`), made once with `android/create-signing-key.ps1`. Never commit, print or replace it: phones accept updates only with the same key. Without it a release gets the public sample key and Gradle warns; such a version must not be handed out.
- The app supports Android 7.0 (API 24) and newer. `network_security_config.xml` adds the ISRG Root X1 certificate (`res/raw/isrg_root_x1.crt`), which Android 7.0 lacks and the weather service needs; `src/debug` has a copy that also allows `http://` for Metro.
- Gradle dependency versions are locked in `android/gradle.lockfile`. After changing a native dependency, run `./gradlew :app:dependencies --write-locks` in `android/` and commit the lockfile, or the build fails.
- No inline styles and no `StyleSheet.create` inside a component file: each screen and component has its own `src/styles/<Name>Styles.js` exporting `getStyles(colors, isDark)`. For a style that depends on state, add a named style and pick it. Read them with `useStyles(getStyles)`. Status colours come from `styles/toneStyles.js` (green, amber, red, grey), bar widths from `percentWidth`, and space above the phone's navigation bar from `useBottomSpace`. Only animations and rotations stay inline. There is no `className` styling.
- Every screen takes its values from `utils/theme.js`: `TYPE` for text, `RADIUS` for corners, `colors` for the rest, plus `cardStyle` and `primaryButtonStyles` from `styles/shared.js`. Use `colors.primaryFill` behind white text and `colors.primary` for green text and icons; they differ in dark mode. Pages use `ScreenHeader` (with `HeaderButton` and `SearchBox`), `FarmerBottomNav` or `VetBottomNav` (with `assistant` for the round AI button; leave about 80 px free at the end of the page, and leave it out where something else is in that corner), `FilterTabs`, `Pill`, `StatsRow` and `SettingsRow`; both home pages share `HomeHeader`, `HeroCard` (the green main card) and `QuickActions`; the vet's numbers come from `utils/vetWork.js`, both profile pages `ProfileCard`. Sign-in pages spread in `authFormStyles`. Check every change in light and dark mode.

**Urdu layout.** In Urdu the whole app is right-to-left. Page titles are in Noto Nastaliq Urdu, everything else in Noto Naskh, which stays readable at small sizes. Before Android 10 titles are in Naskh too, because Android 7 puts the dots of Nastaliq in the wrong places.
- Import `Text` and `TextInput` from `components/common/Text.jsx`, never from `react-native`: they pick the font, line height and direction from the text itself (`utils/urduText.js`), so screens need no `isUrdu` styling. React Native swaps left and right styles in Urdu, so do not set `textAlign: 'right'` for Urdu.
- Use `DirectionIcon` for arrows, chevrons and the send icon, so they turn with the layout.
- The direction is read only when the app starts. `utils/layoutDirection.js` restarts the app after a language change, only on screens where nothing is lost; `LayoutDirectionModule.kt` keeps the language for the next start. Restore a saved session with `restoreSession` (`profileStore.js`), and change the language with `setUserLanguage`.
- Give the `Text` of a page title the `heading` prop, so every title gets the same font and size.
- The fonts are in `android/app/src/main/assets/fonts/`, without English letters and digits so that those look the same everywhere, with a copy of the Naskh in `res/font/` for Android's own pop-ups (`values-ldrtl/styles.xml`). The `AppText` style stops Android from cutting off Nastaliq strokes; keep `values/` and `values-v35/` in step.

**Translations.** Wrap UI text as `t('English text')` from `useTranslation()`; the English string is the key. Lookup order is the runtime cache, `STATIC_URDU_DICTIONARY` in `utils/translate.js`, then an async `POST /api/translate`. The backend keeps its own dictionary (`BUILTIN_URDU_DICTIONARY` in `routes/translate.routes.js`), so add new strings to both, and remove a string from both when nothing uses it any more. Never build a key from changing values (`t('High: ' + n)`); translate the words and add the number outside. Database records and notifications often carry paired fields (`title_en`/`title_ur`, `name_urdu`).

## Portals

Admin uses React Router with routes in `src/App.jsx`. Pharmacy has no routes at the top level; `App.jsx` switches between login, register and dashboard with a `currentView` state. Both use Tailwind v4 through the Vite plugin alongside per-page CSS files in `src/styles/`. Both call the API through `apiFetch` from `src/config.js`. The portals deploy separately, so they can't share source files. In admin, pass stored file URLs through `resolveImageUrl` from `src/config.js`.
