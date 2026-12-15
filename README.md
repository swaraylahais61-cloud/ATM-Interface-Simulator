# Secure ATM Simulator

**Live demo: https://atm-interface-simulator.vercel.app**

An ATM simulator that explains how a real cash machine keeps your money safe, built around an interactive 3D machine made in [Spline](https://spline.design).

- **Walkthrough:** a guided 3D tour, one stop per layer of defence: chip reader, contactless, encrypting PIN pad, privacy design, card-before-cash dispensing and the audit journal.
- **Use the ATM:** a persistent physical banking terminal paired with the 3D Spline ATM, featuring a live welcome screen, hardware status bay (chip slot, contactless NFC pad, cash dispenser with live collection countdown, receipt printer), quick transactions, deposits, withdrawals, QR-based cardless withdrawals, printable/PDF receipts, privacy mode, optional simulated biometric verification, multi-currency accounts and simulated card profiles. Click the card, the keys and the side buttons in 3D, or use the keyboard.
- **Attack lab:** stage skimming, brute-force, replay and insider log-tampering attacks, and watch each defence respond.

Test card PIN: **4826**

![The simulator in "Use the ATM" mode](docs/simulator.jpg)

| Walkthrough | Attack lab |
| --- | --- |
| ![Walkthrough](docs/walkthrough.jpg) | ![Attack lab](docs/attack-lab.jpg) |

| Industrial ATM Welcome Screen | Cash Dispenser Presenting Banknotes | Face Verification Simulation |
| --- | --- | --- |
| ![Welcome screen](docs/atm-welcome-v4.png) | ![Cash dispensed](docs/atm-cash-dispensed-v4.png) | ![Face verification](docs/atm-biometric-v4.png) |

## Internationalization (Languages)

The simulator uses a centralized translation layer (`src/core/i18n.js`, `src/core/i18n-ui.js`, `src/core/i18n-phase2.js`, `src/core/i18n-phase3.js`, `src/core/i18n-phase4.js`, `src/core/i18n-phase5.js`, and `src/core/i18n-phase6.js`) covering ATM screens, navigation, walkthrough chapters, persistent terminal hardware bay, transaction confirmations, receipts, cardless mobile banking, privacy mode, accessibility controls, live visual captions, smart face visibility guidance, PIN lockout notices, error messages, attack lab controls, security inspector logs and journal messages.

Supported languages:

- **English (`en`)**
- **Français (`fr`)**
- **Español (`es`)**
- **Bahasa Indonesia (`id`)**

You can switch languages at any time from the top navigation bar or on the ATM’s language selection screen. The chosen language persists across sessions and modes via `localStorage`.

## Multi-Currency Support

The simulator supports 10 international currencies with authentic symbols, decimal precision, grouping/decimal separators, banknote cassettes and daily limits:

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

### Currency-selection behaviour

- **Independent simulated multi-currency accounts:** Each currency maintains its own simulated Checking and Savings ledger balances, daily withdrawal counter and ATM note cassettes. Switching currencies selects that currency's account — it **never** silently converts or alters numerical balances held in other currencies, and it does not present fabricated live exchange rates.
- **Currency-retained transaction records:** Every deposit, withdrawal and cardless withdrawal record stores the currency in which the transaction occurred and renders with that currency's formatting even after you switch to another currency.
- **In-flight protection:** Currency selection is locked while a transaction is being confirmed, QR-authorized, dispensed or deposited. Currency is also bound into the transaction's ARQC cryptogram so currency-substitution tampering is rejected by the simulated bank host.
- **Switch anywhere:** Change currencies from the top bar, the side operator panel, or inside the ATM under **More services → Currency**.

## Simulated Card Profiles

Switch between four educational card profiles while the ATM is idle (each card maintains its own PAN, PIN retry counter, ARQC counter and multi-currency balances; default test PIN `4826`):

| Profile | Methods | Educational Purpose |
| --- | --- | --- |
| **EMV Chip Debit** *(default)* | Chip insert + NFC tap | Standard dual-interface bank card with EMV ARQC cryptograms and card-before-cash enforcement. |
| **Contactless Tap** | NFC tap only | Demonstrates tap-only mobile/contactless sessions that bypass the physical slot and slot skimmers. |
| **Classic Bank Card** | Chip insert only | Illustrates insert-only bank cards and how EMV chip authentication improves on static magnetic stripes. |
| **Crypto-Linked Card** *(Simulated Profile)* | Chip insert + NFC tap | Demonstrates how issuer-bridged crypto-linked debit cards settle ATM cash over standard EMV fiat rails. Displays a clearly separated, read-only simulated crypto reference without mixing crypto assets into fiat balances or touching any blockchain. |

## Phase 2 User-Centered Innovations

### 1. Transaction Receipt System (Print & Save as PDF)

- Automatically generates a sanitized receipt record after every completed withdrawal, deposit or cardless withdrawal containing transaction reference, timestamp, terminal ID, transaction type, method, amount, currency, masked card/account reference, updated available balance and status.
- Supports opting out of a paper receipt at confirmation while keeping a digital record accessible from the **Electronic Journal** (`View receipt`).
- Dynamically localized into the active UI language with a dedicated `@media print` stylesheet for crisp physical printing and native **Save as PDF** via the browser print dialog.
- **Privacy invariant:** Never prints or stores PINs, full PANs, ARQC cryptograms or authorization secrets.

### 2. QR-Based Cardless Withdrawal

- Start from the idle screen via **Cardless QR** → choose an amount in the active currency → ATM generates a genuine ISO/IEC 18004 SVG QR code (`SATM1:<tokenId>`) and a short one-time code with a 90-second countdown.
- Open the **Simulated Mobile Banking** companion to scan via the browser's camera (`getUserMedia` + `BarcodeDetector` where supported) or enter the one-time code manually, review transaction details, choose receipt preference and approve or decline.
- **Cryptographic & replay protections:**
  - Challenge tokens are generated with `crypto.getRandomValues`.
  - The 256-bit authorization secret stays exclusively inside the simulated host closure and is **never** included in the QR payload; mobile approval signs an HMAC-SHA256 proof server-side.
  - Tokens strictly enforce expiration, single-use atomic consumption, and duplicate-withdrawal rejection.

### 3. Accessibility Mode & Optional Voice Guidance

Open **Accessibility** from the top bar without leaving the 3D ATM:

- **Accessible Mode:** Enlarges typography and interactive controls (`>= 44px` touch targets), displays a live step-by-step plain-language instruction banner above the ATM mirror, and hides secondary technical clutter while keeping the 3D ATM fully usable.
- **High Contrast & Larger Text:** Independent AAA high-contrast dark theme with bold borders and high-visibility focus rings (`:focus-visible`).
- **Optional Voice Guidance (Web Speech API):** Disabled by default so visitors are never forced into unexpected audio. Supports **English (`en-US`)** and **Bahasa Indonesia (`id-ID`)** (or follows the active app language), with configurable speech speed, volume, test phrase and repeat-prompt controls. Never reads PIN digits or PIN mask progress aloud.

### 4. Local Transaction Persistence & Demo Reset

- Simulated multi-currency balances, transaction histories, receipts, cassette inventories and the hash-chained electronic journal persist across reloads in versioned browser `localStorage` (`secure-atm:demo-state:v1`).
- Strict allowlist serialization guarantees that **no PINs, PBKDF2 hashes, salts, encryption keys or cardless secrets are ever written to storage**.
- A confirmation-guarded **Reset demo data** button inside the Accessibility menu restores initial balances, cassettes, receipts and journal entries cleanly.

## Phase 3 ATM Realism, Security & UX Enhancements

### 1. Persistent Physical ATM Terminal & Live Welcome Screen

- The physical ATM chassis (terminal header, live online/offline/tamper status badge, main LCD display with aligned FDK side keys, 4-module hardware bay, and metallic EPP keypad) stays anchored throughout the entire customer journey — inserting, removing, or retaining a card transitions only the banking session while clearing all previous customer data on exit.
- The **Idle Welcome Screen** displays live local date and time (updating every second in the active locale), contactless tap guidance, quick language pills (`EN · FR · ES · ID`), Cardless QR access, and a direct Accessibility shortcut.
- A 5-stage **Transaction Progress Stepper** (`Card → PIN → Select → Confirm → Done`) eliminates uncertainty during active sessions.

### 2. Interactive Contactless (NFC) Simulation

- The dedicated Contactless (NFC) pad beside the chip slot displays the contactless wave symbol and live LED status (`Ready`, `Reading…`, `Accepted`, `Unsupported card`, or `Interrupted — Retry tap`).
- Prevents accidental double-taps while reading or during an active session, explains clearly when an insert-only card profile (`Classic Bank Card`) does not support contactless, and includes a **Simulate read error** link to demonstrate safe retry and chip fallback.

### 3. Privacy Mode & Shoulder-Surfing Protection

- Toggle **Privacy Mode** directly from the terminal bezel or Accessibility menu to mask sensitive balances and transaction amounts (`••••••`) with a clear **Exit Privacy Mode** bar and optional one-click balance reveal on `Balance` without hiding amounts needed to confirm transactions.
- Displays a localized privacy-shield reminder before PIN entry while keeping PIN entry masked (`• • _ _`) at all times.

### 4. Uncollected Cash Protection & Retraction Reference

- When cash is presented at the dispenser, a live countdown timer and visual progress bar track the 25-second collection window (`Cash presented` vs `Cash collected`).
- Clicking **Collect cash** settles the hold atomically (ignoring duplicate clicks); letting the countdown expire — or clicking **Test timeout** / **Retract Now** in the Attack Lab — simulates cash retraction, reverses the bank hold so the customer is never charged, logs the event in the electronic journal, and displays a unique retraction reference (`RET-YYYYMMDD-XXXXXX`).

### 5. Enhanced Security Demos, Optional Biometric Demo & Quick Transactions

- **Attack Lab additions:** Interactive triggers for **Session inactivity timeout** and **Uncollected cash retraction** alongside card skimming, pinhole camera, PIN brute-force, transaction replay/forgery, and journal tampering, plus one-click **Recover / Unblock Card** on blocked/retained notices.
- **Optional Simulated Biometric Verification:** Available as an optional educational alternative on the PIN screen (`Sim. Biometric`) with Simulate Match, Simulate Mismatch (safe fallback to PIN), and Use PIN options. Clearly labeled as a local-only educational simulation — no real fingerprint or face data is captured, stored, or transmitted.
- **Quick Transactions:** One-click Fast Cash, Repeat Last Withdrawal (in the active currency), and Quick Deposit shortcuts right below the ATM menu while preserving mandatory confirmation screens.
- **Typography & Iconography Audit:** Unified stroke SVG icon kit (`src/components/Icons.jsx`), standardized type scale and button heights (`>= 44px` in Accessible Mode), and zero decorative emojis.

## Phase 4 Functional Repair, Industrial Design & Browser QA

- **Animated Physical Cash Dispenser (`src/components/CashDispenser.jsx`):** Recessed anodized-aluminium outlet with illumination states (`Idle`, `Dispensing`, `Presented`, `Retracted`) and realistic stacked multi-currency SVG banknotes matching the exact bounded-knapsack dispense plan. Banknotes slide outward on presentation, can be clicked directly (or via **Collect**) to settle the hold once, and visibly retract inward on timeout with hold reversal and `RET-YYYYMMDD-XXXXXX` reference.
- **Industrial Banking Terminal Identity (`src/index.css`):** Brushed-graphite and deep-navy hardware surfaces, machined hairline seams, precision banking cyan-blue illumination, physical card-throat visual, tactile key-5 indicator, and emerging receipt paper stub synchronized with the 3D Spline ATM.

## Phase 5 Inclusive Experience, Intelligent Voice Guidance & Netlify Readiness

- **Welcome-Screen Accessibility Onboarding:** Accessible controls are surfaced directly on the ATM welcome screen (**Voice-Guided ATM** 1-click toggle + **Accessibility Setup**), supporting persistent **Voice-Guided Mode**, **Screen-Reader Friendly / Accessible Mode**, **High Contrast**, **Larger Text**, **Reduced Motion**, **Keyboard Navigation Mode**, skip-to-terminal link, dialog focus restoration, and a live screen-reader announcer targeting WCAG 2.2 AA practices.
- **Context-Aware 4-Language Voice Guidance (`src/core/voice-scripts.js`, `src/core/voice.js`):** Natural, step-by-step spoken instructions in **English**, **Bahasa Indonesia**, **Français**, and **Español** across welcome, authentication, transactions, spoken currency amounts, 10-second uncollected cash retraction warnings, errors, and completion — with `Repeat`, `Pause/Resume`, `Stop`, speed, volume, OS voice fallback notice, and strict privacy filtering (never speaks PINs, QR tokens, or masked balances).
- **Optional Voice Commands (`src/core/voice-commands.js`):** Opt-in browser `SpeechRecognition` button inside the Voice Guidance Bar (`Withdraw cash`, `Check balance`, `Repeat`, `Go back`, `Cancel`, language switch) with a clear active-microphone indicator and automatic lockout on all PIN screens.
- **Automatic Camera-Assisted Face & QR Scanning:**
  - Selecting **Face Verification** requests camera permission, automatically previews and scans inside the oval guide, and proceeds cleanly according to the educational demo outcome (match or failure) with retry, PIN fallback, and guaranteed `MediaStreamTrack.stop()` cleanup. Never stores or transmits images and never claims real biometric identity recognition.
  - Selecting **Scan QR** on the Mobile Banking companion automatically detects valid QR codes via `BarcodeDetector` (with atomic duplicate-scan prevention, camera track teardown, invalid/expired feedback, and manual code fallback).
- See [PHASE5_QA_WALKTHROUGH.md](PHASE5_QA_WALKTHROUGH.md) for the Phase 5 test matrix.

## Phase 6 Smart ATM, Secure Authentication & Universal Accessibility

- **Card-First Authentication & Card-Read Recovery:** Services remain strictly gated behind card detection and authentication. Includes a demonstrable **Simulated Card Read Failure** (`CARD_READ_ERROR`) with safe retry and cancellation alongside contactless NFC error recovery.
- **Mandatory 3-Attempt PIN Lockout & Bypass Prevention:** Enforced centrally in both the bank host (`src/core/bank.js`) and state machine (`src/core/machine.js`). Empty or incomplete PIN submissions do not count as failed attempts; wrong attempts clearly announce `2 attempts remaining`, `1 attempt remaining`, and lock the card session on the 3rd miss (`Card session locked`). Locked sessions reject further PIN submissions, biometric authentication, and voice commands, with no customer-facing bypass button inside the ATM chassis (presenters use **Operator / Presenter Demo Recovery** in Simulator Controls or Attack Lab).
- **Smart Face Visibility Check (`src/components/BiometricVerification.jsx`):** Clearly separates camera framing/lighting visibility checking from simulated verification. When visibility is poor, the ATM gives neutral, respectful guidance to adjust position or lighting, announces the prompt if voice mode is active, stops camera tracks cleanly, and offers retry or PIN fallback without ever claiming real facial recognition or storing camera images.
- **Intelligent Multilingual Voice Assistant & Safe Voice Commands (`src/core/voice-scripts.js`, `src/core/voice-commands.js`):** Synchronized **ATM & Voice Language** selector across English, Bahasa Indonesia, Français, and Español (with visible non-silent OS voice fallback warning). Voice commands are strictly gated to **authenticated sessions only** (blocked pre-auth, on PIN screens, and on lockout) and natural spoken withdrawal requests (e.g., *"Withdraw 100 dollars"*) always route to the Confirmation screen rather than auto-deducting funds.
- **Universal Accessibility:** Supports blind/low-vision users (voice-guided mode, high contrast, larger text, screen-reader announcements), deaf/hard-of-hearing users (**Visual Live Captions** strip displaying every spoken prompt and alert), customers with speech difficulties (voice commands strictly optional), and limited-mobility users (`>= 44px` controls, full keyboard navigation, Reduced Motion, and safe one-time **Extend Time (+15s)** during cash collection).
- See [PHASE6_QA_WALKTHROUGH.md](PHASE6_QA_WALKTHROUGH.md) for the complete 20-section QA walkthrough, **Multilingual Voice Guidance** lecturer demo guide (EN/ID/FR/ES), and verified screenshots.

| Multilingual Voice (Bahasa Indonesia) | Smart Face Visibility Warning | 3-Attempt PIN Lockout | Voice Amount Confirmation |
| --- | --- | --- | --- |
| ![Indonesian Voice](docs/phase6-lang-id.png) | ![Face Visibility](docs/phase6-face-visibility.png) | ![PIN Lockout](docs/phase6-pin-lockout.png) | ![Voice Confirm](docs/phase6-voice-confirm.png) |

## Netlify Deployment

The repository is configured for zero-secret static SPA hosting on Netlify via [netlify.toml](netlify.toml), [public/_redirects](public/_redirects), and [vite.config.js](vite.config.js):

| Setting | Value |
| --- | --- |
| **Base directory** | *(repository root containing `package.json`, e.g. `ATM-Interface-Simulator` if deployed from a parent monorepo)* |
| **Build command** | `npm run build` |
| **Publish directory** | `dist` |
| **Node version** | `20` (configured in `netlify.toml`) |
| **Environment variables** | None required (see [.env.example](.env.example); Netlify sets `NETLIFY=true` automatically so Vite outputs root-relative `/assets/` paths for SPA refreshes) |
| **HTTPS Permissions** | `Permissions-Policy: camera=(self), microphone=(self)` configured in `netlify.toml` for camera/microphone demos over HTTPS |

To verify locally before deploying:

```bash
npm run build
npm run preview
```

## What's real and what's simulated

The security mechanics use real cryptography from the browser's Web Crypto API. The bank, card profiles, multi-currency ledgers, mobile banking companion and hardware are simulated.

| Layer | How it works here |
| --- | --- |
| PIN entry | Digits stay inside the PIN pad module. It builds an **ISO 9564 format 0 PIN block** (PIN XOR card number) and encrypts it with **AES-256-GCM** under a non-extractable key. The state machine and UI only ever know how many digits were typed. |
| PIN check | The bank side decrypts the block and compares a **PBKDF2-SHA256** hash (100,000 iterations, per-card salt) in **constant time**. The retry counter lives on the bank side, so re-inserting the card doesn't reset it. Three misses retain the card and block it. |
| Transactions | The chip produces an **ARQC-style cryptogram**: HMAC-SHA256 over card number, amount, currency, transaction type, transaction counter (ATC) and the terminal's random number. The bank rejects replays (counter not increasing) and altered amounts or currencies (cryptogram mismatch). |
| Cardless QR | Opaque time-limited challenge token in QR (`SATM1:<tokenId>`); 256-bit secret stays host-side to sign an HMAC-SHA256 mobile approval proof, verified and atomically consumed once. |
| Money | Integer minor units throughout (`cents` for 2-decimal currencies, whole units for 0-decimal currencies such as `IDR` and `JPY`). Withdrawals place a **hold**; the account is only debited when the cash is taken, and the hold is reversed if the cash or card is left behind. Deposits validate and credit directly in the active currency. |
| Dispenser | Exact GCD-scaled **bounded-knapsack** planning picks the fewest notes the active currency's cassettes can supply, and refuses amounts the inventory can't make. |
| Journal | Append-only event log with a **SHA-256 hash chain** linked to saved receipt references. Editing any entry breaks verification from that entry on. |
| Session | **Card before cash**; a 30-second inactivity prompt; cards and cash not taken in time are retained or retracted. Late timers can't fire into a later screen. |

### Simulation limitations

- **Educational only:** No real banking rails, payment processors, card issuance, live FX conversion, private-key collection, cryptocurrency custody or blockchain transactions are performed.
- **Simplified cryptography & key management:** Real ATMs use DUKPT/TR-31 key management, ISO 8583 or host-specific messaging, and certified tamper-responsive hardware. See [docs/OVERHAUL.md](docs/OVERHAUL.md) for the reasoning behind each choice.
- **Browser API availability:** Camera QR scanning requires `getUserMedia` + `BarcodeDetector` (available in Chromium-based browsers on secure origins; manual token entry is always available as a fallback). Voice guidance relies on OS/browser voices installed for `speechSynthesis`.
- **3D scene dependency:** The 3D ATM scene streams from Spline over the network; when offline or blocked, the full 2D mirror and keypad in the side panel remain operational.

## How the 3D scene works on Spline's free plan

Spline's free plan has no code export and no variables, so the app embeds the scene's **public URL** in an iframe. The scene's HTML layer contains a small, generic `postMessage` bridge (namespace `secure-atm/v1`):

- **Into the scene:** `call` (any `spline.*` method, e.g. `updateObject` to move parts or change text), `tween`, `look` (camera position + target) and `ping`.
- **Out of the scene:** `ready`, `event` (`mouseDown` on named objects such as `Key 5 Cap` or `FDK L2`), `key`, `result` and `done`.

All ATM logic lives in this repo. The scene only exposes named parts, so behaviour changes never need Spline edits. Scene: https://my.spline.design/untitled-fi7QL4QNs4vZrFF10dTnEn52/

```mermaid
flowchart LR
  UI[React UI] -->|events| M[State machine<br/>pure step function]
  M -->|effects| C[Controller<br/>useAtm]
  C --> EPP[PIN pad<br/>AES-GCM]
  C --> Host[Bank host<br/>PBKDF2 · ARQC · holds · deposits]
  C --> QR[Cardless QR<br/>single-use HMAC]
  C --> J[Hash-chained journal<br/>& receipts]
  C --> Rig[Scene rig]
  Rig -->|postMessage| S[Spline scene<br/>iframe bridge]
  S -->|clicks, keys| C
```

## Getting started

Requires Node.js 18+.

### Install dependencies

```bash
npm install
```

### Run locally

```bash
npm run dev
```

Then open http://localhost:5173. The 3D scene loads from Spline, so you need a network connection. If it can't load, the side panel still runs the whole simulator.

### Execute automated tests

```bash
npm test
```

111 unit tests cover the state machine, PIN blocks, PIN policy, the bank host (replay, forgery, currency-substitution, holds, deposits, cardless holds, limits, strict 3-attempt lockout & bypass prevention), card-read error & retry, live local face framing analysis (lighting, blank-wall rejection, multi-tone skin inclusivity, bounding-box centering), multi-currency formatting & dispenser planning, Bahasa Indonesia & 4-language i18n completeness across all 41 screens, simulated card profiles, receipt generation & privacy, QR encoding & single-use cardless expiry/replay defense, local persistence secret exclusion, accessibility/privacy/reduced-motion/keyboard/visual-captions/voice/accent preferences, 4-language contextual voice guidance scripts & fallback detection, authenticated-only accent-tolerant fuzzy voice commands & spoken number-word confirmation, limited-mobility cash timer extension, uncollected cash retraction & duplicate prevention, smart biometric simulation & PIN bypass prevention, session cleanup, and the hash-chained journal.

### Lint and production build

```bash
npm run lint
npm run build
```

## Controls

| Action | 3D scene | Keyboard |
| --- | --- | --- |
| Insert / tap card | Click the card / the contactless pad | `Enter` on the welcome screen |
| PIN and amounts | Click the keypad | Digits, `Backspace` to clear, `Enter` |
| Screen options | Click the side keys next to the screen | `1`-`6`, or `F1`-`F3` (left) and `F5`-`F7` (right) |
| Cancel / back | Red CANCEL key | `Esc` |
| Take card, cash, receipt | Click them when they come out | Buttons in the side panel |

## Project structure

```
src/
  core/        pure logic: state machine, screens, i18n (EN/FR/ES/ID), currencies, cards, money, receipts, qr, cardless, storage, preferences, voice, security, PIN pad, bank host, dispenser, journal
  scene/       Spline bridge client, hardware rig, camera shots
  app/         controller hook, localized walkthrough chapters, sounds
  components/  top bar, stage, walkthrough, persistent ATM operator & hardware bay, SVG icon kit, inspector, journal, attack lab, receipt modal, mobile banking modal, accessibility menu
```

## Version 1

The original CS3231 Computer Graphics build (Three.js, custom GLSL shaders, hand-written Bresenham, Bézier and clipping routines) is preserved at the `v1-cs3231` tag. [Technical_Report.md](Technical_Report.md) documents that version.

## License

MIT. See [LICENSE](LICENSE).
