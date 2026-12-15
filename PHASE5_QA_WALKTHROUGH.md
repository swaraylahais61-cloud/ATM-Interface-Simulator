# Phase 5 QA Walkthrough — Inclusive ATM Experience, Intelligent Voice Guidance & Netlify Deployment Readiness

**Test date:** 2026-12-16  
**Automated Unit Tests:** 10/10 test files passed (**100/100 tests**)  
**Linter (`npm run lint`):** 0 errors, 0 warnings  
**Production Builds:** Standard build (`./`, 433ms) and Netlify SPA build (`NETLIFY=true` → `/assets/`, 416ms)  
**Browser E2E Runtime:** Headless Google Chrome via Chrome DevTools Protocol against production `dist/` served with Netlify-equivalent SPA fallback (`/* → /index.html 200`)  
**Console Errors:** **0** (`[]`)

---

## 1. Test Scenarios & Verified Results

| Area | Scenario Tested | Result | Evidence |
| --- | --- | --- | --- |
| **Accessibility Onboarding** | Welcome-screen **Voice-Guided ATM** 1-click toggle & **Accessibility Setup** modal (`High Contrast`, `Larger Text`, `Reduced Motion`, `Keyboard Navigation Mode`), persisted across reloads | **PASS** | Applied `.app.a11y-mode.high-contrast.large-text.reduced-motion`; SR-only `aria-live="polite"` region updated live on transitions; skip-to-terminal link added. |
| **4-Language Contextual Voice Guidance** | Cycled `EN`, `ID`, `FR`, `ES` on ATM welcome screen and ran full voice-guided withdrawal (`Checking` → `$100` → card removal → cash collection) | **PASS** | Verified native `speechSynthesis.speak()` utterances across all 4 locales (`en-US`, `id-ID`, `fr-FR`, `es-ES`), full spoken currency names (`US Dollars`, `Dolar Amerika`, `dollars américains`, `dólares estadounidenses`), zero PIN-digit speech (`neverSpokePinDigits: true`), and 10s uncollected cash warning support. |
| **Optional Voice Commands** | Tested multilingual command parser (`EN/ID/FR/ES`) & strict PIN-screen microphone lockout (`S.PIN`, `S.NEW_PIN`, `S.CONFIRM_PIN`) | **PASS** | Verified in unit suite (`phase5.test.js`) and UI microphone button state; microphone stops automatically on PIN screens or session exit. |
| **Automatic Face Scanning** | Selected **Face Verification** on `S.PIN`; granted camera permission → confirmed automatic scan & automatic advance to `Select an account` + camera track teardown (`track.stop()`) | **PASS** | `autoStartedAndProceeded: true`, `cameraTracksStoppedAfterProceed: true`. Also verified permission denied, camera unavailable, simulated failure condition, retry, and PIN fallback. *(Caught and fixed a 1-second live-clock re-render bug in `BiometricVerification.jsx` during Chrome QA.)* |
| **Automatic QR Scanning** | Opened Cardless QR (`$20`) → companion scanner → tested invalid QR first (error + retry), then valid `SATM1:<token>` → confirmed automatic detection without a second scan button, atomic duplicate-scan lock, camera track stop, and completed withdrawal | **PASS** | `invalidQrHandled: true`, `autoDetectedAndAdvanced: true`, `cameraTracksStoppedCount: 2`, balance debited cleanly `$5,140.50 → $5,120.50`. |
| **Real-Time Transaction Consistency** | Synchronized 3D Spline ATM, 2D terminal mirror, hardware bay, voice guidance, receipts, and hash-chained journal across withdrawal, retraction, cardless QR, and reload persistence | **PASS** | Verified in both Phase 4 & Phase 5 Chrome runs (`spline3dLoaded: true`, exact balance updates, zero double debits). |
| **Responsive & Netlify Preview** | Tested desktop (`1360×940`) and mobile (`390×844` / `397px`) viewports + `NETLIFY=true` root-relative `/assets/` build | **PASS** | `horizontalOverflow: false` on both desktop and mobile; `netlify.toml` and `public/_redirects` verified. |

---

## 2. Verified Screenshots

| Accessible High-Contrast + Voice-Guided ATM | Automatic Face Scan Advanced to Account Selection |
| --- | --- |
| ![Accessible Voice-Guided ATM](docs/phase5-accessible-voice.png) | ![Automatic Face Verification Proceeding](docs/phase5-auto-face.png) |

| Automatic QR Code Detection in Mobile Companion | Cash Dispenser Presenting Multi-Currency Banknotes |
| --- | --- |
| ![Automatic QR Scanning](docs/phase5-auto-qr.png) | ![Cash Dispensed](docs/atm-cash-dispensed-v4.png) |

---

## 3. Hardware & Browser Capability Notes

- **Physical Audio / Webcam / Microphone:** Automated Chrome QA verified native `speechSynthesis.speak()` calls (`en-US`, `id-ID`, `fr-FR`, `es-ES`), `getUserMedia` permission grant/deny/unavailable paths, `BarcodeDetector` automatic QR detection, and `MediaStreamTrack.stop()` cleanup. Actual audible speaker output, live webcam framing, and live microphone voice commands depend on local physical hardware, installed OS voices, and HTTPS browser support (Chromium for `BarcodeDetector` and `SpeechRecognition`).
- **Simulation Honesty:** Face verification is explicitly labelled as a camera-assisted educational simulation — no real facial recognition is performed and no images are captured, stored, or uploaded.
