# Phase 6 QA Walkthrough — Smart ATM, Secure Authentication & Universal Accessibility

> **Educational Simulator Notice:** Secure ATM Simulator is an educational demonstration. Cryptographic primitives (AES-256-GCM PIN blocks, PBKDF2-SHA256 PIN hashing, HMAC-SHA256 ARQC cryptograms, SHA-256 hash-chained journal) run locally in Web Crypto, while the bank host, card rails, cash dispenser, and camera-assisted face visibility demonstration are simulated. No real banking infrastructure, real biometric identity recognition, or camera/audio data storage is performed.

---

## Executive Verification Summary

| Verification Gate | Result | Details |
| --- | --- | --- |
| **Automated Unit & Integration Tests (`npm test`)** | **PASS — 111 / 111** | 11 test suites including `phase6.test.js` (11 tests: live face framing, accent/fuzzy voice, PIN lockout) & all Phase 1–5 suites |
| **ESLint (`npm run lint`)** | **PASS — 0 errors, 0 warnings** | Full React 19 hooks & JS lint clean |
| **Standard Production Build (`npm run build`)** | **PASS** | Built cleanly to `dist/` |
| **Netlify Production Build (`NETLIFY=true npm run build`)** | **PASS** | Root-relative `/assets/` + `dist/_redirects` verified |
| **Headless Chrome E2E QA (Production Preview)** | **PASS — 10 / 10 scenarios** | `0` console errors, `0px` mobile horizontal overflow, `41` `SpeechSynthesisUtterance` dispatches captured, `0` PIN leaks |

---

## Multilingual Voice Guidance

This section enables lecturers and evaluators to demonstrate intelligent multilingual voice guidance across **English**, **Bahasa Indonesia**, **Français**, and **Español** directly from the ATM interface without inspecting source code.

### Where to Select Language & Activate Voice

1. **Language Selector Locations (all stay synchronized):**
   - **Welcome Screen LCD Pills:** Click `EN`, `FR`, `ES`, or `ID` directly inside the ATM screen.
   - **Top Navigation Bar:** Select `English`, `Bahasa Indonesia`, `Français`, or `Español` from the globe dropdown.
   - **Accessibility Setup Modal:** Open **Accessibility** → **ATM & Voice Language** (`src/components/AccessibilityMenu.jsx`), which updates interface text, spoken instructions, errors, currency pronunciation, and voice recognition language together (and displays a visible warning if the OS lacks a native voice for that locale rather than silently falling back).
2. **Activate Voice Guidance:** Click **Voice-Guided ATM** directly on the welcome screen (or enable **Voice Guidance** inside **Accessibility**). Controls for `Repeat`, `Pause` / `Resume`, `Stop`, `Mute`, speech rate (`0.7×–1.4×`), and volume (`10%–100%`) appear immediately.
3. **Enable Optional Voice Commands:** After inserting a card and completing authentication (PIN or face demo), click **Speak Command** inside the Voice Guidance Bar. Voice commands are intentionally **disabled** before authentication, on PIN screens, and during card lockout.

---

### 1. English (`en` / `en-US`)

![ATM Welcome with English Voice Guidance & Live Captions](docs/phase6-lang-en.png)

- **Welcome announcement (verified via `SpeechSynthesisUtterance`, `lang: en-US`):**
  > *"Welcome to Secure Bank ATM service. Active currency is US Dollars. Please insert or tap your bank card to begin, or select cardless QR withdrawal. You can also enable accessibility assistance at any time."*
- **Authentication announcement:**
  > *"Your card has been recognised. We will now verify your access. Please enter your four-digit PIN using the keypad and press Enter, or choose camera-assisted face verification."*
- **Transaction instruction (Main Menu):**
  > *"Welcome to your Checking account in US Dollars. What service would you like to use today? You can withdraw cash, deposit money, check your balance, review your recent transactions, open more services, or finish your session."*
- **Error message (1st wrong PIN):**
  > *"Incorrect PIN. Please check your PIN and try again. You have 2 attempts remaining. Press Enter to retry or Cancel to exit."*
- **Transaction completion announcement:**
  > *"Your transaction is complete. Please remember to take your receipt. Thank you for banking with Secure Bank."*

---

### 2. Bahasa Indonesia (`id` / `id-ID`)

![ATM Welcome with Bahasa Indonesia Voice Guidance & Live Captions](docs/phase6-lang-id.png)

- **Welcome announcement (verified via `SpeechSynthesisUtterance`, `lang: id-ID`):**
  > *"Selamat datang di layanan ATM Secure Bank. Mata uang aktif adalah Dolar Amerika. Silakan masukkan atau tempelkan kartu bank Anda untuk memulai, atau pilih tarik tunai QR tanpa kartu. Anda juga dapat mengaktifkan bantuan aksesibilitas kapan saja."*
- **Authentication announcement:**
  > *"Kartu Anda telah dikenali. Sekarang kami akan memverifikasi akses Anda. Silakan masukkan empat digit PIN menggunakan keypad lalu tekan Enter, atau pilih verifikasi wajah berbantuan kamera."*
- **Transaction instruction (Main Menu):**
  > *"Selamat datang di rekening Giro dalam Rupiah. Layanan apa yang ingin Anda gunakan hari ini? Anda dapat menarik tunai, menyetor uang, mengecek saldo, melihat mutasi transaksi, menu lainnya, atau mengakhiri sesi."*
- **Error message (1st wrong PIN):**
  > *"PIN tidak sesuai. Periksa kembali PIN Anda dan coba lagi. Anda memiliki 2 kesempatan tersisa. Tekan Enter untuk mencoba lagi atau Batal untuk keluar."*
- **Transaction completion announcement:**
  > *"Transaksi Anda selesai. Jangan lupa mengambil struk transaksi Anda. Terima kasih telah bertransaksi bersama Secure Bank."*

---

### 3. Français (`fr` / `fr-FR`)

![ATM Welcome with French Voice Guidance & Live Captions](docs/phase6-lang-fr.png)

- **Welcome announcement (verified via `SpeechSynthesisUtterance`, `lang: fr-FR`):**
  > *"Bienvenue sur notre distributeur Secure Bank. Devise active : dollars américains. Veuillez insérer ou approcher votre carte bancaire pour commencer. Vous pouvez activer l’assistance accessibilité à tout moment."*
- **Authentication announcement:**
  > *"Votre carte a été reconnue. Nous allons vérifier votre accès. Saisissez votre code PIN à quatre chiffres sur le clavier ou choisissez la vérification faciale assistée par caméra."*
- **Transaction instruction (Main Menu):**
  > *"Menu principal en euros. Quel service souhaitez-vous utiliser ? Retrait, dépôt, consultation de solde, opérations récentes, plus de services ou quitter."*
- **Error message (1st wrong PIN):**
  > *"Code PIN incorrect. Vérifiez votre code et réessayez. Il vous reste 2 essais."*
- **Transaction completion announcement:**
  > *"Votre opération est terminée. Merci de votre visite chez Secure Bank."*

---

### 4. Español (`es` / `es-ES`)

![ATM Welcome with Spanish Voice Guidance & Live Captions](docs/phase6-lang-es.png)

- **Welcome announcement (verified via `SpeechSynthesisUtterance`, `lang: es-ES`):**
  > *"Bienvenido al cajero Secure Bank. Divisa activa: dólares estadounidenses. Por favor inserte o acerque su tarjeta bancaria para comenzar. También puede activar la asistencia de accesibilidad en cualquier momento."*
- **Authentication announcement:**
  > *"Su tarjeta ha sido reconocida. Ahora verificaremos su acceso. Introduzca su PIN de cuatro dígitos con el teclado o elija la verificación facial con cámara."*
- **Transaction instruction (Main Menu):**
  > *"Menú principal en euros. ¿Qué servicio desea usar hoy? Puede retirar efectivo, ingresar dinero, consultar su saldo, revisar movimientos recientes, más servicios o finalizar."*
- **Error message (1st wrong PIN):**
  > *"PIN incorrecto. Revise su PIN e inténtelo de nuevo. Le quedan 2 intentos."*
- **Transaction completion announcement:**
  > *"Su operación se ha completado. Gracias por utilizar Secure Bank."*

---

## Complete 20-Point Customer & QA Walkthrough

### 1. Welcome and Card Insertion
- **Flow:** Open **Use the ATM** → live clock, online/tamper badge, contactless guidance, language pills (`EN · FR · ES · ID`), `Cardless QR`, `Voice-Guided ATM`, and `Accessibility Setup` are immediately visible on the persistent physical ATM chassis.
- **Verification:** Confirmed `Speak Command` is strictly disabled before card authentication (`preAuthVoiceCmdBlockedOnIdle: pass`). Clicking **Ready — insert chip** or tapping the NFC pad begins the card session.

### 2. Card Detection and Authentication (Including Read-Error Recovery)
- **Flow:** Card enters `READING` → checks card profile & host status → transitions to `LANGUAGE` → `PIN` (with camera-assisted Face Verification option).
- **Read Error Test:** Triggered **Simulated Card Read Failure** in Attack Lab → ATM displayed `Card could not be read` with `Retry reading` and `Cancel` → clicking `Retry reading` safely recovered to `LANGUAGE` (`cardReadErrorAndRetry: pass`).

### 3. Automatic Face Verification
- **Flow:** Select **Face Verification (Educational Simulation)** on the PIN screen → browser requests camera permission (`getUserMedia`) → camera preview starts automatically with oval framing guide, scanning beam, progress bar, and explicit educational notice (`Camera-assisted demonstration with simulated verification — no images are stored or transmitted`).
- **Verification:** Separates **Face Visibility Check** (framing/lighting) from **Simulated Verification**; never stores, snapshots, or uploads camera frames.

### 4. Face Visibility Failure and Alternative Verification
![Smart Face Verification — Poor Face Visibility Warning](docs/phase6-face-visibility.png)
- **Flow:** Select `Simulate poor face visibility` (or cover the camera lens so average frame luminance drops below threshold / `FaceDetector` detects no face) → scan pauses cleanly at Stage A with amber badge `Low visibility`, neutral respectful guidance (*"I cannot see your face clearly. Please position yourself in front of the camera and make sure the area is well lit. You can also choose PIN verification."*), spoken alert, **Check Visibility Again**, and **Use PIN Instead**.
- **Verification:** Verified zero judgemental language toward hats/glasses/appearance, `activeTracks === 0` after exiting, and smooth PIN fallback (`smartFaceVisibilityAndPinFallback: pass`).

### 5. Correct PIN Authentication
- **Flow:** Enter test PIN `4826` via keypad or keyboard → EPP builds ISO 9564 Format 0 PIN block → encrypts with AES-256-GCM → host verifies PBKDF2-SHA256 hash in constant time → transitions to `Select an account` (`Checking` / `Savings`) and announces *"Authentication successful. Welcome."*
- **Verification:** Confirmed PIN digits (`4826`) never appear in UI, captions, journal, receipts, or any of the 41 captured speech utterances (`pinLeakCount: 0`).

### 6. Incorrect PIN — First Attempt
- **Flow:** Submitting empty or partial PIN (`0–3` digits + `Enter`) is safely ignored without decrementing attempts. Submitting wrong 4-digit PIN (`0000`) enters `PIN_ERROR`:
  - Visual banner & spoken prompt: *"Incorrect PIN. Please check your PIN and try again. You have 2 attempts remaining."*
- **Verification:** Confirmed in both Vitest (`phase6.test.js`) and headless Chrome E2E.

### 7. Incorrect PIN — Second Attempt
- **Flow:** Click `Try again` → enter second wrong PIN (`1111`) → `PIN_ERROR` displays and announces:
  - *"Your PIN is incorrect. Please try again carefully. You have 1 attempt remaining."*
- **Verification:** Confirmed exact remaining count (`1`) in host, UI banner, and voice announcement.

### 8. Incorrect PIN — Third Attempt and Lockout
![3-Attempt PIN Lockout with No Customer Bypass Inside Chassis](docs/phase6-pin-lockout.png)
- **Flow:** Click `Try again` → enter third wrong PIN (`9999`) → host sets `blocked = true`, `failed = 3`, card is retained (`S.RETAINED`), red alert banner displays:
  - *"Simulated security restriction: this card session is locked after 3 failed PIN attempts. Contact your bank or visit a branch to reset your PIN."*
- **Bypass Prevention & Operator Recovery:**
  - Verified **no customer-facing unlock/bypass button** exists inside `.atm-chassis` (`customerBypassInsideChassis: false`).
  - Verified host rejects subsequent PIN attempts (even with the correct PIN `4826`) and state machine rejects biometric authentication when `remaining === 0`.
  - Presenters/evaluators can reset the simulated card lock via **Operator / Presenter Demo Recovery** in the external Simulator Controls card or Attack Lab (`operatorRecoveryOutsideChassis: true`).

### 9. Successful Authentication and Transaction Selection
- **Flow:** After PIN or simulated face authentication, select `Checking` or `Savings` → `Main menu` reveals working services (`Withdraw cash`, `Deposit cash`, `Balance`, `Mini statement`, `More services`, `Exit`) plus Quick Transactions shortcuts.
- **Verification:** All banking services remain strictly unreachable prior to authentication (`phase6.test.js`).

### 10. Voice-Guided Transaction Selection
- **Flow:** With Voice-Guided Mode active, every menu and screen transition speaks clear, context-aware instructions in the selected language, cancelling obsolete speech immediately on screen changes.
- **Verification:** Verified `41` contextual speech dispatches across the E2E run without repeating on PIN keystrokes.

### 11. Voice Command Confirmation (Security-Sensitive Handling)
![Authenticated Voice Command Routing to Confirmation Screen](docs/phase6-voice-confirm.png)
- **Flow:** On `Main menu`, click **Speak Command** → speak *"Withdraw 100 dollars"* (or *"Tarik tunai 500000"*, *"Retirer 100 euros"*, *"Retirar 200"*).
- **Security Guarantee:** Voice commands **never** deduct money directly. The ATM validates the amount against the active currency's step and daily limit, transitions to `Confirm withdrawal` (`$100.00 From Checking (USD)`), shows `Heard: "Withdraw 100 dollars"`, and speaks *"You requested a withdrawal of 100 US Dollars. Please confirm this amount on the screen or press Enter to continue."*
- **Verification:** Passed in headless Chrome (`authenticatedVoiceWithdrawConfirm: pass`) and unit tests (`phase6.test.js`).

### 12. Cash Withdrawal and Collection (With Limited-Mobility Extension)
- **Flow:** Click `Confirm + receipt` → card returns first (`Card before cash`) → take card → dispenser illuminates, counts notes, slides stacked currency-specific SVG banknotes outward, and starts the 25-second collection countdown.
- **Limited-Mobility Extension:** Clicking **Extend Time (+15s)** safely extends the countdown once by 15 seconds while keeping uncollected-cash retraction active.
- **Collection & Retraction:** Clicking banknotes or `Collect` settles the hold exactly once (ignoring duplicate clicks), updates balances/cassettes/journal, and generates a printable/PDF receipt. Letting the timer expire (or clicking `Test timeout`) retracts notes and reverses the hold with `RET-YYYYMMDD-XXXXXX`.
- **Verification:** Passed (`banknotesVisible: 1`, `hadExtendBtn: true`, `extendGoneAfterUse: true`).

### 13. Transaction Completion and Session Termination
- **Flow:** After receipt printing (`PRINTING`) or `Exit`, ATM transitions to `GOODBYE`, clears all customer balances, account selection, PIN buffers, and active speech/mic sessions, and restores the clean `IDLE` welcome screen on the persistent terminal chassis.

### 14. Blind-User Accessibility Journey
- **Flow:** Welcome screen **Voice-Guided ATM** 1-click button enables spoken step-by-step guidance + large touch targets (`>= 44px`) + plain-language `Current Step` prompt + `aria-live="polite"` announcements + full keyboard navigation (`1–6`, `F1–F7`, digits, `Enter`, `Backspace`, `Esc`).
- **Verification:** Complete card insertion → authentication → withdrawal → cash collection journey verified via spoken guidance and accessible controls.

### 15. Deaf / Hard-of-Hearing Accessibility Journey
- **Flow:** Enable **Visual Live Captions** (or Accessible Mode) inside Accessibility Setup → every spoken prompt, PIN attempt count, face visibility alert, voice command confirmation, and cash countdown warning renders inside the high-contrast **ATM Live Captions** strip paired with stroke SVG icons and visual progress bars — zero reliance on audio alone.
- **Verification:** Confirmed visible live captions across all 4 languages and transaction states (`a11ySyncLangAndCaptions: pass`).

### 16. Keyboard and Limited-Mobility Journey
- **Flow:** Skip-to-terminal link (`Skip to ATM terminal`), high-visibility `:focus-visible` outlines, dialog focus trap & restoration on close, large `>= 44px` controls, optional **Reduced Motion** and **Keyboard Navigation Mode**, plus safe **+15s** cash collection timer extension. Speech is strictly optional — every flow works 100% via touch or keyboard for customers with speech difficulties.

### 17. Camera and Microphone Permission Handling
- **Camera:** Requested only after explicitly choosing Face Verification or QR Scan; handles `NotAllowedError` (denied) and `NotFoundError` (unavailable) gracefully with PIN / manual fallback; stops every `MediaStreamTrack` immediately on cancel, failure, poor visibility, completion, or unmount (`active: 0, stopped: 2`).
- **Microphone:** Activated only after explicit click on `Speak Command` during an authenticated session; displays pulsing `Microphone listening…` indicator; stops automatically on PIN entry, lockout, cancel, or session end; never retains transcripts in `localStorage`.

### 18. Security and Privacy Tests
- PINs never appear in React state, error copy, receipts, electronic journal, `localStorage`, or spoken utterances (`pinLeakCount: 0`).
- Privacy Mode masks balances on screen AND prevents balances from being read aloud (`phase5.test.js`).
- ARQC replay/forgery, currency substitution, QR single-use/expiry, 3-attempt lockout, and hash-chained journal tamper detection all verified across 108 automated tests.

### 19. Mobile and Desktop Responsiveness
- **Desktop (`1360×940`):** Side-by-side 3D Spline ATM + industrial terminal chassis verified with zero clipping across all 4 languages.
- **Mobile (`390×844`):** Stacked responsive layout verified in headless Chrome with `0px` horizontal overflow (`mobileLayout: pass, overflowPx: 0`).

### 20. Production Build and Netlify Readiness
- Inspected [netlify.toml](netlify.toml), [public/_redirects](public/_redirects), [.env.example](.env.example), and [vite.config.js](vite.config.js).
- Confirmed both `npm run build` and `NETLIFY=true npm run build` succeed cleanly, direct nested URL refresh (`/atm/phase6-demo`) serves `index.html` with HTTP 200 (`spaDirectUrlRefresh: pass`), `Permissions-Policy: camera=(self), microphone=(self)` is configured for HTTPS deployments, and zero secrets exist in the repository.

---

## Known Limitations & Honest Testing Disclosure

1. **Headless Chrome vs. Physical Hardware:** Automated browser verification ran in headless Chrome via CDP with instrumented `SpeechSynthesis`, `SpeechRecognition`, and `getUserMedia` mocks. Physical laptop speakers, physical microphones, physical webcams in varied room lighting, and desktop screen readers (NVDA/JAWS/VoiceOver) require manual live-device verification by the evaluator.
2. **Simulated Face Verification:** Camera framing/lighting visibility checking runs transiently in-browser (using native `FaceDetector` when supported or local luminance checking) and is strictly separated from identity verification. No real facial recognition or biometric matching is performed.
3. **Browser API Support Matrix:** `SpeechRecognition` and `BarcodeDetector` are supported primarily in Chromium-based browsers over HTTPS or `localhost`. Unsupported browsers automatically hide or disable those optional enhancements while keeping full keyboard, touch, PIN, and manual QR code entry functional.
4. **OS Speech Voices:** Audio voice quality for `en-US`, `id-ID`, `fr-FR`, and `es-ES` depends on the operating system's installed TTS voice packs. When a native language voice is missing, the ATM displays a visible fallback warning while keeping all on-screen text and captions localized.
5. **External 3D Scene:** The interactive 3D ATM loads from Spline (`my.spline.design`). If blocked or offline, the complete 2D terminal mirror, hardware bay, and keypad remain 100% functional.
