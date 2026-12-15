# Secure ATM Simulator

**Live demo: https://atm-interface-simulator.netlify.app**

An interactive educational ATM simulator that demonstrates modern banking security, physical ATM hardware workflows, multilingual voice assistance, and universal accessibility around a real-time 3D cash machine built in [Spline](https://spline.design).

- **Walkthrough:** Guided 9-stop 3D tour explaining every layer of defence: chip reader, contactless NFC, encrypting PIN pad (EPP), privacy design, card-before-cash dispensing, and the hash-chained audit journal.
- **Use the ATM:** Persistent industrial banking terminal paired with the 3D Spline ATM — supporting card-first authentication, live camera-assisted face framing, 3-attempt PIN lockout, 4 languages, 10 currencies, 4 simulated card profiles, deposits, withdrawals with animated banknote dispensing and uncollected-cash retraction, QR-based cardless withdrawals, printable/PDF receipts, privacy mode, visual live captions, and accent-tolerant multilingual voice guidance & commands.
- **Attack lab:** Stage skimming, pinhole camera, PIN brute-force, transaction replay/forgery, card-read failure, inactivity timeout, cash retraction, and insider journal-tampering attacks, and watch every defence respond in real time.

> **Test Card PIN:** `4826` *(educational simulation only — no real banking rails, payment processors, or biometric identity recognition)*

---

## Visual Showcase (`docs/` Screenshots)

![The simulator in "Use the ATM" mode](docs/simulator.jpg)

### Core Modes & Industrial Hardware

| 3D Guided Walkthrough | Security Attack Lab | Industrial ATM Welcome |
| --- | --- | --- |
| ![Walkthrough](docs/walkthrough.jpg) | ![Attack lab](docs/attack-lab.jpg) | ![Welcome screen](docs/atm-welcome-v4.png) |

| Animated Cash Dispenser | Camera-Assisted Face Scan | Automatic QR Cardless Scan |
| --- | --- | --- |
| ![Cash dispensed](docs/atm-cash-dispensed-v4.png) | ![Auto face scan](docs/phase5-auto-face.png) | ![Auto QR scan](docs/phase5-auto-qr.png) |

### Smart Security, Face Visibility & Voice Confirmation

| Face Visibility Warning | 3-Attempt PIN Lockout | Accent-Tolerant Voice Confirmation | Accessible Voice Mode |
| --- | --- | --- | --- |
| ![Face visibility](docs/phase6-face-visibility.png) | ![PIN lockout](docs/phase6-pin-lockout.png) | ![Voice confirm](docs/phase6-voice-confirm.png) | ![Accessible voice](docs/phase5-accessible-voice.png) |

### Multilingual Voice Guidance & Live Captions (4 Languages)

| English (`en-US`) | Bahasa Indonesia (`id-ID`) | Français (`fr-FR`) | Español (`es-ES`) |
| --- | --- | --- | --- |
| ![English ATM](docs/phase6-lang-en.png) | ![Indonesian ATM](docs/phase6-lang-id.png) | ![French ATM](docs/phase6-lang-fr.png) | ![Spanish ATM](docs/phase6-lang-es.png) |

---

## Core Features

### 1. Persistent Physical ATM Terminal & Animated Hardware Bay
- **Unified Industrial Design:** Graphite and deep-navy physical chassis with live status badge (`Online` / `Offline` / `Tamper Alert`), dynamic local clock, 5-stage **Transaction Progress Stepper** (`Card → PIN → Select → Confirm → Done`), aligned FDK side keys, and stainless-steel tactile EPP keypad.
- **Responsive Hardware Modules:**
  - **Chip Card Reader:** Physical card-throat animation (`Idle`, `Inserted`, `Ejected`, `Retained`, `Reader locked`) plus **Simulated Card Read Failure** (`CARD_READ_ERROR`) with safe retry and cancellation.
  - **Contactless (NFC) Pad:** Interactive tap-to-start with wave indicator, double-tap guard, read-error simulation, and clear guidance when a card profile does not support contactless.
  - **Animated Multi-Currency Cash Dispenser (`src/components/CashDispenser.jsx`):** Recessed shutter bay that illuminates, counts notes, and slides stacked denomination-labelled SVG banknotes outward matching the exact bounded-knapsack dispense plan. Clicking the notes settles the bank hold atomically (blocking duplicate collection); letting the 25-second countdown expire retracts the cash, reverses the hold, and logs a unique retraction reference (`RET-YYYYMMDD-XXXXXX`). Includes a safe one-time **Extend Time (+15s)** button for limited-mobility users.
  - **Receipt Printer:** Emerging paper stub synchronized with printable/PDF digital receipts.
- **Clean Session Reset:** Removing a card or ending a session clears all previous customer balances, account selections, PIN buffers, and active media streams while keeping the persistent terminal intact on the welcome screen.

### 2. Card-First Authentication, 3-Attempt PIN Lockout & Live Face Framing
- **Mandatory 3-Attempt PIN Lockout:** Enforced centrally in both the simulated bank host (`src/core/bank.js`) and state machine (`src/core/machine.js`).
  - Empty or incomplete (`< 4` digits) submissions never count as failed attempts.
  - 1st wrong PIN announces **2 attempts remaining**; 2nd announces **1 attempt remaining**; 3rd locks the card session (`S.RETAINED` / `Card session locked`), rejecting subsequent PIN attempts (even with the right PIN), biometric auth, and voice commands.
  - Zero customer-facing unlock bypass inside the ATM chassis; presenters use **Operator / Presenter Demo Recovery** in Simulator Controls or the Attack Lab.
- **Camera-Assisted Live Face Framing & Visibility Verification (`src/core/face-analysis.js`, `src/components/BiometricVerification.jsx`):**
  - Opt-in camera permission with a natural mirrored (`scaleX(-1)`) live preview and dynamic oval alignment guide (amber while adjusting, green when aligned).
  - Performs **100% local in-memory frame analysis** (discards pixel data immediately — never stores, snapshots, or uploads images) checking lighting (`too_dark` / `too_bright`), flat/blank wall rejection (`too_flat`), multi-tone skin-inclusive face presence inside the oval, and bounding-box centering (`FaceDetector` when supported).
  - Progress advances only while a face is actively aligned inside the oval; unaligned/obscured scenes trigger neutral, respectful visibility guidance with retry and **Use PIN Instead** fallback. Never claims real facial identity recognition.

### 3. Intelligent Multilingual Voice Assistant & Accent-Tolerant Voice Commands
- **4-Language Contextual Guidance (`src/core/voice-scripts.js`, `src/core/voice.js`):** Natural spoken instructions in **English (`en-US`)**, **Bahasa Indonesia (`id-ID`)**, **Français (`fr-FR`)**, and **Español (`es-ES`)** across welcome, authentication, transactions, currency pronunciation, 10-second cash retraction warnings, errors, and completion — with `Repeat`, `Pause/Resume`, `Stop`, `Mute`, speed (`0.7×–1.4×`), volume (`10%–100%`), and a visible fallback notice when an OS voice pack is missing.
- **Accent & Pronunciation-Aware Voice Recognition (`src/core/voice-commands.js`):**
  - **Regional Accent / Dialect Selector:** Choose from 12 presets (`Auto`, `en-US`, `en-GB`, `en-NG`, `en-ZA`, `en-SG`, `en-AU`, `en-IN`, `id-ID`, `fr-FR`, `es-ES`, `es-MX`) in Accessibility Settings.
  - **Multi-Alternative (`maxAlternatives = 5`) + Live Interim Transcripts (`interimResults = true`):** Evaluates up to 5 browser hypotheses and shows real-time `Listening: "…"` feedback while speaking.
  - **Phonetic Normalization & Bounded Levenshtein Fuzzy Matching:** Recognizes cross-accent pronunciation shifts and common SpeechRecognition variants (e.g., `"with draw"`, `"widraw"`, `"tarik tune"`, `"ballance"`, `"diposit"`, `"stetment"`, `"mutasy"`, `"cansel"`, `"ulangin"`).
  - **Multilingual Spoken Number Words:** Understands spoken amounts in words across EN/ID/FR/ES (e.g., *"Withdraw one hundred dollars"*, *"Tarik tunai lima ratus ribu"*, *"Retirer deux cents euros"*, *"Retirar quinientos"*).
  - **Strict Security Gating:** Voice commands are **disabled** before card authentication, on all PIN screens, and during card lockout; bare PIN digits (`"4826"`, `"four eight two six"`) are always rejected; spoken withdrawal requests always route to **Confirm withdrawal** and never auto-deduct funds.

### 4. Universal Accessibility & Privacy Mode
- **Welcome-Screen Onboarding:** 1-click **Voice-Guided ATM** and **Accessibility Setup** directly on the idle screen.
- **Inclusive Controls for Every Ability:**
  - **Blind / Low Vision:** Context-aware spoken guidance, `>= 44px` touch targets, **High Contrast** AAA theme, **Larger Text**, screen-reader `aria-live` announcements, and skip-to-terminal link.
  - **Deaf / Hard of Hearing:** Persisted **Visual Live Captions** strip displaying every spoken prompt, PIN attempt count, face alert, and countdown warning alongside icons and progress bars.
  - **Speech Difficulties:** Voice commands remain strictly optional; every service is 100% operable via touch or keyboard.
  - **Limited Mobility:** Large spaced controls, **Reduced Motion**, **Keyboard Navigation Mode**, dialog focus restoration, and safe one-time **Extend Time (+15s)** cash collection window.
- **Privacy Mode:** Masks sensitive balances and statement amounts on screen (`••••••`) and suppresses spoken balance readouts, with a one-click balance reveal toggle on the Balance screen.

### 5. QR-Based Cardless Withdrawal, Printable Receipts & Local Persistence
- **QR-Based Cardless Withdrawal (`src/core/qr.js`, `src/core/cardless.js`, `src/components/MobileBankingModal.jsx`):** Generates an ISO/IEC 18004 SVG QR (`SATM1:<tokenId>`) with 90-second countdown; companion mobile scanner supports automatic `BarcodeDetector` camera scanning (with duplicate-scan lock & track cleanup) plus manual code entry. The 256-bit secret stays strictly host-side for single-use HMAC-SHA256 approval proofs.
- **Transaction Receipts (`src/core/receipts.js`, `src/components/ReceiptModal.jsx`):** Sanitized digital & printable/PDF (`@media print`) receipts for withdrawals, deposits, and cardless withdrawals, localized to the active language and accessible anytime from the **Electronic Journal**. Never prints PINs, full PANs, or tokens.
- **Local Transaction Persistence (`src/core/storage.js`):** Persists multi-currency balances, transaction histories, receipts, cassettes, journal entries, and accessibility preferences in `localStorage` via strict allowlist serialization (never persists PINs, hashes, salts, or keys), with confirmation-guarded **Reset demo data**.

---

## Internationalization (4 Languages)

Centralized translations across `src/core/i18n.js`, `src/core/i18n-ui.js`, and `src/core/i18n-phase2.js` through `src/core/i18n-phase6.js` cover every ATM screen (41 states), navigation bar, 3D walkthrough chapter, receipt, mobile banking companion, voice script, live caption, and security trace:

- **English (`en`)**
- **Bahasa Indonesia (`id`)**
- **Français (`fr`)**
- **Español (`es`)**

Switch languages anytime from the top bar, the ATM welcome pills (`EN · FR · ES · ID`), the ATM language screen, or Accessibility Setup (**ATM & Voice Language**, which synchronizes interface and voice simultaneously).

---

## Multi-Currency Support (10 Currencies)

Each currency maintains its own independent Checking and Savings sub-ledgers, daily withdrawal counter, and ATM banknote cassettes — switching currencies **never** silently converts balances in other currencies and never fabricates live FX rates. Every transaction record retains the exact currency in which it occurred, and currency is bound into each EMV ARQC cryptogram.

| Code | Currency | Symbol | Decimals | ATM Note Cassettes | Daily Withdrawal Limit |
| --- | --- | --- | --- | --- | --- |
| `USD` | US Dollar | `$` | 2 | `$100, $50, $20, $10` | `$1,000` |
| `IDR` | Indonesian Rupiah | `Rp` | 0 | `Rp 100.000, Rp 50.000` | `Rp 10.000.000` |
| `EUR` | Euro | `€` | 2 | `€100, €50, €20, €10` | `1.000 €` |
| `GBP` | British Pound | `£` | 2 | `£50, £20, £10` | `£1,000` |
| `ZAR` | South African Rand | `R` | 2 | `R200, R100, R50, R20, R10` | `R10,000` |
| `LRD` | Liberian Dollar | `L$` | 2 | `L$1,000, L$500, L$100, L$50` | `L$50,000` |
| `JPY` | Japanese Yen | `¥` | 0 | `¥10,000, ¥5,000, ¥1,000` | `¥150,000` |
| `AUD` | Australian Dollar | `A$` | 2 | `A$100, A$50, A$20, A$10` | `A$1,000` |
| `CAD` | Canadian Dollar | `CA$` | 2 | `CA$100, CA$50, CA$20, CA$10` | `CA$1,000` |
| `SGD` | Singapore Dollar | `S$` | 2 | `S$100, S$50, S$10` | `S$1,000` |

---

## Simulated Card Profiles

Switch between four educational card profiles while the ATM is idle (default test PIN `4826`):

| Profile | Methods | Educational Purpose |
| --- | --- | --- |
| **EMV Chip Debit** *(default)* | Chip insert + NFC tap | Standard dual-interface bank card with EMV ARQC cryptograms and card-before-cash enforcement. |
| **Contactless Tap** | NFC tap only | Tap-only mobile/contactless profile bypassing physical card slots and slot skimmers. |
| **Classic Bank Card** | Chip insert only | Traditional insert-only bank card demonstrating contactless-unsupported handling and chip auth. |
| **Crypto-Linked Card** *(Simulated)* | Chip insert + NFC tap | Issuer-bridged debit card illustrating fiat ATM settlement alongside a separated, read-only simulated crypto reference (no real wallets, keys, or blockchain). |

---

## What's Real vs. What's Simulated

| Layer | Implementation |
| --- | --- |
| **PIN entry** | Digits remain isolated inside `pinpad.js`, encoded as an **ISO 9564 Format 0 PIN block** and encrypted with **AES-256-GCM** under a non-extractable Web Crypto key. React state only counts masked digits. |
| **PIN verification** | Bank host decrypts the block and verifies a salted **PBKDF2-SHA256** hash (`100,000` iterations) in **constant time**. Retry counter lives host-side (3 misses lock the card). |
| **Transactions** | Chip generates an **ARQC-style HMAC-SHA256** over PAN, amount, currency, transaction type, monotonic counter (ATC), and terminal unpredictable number (UN). Replays and amount/currency tampering are rejected. |
| **Cardless QR** | Time-limited opaque token (`SATM1:<tokenId>`); 256-bit secret stays host-side for single-use HMAC-SHA256 mobile approval proofs. |
| **Money & holds** | Integer minor units throughout. Withdrawals hold funds until cash collection and reverse holds automatically if cash or card is not taken. |
| **Dispenser** | GCD-scaled **bounded-knapsack** planner chooses the minimum notes from active currency cassettes. |
| **Electronic journal** | Append-only **SHA-256 hash chain** linked to receipt references; editing any entry breaks chain verification. |

### Simulation Limitations
- **Educational only:** No real banking rails, live FX conversion, payment processing, private-key custody, or real facial identity recognition.
- **Browser API support:** `SpeechRecognition` and `BarcodeDetector` work primarily in Chromium-based browsers over HTTPS or `localhost`. Keyboard, touch, PIN, and manual QR code entry remain available everywhere.
- **OS TTS voices:** Spoken voice quality depends on installed OS voice packs (`en-US`, `id-ID`, `fr-FR`, `es-ES`).
- **3D Spline scene:** Streams from `my.spline.design`; if offline or blocked, the complete 2D ATM chassis and hardware bay remain 100% operational.

---

## Project Structure

```text
ATM-Interface-Simulator/
├── docs/                           # Verified screenshots & architecture notes
│   ├── simulator.jpg               # Hero 3D ATM + operator view
│   ├── walkthrough.jpg             # Guided 3D walkthrough
│   ├── attack-lab.jpg              # Interactive security attack lab
│   ├── atm-welcome-v4.png          # Industrial ATM welcome screen
│   ├── atm-cash-dispensed-v4.png   # Animated banknotes emerging from dispenser
│   ├── atm-biometric-v4.png        # Camera biometric verification frame
│   ├── phase5-accessible-voice.png # Accessible voice-guided terminal
│   ├── phase5-auto-face.png        # Automatic camera-assisted face scan
│   ├── phase5-auto-qr.png          # Automatic mobile QR cardless scanner
│   ├── phase6-lang-en.png          # English voice guidance & live captions
│   ├── phase6-lang-id.png          # Bahasa Indonesia voice guidance & live captions
│   ├── phase6-lang-fr.png          # Français voice guidance & live captions
│   ├── phase6-lang-es.png          # Español voice guidance & live captions
│   ├── phase6-face-visibility.png  # Live face visibility warning & PIN fallback
│   ├── phase6-pin-lockout.png      # 3-attempt PIN lockout (no customer bypass)
│   ├── phase6-voice-confirm.png    # Accent-tolerant voice amount confirmation
│   └── OVERHAUL.md                 # Cryptographic & architecture rationale
├── public/
│   └── _redirects                  # Netlify SPA fallback rule (/* -> /index.html 200)
├── src/
│   ├── app/                        # Controller hook (useAtm.js), chapters, sounds, useLatest
│   ├── components/                 # Operator, CashDispenser, BiometricVerification,
│   │                               # AccessibilityMenu, MobileBankingModal, ReceiptModal,
│   │                               # AttackLab, Inspector, Journal, TopBar, Stage, Tour, Icons
│   ├── core/                       # Pure logic & 11 Vitest suites:
│   │                               # machine, screens, bank, pinpad, security, currencies,
│   │                               # money, dispenser, cards, qr, cardless, receipts, journal,
│   │                               # storage, preferences, face-analysis, voice, voice-scripts,
│   │                               # voice-commands, i18n (+ i18n-ui, i18n-phase2..6)
│   ├── scene/                      # Spline postMessage bridge (bridge.js, rig.js, shots.js)
│   ├── App.jsx
│   ├── index.css
│   └── main.jsx
├── PHASE5_QA_WALKTHROUGH.md        # Phase 5 QA matrix & accessibility verification
├── PHASE6_QA_WALKTHROUGH.md        # Phase 6 20-section QA + Multilingual Voice Demo Guide
├── netlify.toml                    # Netlify build, headers & Permissions-Policy config
├── .env.example                    # Zero-secret environment variable reference
├── vite.config.js                  # Vite build configuration (supports NETLIFY=true)
├── package.json
└── LICENSE                         # MIT License
```

---

## How the 3D Scene Works on Spline's Free Plan

The app embeds the Spline scene's public URL in an iframe and communicates through a generic `postMessage` bridge (`secure-atm/v1`):

- **Into the scene:** `call` (`updateObject`), `tween`, `look`, and `ping`.
- **Out of the scene:** `ready`, `event` (`mouseDown` on named meshes like `Key 5 Cap` or `FDK L2`), `key`, `result`, and `done`.

Scene URL: https://my.spline.design/untitled-fi7QL4QNs4vZrFF10dTnEn52/

```mermaid
flowchart LR
  UI[React UI] -->|events| M[State machine<br/>pure step function]
  M -->|effects| C[Controller<br/>useAtm]
  C --> EPP[PIN pad<br/>AES-GCM]
  C --> Host[Bank host<br/>PBKDF2 · ARQC · holds · deposits]
  C --> QR[Cardless QR<br/>single-use HMAC]
  C --> Voice[Voice & Face CV<br/>local-only]
  C --> J[Hash-chained journal<br/>& receipts]
  C --> Rig[Scene rig]
  Rig -->|postMessage| S[Spline scene<br/>iframe bridge]
  S -->|clicks, keys| C
```

---

## Getting Started & Testing

Requires Node.js 18+.

```bash
npm install
npm run dev      # Start local dev server at http://localhost:5173
npm test         # Execute 111 unit & integration tests across 11 Vitest suites
npm run lint     # Verify 0 ESLint errors / warnings
npm run build    # Build production bundle into dist/
npm run preview  # Preview production build locally
```

- **QA Walkthroughs:** See [PHASE6_QA_WALKTHROUGH.md](PHASE6_QA_WALKTHROUGH.md) for the complete 20-section customer journey, **Multilingual Voice Guidance** lecturer demonstration guide (EN / ID / FR / ES), and browser verification results, and [PHASE5_QA_WALKTHROUGH.md](PHASE5_QA_WALKTHROUGH.md) for Phase 5 verification.

---

## Netlify Deployment

Configured for zero-secret static SPA hosting via [netlify.toml](netlify.toml), [public/_redirects](public/_redirects), and [vite.config.js](vite.config.js):

| Setting | Value |
| --- | --- |
| **Base directory** | `ATM-Interface-Simulator` *(or blank if deploying directly from the app root)* |
| **Build command** | `npm run build` |
| **Publish directory** | `dist` |
| **Node version** | `20` *(configured in `netlify.toml`)* |
| **Environment variables** | None required (see [.env.example](.env.example); Netlify sets `NETLIFY=true` automatically) |
| **HTTPS Permissions** | `Permissions-Policy: camera=(self), microphone=(self)` configured in `netlify.toml` |

---

## Controls

| Action | 3D Scene | Keyboard |
| --- | --- | --- |
| Insert / tap card | Click the card or contactless pad | `Enter` on the welcome screen |
| PIN and amounts | Click the keypad | Digits, `Backspace` to clear, `Enter` |
| Screen options | Click the lit side keys (FDKs) | `1`–`6`, or `F1`–`F3` (left) and `F5`–`F7` (right) |
| Cancel / back | Red CANCEL key | `Esc` |
| Take card, cash, receipt | Click hardware items as they emerge | Dedicated buttons in the terminal hardware bay |

---

## Version 1

The original CS3231 Computer Graphics build (Three.js, custom GLSL shaders, hand-written Bresenham, Bézier and clipping routines) is preserved at the `v1-cs3231` tag. [Technical_Report.md](Technical_Report.md) documents that version.

## License

MIT. See [LICENSE](LICENSE).
