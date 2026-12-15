// Context-aware, natural spoken ATM guidance in English, Bahasa Indonesia, Français, and Español.
// Designed for blind, low-vision, and voice-guided users throughout the full transaction journey.
//
// PRIVACY INVARIANT:
// - Never reads PIN digits, PIN mask dots, full PANs, QR tokens, or secrets.
// - Never speaks account balances when privacyMode is enabled.

import { getCurrency } from './currencies.js';
import { S } from './machine.js';

const SPOKEN_CURRENCY_NAMES = {
  en: {
    USD: 'US Dollars',
    IDR: 'Indonesian Rupiah',
    EUR: 'Euros',
    GBP: 'British Pounds',
    ZAR: 'South African Rand',
    LRD: 'Liberian Dollars',
    JPY: 'Japanese Yen',
    AUD: 'Australian Dollars',
    CAD: 'Canadian Dollars',
    SGD: 'Singapore Dollars',
  },
  id: {
    USD: 'Dolar Amerika',
    IDR: 'Rupiah',
    EUR: 'Euro',
    GBP: 'Poundsterling',
    ZAR: 'Rand Afrika Selatan',
    LRD: 'Dolar Liberia',
    JPY: 'Yen Jepang',
    AUD: 'Dolar Australia',
    CAD: 'Dolar Kanada',
    SGD: 'Dolar Singapura',
  },
  fr: {
    USD: 'dollars américains',
    IDR: 'roupies indonésiennes',
    EUR: 'euros',
    GBP: 'livres sterling',
    ZAR: 'rands sud-africains',
    LRD: 'dollars libériens',
    JPY: 'yens japonais',
    AUD: 'dollars australiens',
    CAD: 'dollars canadiens',
    SGD: 'dollars singapouriens',
  },
  es: {
    USD: 'dólares estadounidenses',
    IDR: 'rupias indonesias',
    EUR: 'euros',
    GBP: 'libras esterlinas',
    ZAR: 'rands sudafricanos',
    LRD: 'dólares liberianos',
    JPY: 'yenes japoneses',
    AUD: 'dólares australianos',
    CAD: 'dólares canadienses',
    SGD: 'dólares de Singapur',
  },
};

const LOCALE_NUM = { en: 'en-US', id: 'id-ID', fr: 'fr-FR', es: 'es-ES' };

export function formatSpokenMoney(minorAmount, currencyCode = 'USD', lang = 'en') {
  const cur = getCurrency(currencyCode);
  const major = minorAmount / cur.minorUnit;
  const numText = new Intl.NumberFormat(LOCALE_NUM[lang] || 'en-US', {
    minimumFractionDigits: cur.decimals > 0 && major % 1 !== 0 ? cur.decimals : 0,
    maximumFractionDigits: cur.decimals,
  }).format(Math.abs(major));
  const names = SPOKEN_CURRENCY_NAMES[lang] || SPOKEN_CURRENCY_NAMES.en;
  const currencyName = names[cur.code] || cur.name;
  return `${numText} ${currencyName}`;
}

export function spokenCurrencyName(currencyCode = 'USD', lang = 'en') {
  const cur = getCurrency(currencyCode);
  return (SPOKEN_CURRENCY_NAMES[lang] || SPOKEN_CURRENCY_NAMES.en)[cur.code] || cur.name;
}

const SCRIPTS = {
  en: {
    [S.IDLE]: (ctx) =>
      `Welcome to Secure Bank ATM service. Active currency is ${ctx.curName}. Please insert or tap your bank card to begin, or select cardless QR withdrawal. You can also enable accessibility assistance at any time.`,
    [S.OUT_OF_SERVICE]: () =>
      'Security alert. This ATM is temporarily out of service because card reader tampering was detected.',
    [S.READING]: () => 'Reading your bank card. Please wait a moment while we identify your card session.',
    [S.CARD_READ_ERROR]: () =>
      'Your card could not be read. Please check the chip placement and choose retry reading, or cancel to try another method.',
    [S.CARD_BLOCKED]: () =>
      'For your security, this card session is currently locked. Please contact your bank or visit a branch to reset your PIN.',
    [S.LANGUAGE]: () =>
      'Your card has been recognised. Choose your preferred language. Press 1 for English, 2 for French, 3 for Spanish, or 4 for Bahasa Indonesia.',
    [S.PIN]: (ctx) =>
      ctx.error
        ? 'Please enter your four-digit PIN carefully using the keypad. Your PIN will remain completely private.'
        : 'Your card has been recognised. We will now verify your access. Please enter your four-digit PIN using the keypad and press Enter, or choose camera-assisted face verification.',
    [S.VERIFYING]: () => 'Verifying your PIN securely. Please wait.',
    [S.BIOMETRIC_SIM]: () =>
      'Camera-assisted face verification demonstration. Please position your face in front of the camera and keep your face within the frame. You can choose PIN verification instead at any time.',
    [S.PIN_ERROR]: (ctx) =>
      ctx.remaining === 1
        ? 'Your PIN is incorrect. Please try again carefully. You have one attempt remaining. Press Enter to retry or Cancel to exit.'
        : `Incorrect PIN. Please check your PIN and try again. You have ${ctx.remaining} attempts remaining. Press Enter to retry or Cancel to exit.`,
    [S.RETAINED]: () =>
      'Your PIN verification has failed. For your security, this card session has been locked. Please contact your bank or visit a branch to reset your PIN.',
    [S.ACCOUNT]: () => 'Authentication successful. Welcome. Please select Checking or Savings to view your services.',
    [S.MENU]: (ctx) =>
      `Welcome to your ${ctx.accountName} account in ${ctx.curName}. What service would you like to use today? You can withdraw cash, deposit money, check your balance, review your recent transactions, open more services, or finish your session.`,
    [S.MORE_MENU]: () =>
      'More services. You can choose fast cash, change currency, change your PIN, switch account, or return to the main menu.',
    [S.CURRENCY]: (ctx) => `Select your transaction currency. Current currency is ${ctx.curName}.`,
    [S.BALANCE]: (ctx) =>
      ctx.privacyMode
        ? 'Account balance screen. Privacy mode is active, so your balance is hidden on screen and not read aloud.'
        : ctx.balanceText
          ? `Your available ${ctx.accountName} balance is ${ctx.balanceText}. Choose main menu for another service or exit to finish.`
          : 'Loading your account balance. Please wait.',
    [S.STATEMENT]: (ctx) =>
      ctx.privacyMode
        ? 'Mini statement screen. Privacy mode is active, so transaction amounts are masked.'
        : 'Displaying your recent transactions. Choose main menu to continue or exit to finish.',
    [S.AMOUNT]: (ctx) =>
      `You selected cash withdrawal in ${ctx.curName}. Please choose or enter your preferred amount, or select other amount.`,
    [S.OTHER]: (ctx) =>
      ctx.error
        ? `Invalid amount. Please enter a multiple of ${ctx.stepText}, up to ${ctx.maxText}, then press Enter.`
        : `Enter the withdrawal amount in ${ctx.curName} using the number keys, then press Enter.`,
    [S.CONFIRM]: (ctx) =>
      `You requested a withdrawal of ${ctx.amountText} from ${ctx.accountName}. Please confirm this amount with receipt, without receipt, or go back.`,
    [S.DEPOSIT]: (ctx) =>
      `You selected cash deposit in ${ctx.curName}. Please choose or enter the amount you would like to deposit.`,
    [S.DEPOSIT_OTHER]: (ctx) =>
      ctx.error
        ? `Invalid deposit amount. Please enter a multiple of ${ctx.stepText}, up to ${ctx.maxDepositText}, then press Enter.`
        : `Enter the deposit amount in ${ctx.curName}, then press Enter.`,
    [S.DEPOSIT_CONFIRM]: (ctx) =>
      `Please confirm your cash deposit of ${ctx.amountText} to ${ctx.accountName}. Choose confirm with receipt, confirm without receipt, or go back.`,
    [S.DEPOSITING]: (ctx) => `Validating and crediting your deposit of ${ctx.amountText}. Please wait.`,
    [S.DEPOSIT_COMPLETE]: (ctx) =>
      `Your deposit of ${ctx.amountText} is complete. Would you like another service from the main menu, or would you like to finish?`,
    [S.CARDLESS_AMOUNT]: (ctx) =>
      `Cardless QR withdrawal. Select the amount you would like to withdraw in ${ctx.curName}, or choose other amount.`,
    [S.CARDLESS_OTHER]: (ctx) =>
      `Enter your cardless withdrawal amount in ${ctx.curName}, then press Enter.`,
    [S.CARDLESS_QR]: (ctx) =>
      `Your QR code for ${ctx.amountText} is ready. Open the companion mobile scanner and point your camera at the code, or enter the one-time code manually.`,
    [S.AUTHORIZING]: () => 'Contacting your bank to authorize this transaction. Please wait.',
    [S.DECLINED]: (ctx) => `Transaction declined. ${ctx.reasonText}. Choose main menu to try again or exit to finish.`,
    [S.RETURN_CARD]: () => 'Transaction approved. Please take your card from the card reader first. Your cash will follow immediately.',
    [S.DISPENSING]: (ctx) => `Your transaction for ${ctx.amountText} is being processed. Preparing banknotes in the dispenser.`,
    [S.TAKE_CASH]: (ctx) =>
      `Your cash of ${ctx.amountText} is ready. Please collect your cash from the illuminated dispenser. I will notify you before uncollected cash is retracted.`,
    [S.CASH_RETRACTED]: () =>
      'Cash was not collected in time and has been safely retracted. Your bank hold has been reversed and you were not charged.',
    [S.PRINTING]: () => 'Printing your transaction receipt. Please wait.',
    [S.NEW_PIN]: (ctx) =>
      ctx.error
        ? 'That PIN is too easy to guess or did not match. Please enter a different four-digit PIN.'
        : 'Enter your new four-digit PIN using the keypad, then press Enter.',
    [S.CONFIRM_PIN]: () => 'Please re-enter your new four-digit PIN to confirm, then press Enter.',
    [S.PIN_CHANGED]: () => 'Your PIN has been changed successfully.',
    [S.TIMEOUT_WARNING]: () => 'Do you need more time? Choose yes to continue, or no to end your session safely.',
    [S.EJECT]: () => 'Returning your card. Please wait.',
    [S.TAKE_CARD]: () => 'Please take your card from the card reader to finish your session.',
    [S.CARD_FORGOTTEN]: () => 'Your card was not taken in time and has been retained for your security.',
    [S.GOODBYE]: (ctx) =>
      ctx.receiptPending
        ? 'Your transaction is complete. Please remember to take your receipt. Thank you for banking with Secure Bank.'
        : 'Your transaction is complete. Thank you for banking with Secure Bank.',
    events: {
      cashWarning: (sec) => `Reminder: ${sec} seconds remaining to collect your cash before it is safely retracted.`,
      timeExtended: 'Your cash collection timer has been extended by 15 seconds.',
      bioScanning: 'Camera active. Checking framing and running simulated scan. Please hold steady inside the frame.',
      bioPoorVisibility:
        'I cannot see your face clearly. Please position yourself in front of the camera and make sure the area is well lit. You can also choose PIN verification.',
      bioVisibilityOk: 'Face visibility check passed. Continuing simulated verification.',
      bioDenied: 'Camera permission was denied. You can run the demo scan without a camera or use your PIN instead.',
      bioUnavailable: 'No camera was detected. You can run the demo scan without a camera or use your PIN instead.',
      bioSuccess: 'Simulated face verification succeeded. Continuing to account selection.',
      bioFailed: 'Simulated face verification did not match. You can retry or enter your PIN instead.',
      qrScanned: 'QR code detected. Please review the withdrawal amount and confirm.',
      qrExpired: 'Your cardless QR code has expired. Please start a new request if needed.',
      qrInvalid: 'That QR code is invalid or already used. Please try again.',
      voiceCmdUnrecognized: 'Command not recognized. Try saying withdraw cash, check balance, recent transactions, repeat, or finish.',
      voiceCmdPinBlocked: 'Voice commands are disabled during PIN entry to protect your privacy.',
      voiceCmdAuthRequired: 'Please insert your card and complete authentication before using voice commands.',
      voiceCmdLockedOut: 'Voice commands are disabled because this card session is locked.',
      voiceCmdNotValidHere: 'That command is not available on this screen. You can say repeat, go back, or cancel.',
      voiceCmdConfirmWithdraw: (amt) =>
        `You requested a withdrawal of ${amt}. Please confirm this amount on the screen or press Enter to continue.`,
      voiceCmdInvalidAmount: (step, max) =>
        `That amount is not valid. Please request a multiple of ${step}, up to ${max}.`,
    },
  },

  id: {
    [S.IDLE]: (ctx) =>
      `Selamat datang di layanan ATM Secure Bank. Mata uang aktif adalah ${ctx.curName}. Silakan masukkan atau tempelkan kartu bank Anda untuk memulai, atau pilih tarik tunai QR tanpa kartu. Anda juga dapat mengaktifkan bantuan aksesibilitas kapan saja.`,
    [S.OUT_OF_SERVICE]: () =>
      'Peringatan keamanan. Mesin ATM sedang tidak beroperasi karena terdeteksi perangkat mencurigakan pada slot kartu.',
    [S.READING]: () => 'Sedang membaca kartu bank Anda. Mohon tunggu sebentar.',
    [S.CARD_READ_ERROR]: () =>
      'Kartu Anda tidak dapat dibaca. Mohon periksa posisi chip lalu pilih coba baca lagi, atau batalkan untuk mencoba metode lain.',
    [S.CARD_BLOCKED]: () =>
      'Demi keamanan Anda, sesi kartu ini sedang dikunci. Silakan hubungi pihak bank atau kunjungi cabang untuk reset PIN Anda.',
    [S.LANGUAGE]: () =>
      'Kartu Anda telah dikenali. Pilih bahasa yang Anda inginkan. Tekan 1 untuk Inggris, 2 untuk Prancis, 3 untuk Spanyol, atau 4 untuk Bahasa Indonesia.',
    [S.PIN]: (ctx) =>
      ctx.error
        ? 'Silakan masukkan empat digit PIN Anda kembali dengan teliti. PIN Anda tetap terjaga kerahasiaannya.'
        : 'Kartu Anda telah dikenali. Sekarang kami akan memverifikasi akses Anda. Silakan masukkan empat digit PIN menggunakan keypad lalu tekan Enter, atau pilih verifikasi wajah berbantuan kamera.',
    [S.VERIFYING]: () => 'Sedang memverifikasi PIN Anda secara aman. Mohon tunggu.',
    [S.BIOMETRIC_SIM]: () =>
      'Demonstrasi verifikasi wajah berbantuan kamera. Posisikan wajah Anda di depan kamera di dalam bingkai panduan. Anda dapat memilih verifikasi PIN kapan saja.',
    [S.PIN_ERROR]: (ctx) =>
      ctx.remaining === 1
        ? 'PIN Anda tidak sesuai. Silakan coba lagi dengan teliti. Anda memiliki satu kesempatan tersisa. Tekan Enter untuk mencoba lagi atau Batal untuk keluar.'
        : `PIN tidak sesuai. Periksa kembali PIN Anda dan coba lagi. Anda memiliki ${ctx.remaining} kesempatan tersisa. Tekan Enter untuk mencoba lagi atau Batal untuk keluar.`,
    [S.RETAINED]: () =>
      'Verifikasi PIN gagal. Demi keamanan Anda, sesi kartu ini telah dikunci. Silakan hubungi bank atau kunjungi cabang untuk mereset PIN Anda.',
    [S.ACCOUNT]: () => 'Autentikasi berhasil. Selamat datang. Silakan pilih rekening Giro atau Tabungan.',
    [S.MENU]: (ctx) =>
      `Selamat datang di rekening ${ctx.accountName} dalam ${ctx.curName}. Layanan apa yang ingin Anda gunakan hari ini? Anda dapat menarik tunai, menyetor uang, mengecek saldo, melihat mutasi transaksi, menu lainnya, atau mengakhiri sesi.`,
    [S.MORE_MENU]: () =>
      'Layanan lainnya. Anda dapat memilih tarik cepat, ubah mata uang, ubah PIN, ganti rekening, atau kembali ke menu utama.',
    [S.CURRENCY]: (ctx) => `Pilih mata uang transaksi Anda. Mata uang saat ini adalah ${ctx.curName}.`,
    [S.BALANCE]: (ctx) =>
      ctx.privacyMode
        ? 'Halaman informasi saldo. Mode privasi aktif, sehingga saldo disembunyikan dan tidak dibacakan.'
        : ctx.balanceText
          ? `Saldo tersedia pada rekening ${ctx.accountName} Anda adalah ${ctx.balanceText}. Pilih menu utama untuk layanan lain atau keluar untuk selesai.`
          : 'Sedang memuat informasi saldo Anda. Mohon tunggu.',
    [S.STATEMENT]: (ctx) =>
      ctx.privacyMode
        ? 'Halaman mutasi rekening. Mode privasi aktif sehingga nominal transaksi disamarkan.'
        : 'Menampilkan riwayat transaksi terakhir Anda. Pilih menu utama atau keluar untuk selesai.',
    [S.AMOUNT]: (ctx) =>
      `Anda memilih tarik tunai dalam ${ctx.curName}. Silakan pilih atau masukkan nominal yang diinginkan, atau pilih nominal lain.`,
    [S.OTHER]: (ctx) =>
      ctx.error
        ? `Nominal tidak valid. Masukkan kelipatan ${ctx.stepText}, maksimal ${ctx.maxText}, lalu tekan Enter.`
        : `Masukkan nominal tarik tunai dalam ${ctx.curName} menggunakan tombol angka, lalu tekan Enter.`,
    [S.CONFIRM]: (ctx) =>
      `Anda meminta penarikan sebesar ${ctx.amountText} dari rekening ${ctx.accountName}. Silakan konfirmasi nominal ini dengan struk, tanpa struk, atau kembali.`,
    [S.DEPOSIT]: (ctx) =>
      `Anda memilih setor tunai dalam ${ctx.curName}. Silakan pilih atau masukkan nominal setoran Anda.`,
    [S.DEPOSIT_OTHER]: (ctx) =>
      ctx.error
        ? `Nominal setoran tidak valid. Masukkan kelipatan ${ctx.stepText}, maksimal ${ctx.maxDepositText}, lalu tekan Enter.`
        : `Masukkan nominal setor tunai dalam ${ctx.curName}, lalu tekan Enter.`,
    [S.DEPOSIT_CONFIRM]: (ctx) =>
      `Konfirmasi setor tunai sebesar ${ctx.amountText} ke rekening ${ctx.accountName}. Pilih konfirmasi dengan struk, tanpa struk, atau kembali.`,
    [S.DEPOSITING]: (ctx) => `Sedang memeriksa dan menyetor ${ctx.amountText}. Mohon tunggu.`,
    [S.DEPOSIT_COMPLETE]: (ctx) =>
      `Setoran sebesar ${ctx.amountText} berhasil. Apakah Anda ingin transaksi lain di menu utama atau mengakhiri sesi?`,
    [S.CARDLESS_AMOUNT]: (ctx) =>
      `Tarik tunai QR tanpa kartu. Pilih nominal yang ingin ditarik dalam ${ctx.curName}, atau pilih nominal lain.`,
    [S.CARDLESS_OTHER]: (ctx) =>
      `Masukkan nominal tarik tanpa kartu dalam ${ctx.curName}, lalu tekan Enter.`,
    [S.CARDLESS_QR]: (ctx) =>
      `Kode QR untuk ${ctx.amountText} sudah siap. Buka pemindai mobile banking lalu arahkan kamera ke kode QR, atau ketik kode sekali pakai secara manual.`,
    [S.AUTHORIZING]: () => 'Menghubungi server bank untuk otorisasi transaksi. Mohon tunggu.',
    [S.DECLINED]: (ctx) => `Transaksi ditolak. ${ctx.reasonText}. Pilih menu utama untuk mencoba lagi atau keluar.`,
    [S.RETURN_CARD]: () => 'Transaksi disetujui. Silakan ambil kartu Anda terlebih dahulu dari slot kartu. Uang tunai akan keluar setelahnya.',
    [S.DISPENSING]: (ctx) => `Transaksi penarikan ${ctx.amountText} sedang diproses. Menyiapkan uang tunai di dispenser.`,
    [S.TAKE_CASH]: (ctx) =>
      `Uang tunai sebesar ${ctx.amountText} sudah siap. Silakan ambil uang Anda dari dispenser yang menyala. Saya akan memberi tahu sebelum uang ditarik kembali.`,
    [S.CASH_RETRACTED]: () =>
      'Uang tidak diambil tepat waktu dan telah ditarik kembali demi keamanan. Penahanan dana dibatalkan dan saldo Anda tidak terpotong.',
    [S.PRINTING]: () => 'Sedang mencetak struk transaksi Anda. Mohon tunggu.',
    [S.NEW_PIN]: (ctx) =>
      ctx.error
        ? 'PIN terlalu mudah ditebak atau tidak cocok. Silakan masukkan empat digit PIN lain.'
        : 'Masukkan empat digit PIN baru Anda menggunakan keypad, lalu tekan Enter.',
    [S.CONFIRM_PIN]: () => 'Silakan ketik ulang empat digit PIN baru Anda untuk konfirmasi, lalu tekan Enter.',
    [S.PIN_CHANGED]: () => 'PIN Anda berhasil diperbarui.',
    [S.TIMEOUT_WARNING]: () => 'Apakah Anda memerlukan waktu tambahan? Pilih ya untuk melanjutkan, atau tidak untuk mengakhiri sesi.',
    [S.EJECT]: () => 'Mengeluarkan kartu Anda. Mohon tunggu.',
    [S.TAKE_CARD]: () => 'Silakan ambil kartu Anda dari slot kartu untuk mengakhiri sesi.',
    [S.CARD_FORGOTTEN]: () => 'Kartu tidak diambil tepat waktu dan ditahan demi keamanan Anda.',
    [S.GOODBYE]: (ctx) =>
      ctx.receiptPending
        ? 'Transaksi Anda selesai. Jangan lupa mengambil struk transaksi Anda. Terima kasih telah bertransaksi bersama Secure Bank.'
        : 'Transaksi Anda selesai. Terima kasih telah bertransaksi bersama Secure Bank.',
    events: {
      cashWarning: (sec) => `Pengingat: sisa ${sec} detik untuk mengambil uang tunai Anda sebelum ditarik kembali secara otomatis.`,
      timeExtended: 'Waktu pengambilan uang diperpanjang 15 detik.',
      bioScanning: 'Kamera aktif. Memeriksa posisi dan menjalankan pemindaian simulasi. Mohon tetap tenang di dalam bingkai.',
      bioPoorVisibility:
        'Saya tidak dapat melihat wajah Anda dengan jelas. Mohon posisikan diri di depan kamera dengan pencahayaan yang cukup, atau pilih verifikasi PIN.',
      bioVisibilityOk: 'Pemeriksaan visibilitas wajah berhasil. Melanjutkan verifikasi simulasi.',
      bioDenied: 'Izin kamera ditolak. Anda dapat menjalankan simulasi tanpa kamera atau menggunakan PIN.',
      bioUnavailable: 'Kamera tidak terdeteksi. Anda dapat menjalankan simulasi tanpa kamera atau menggunakan PIN.',
      bioSuccess: 'Simulasi verifikasi wajah berhasil. Melanjutkan ke pemilihan rekening.',
      bioFailed: 'Simulasi verifikasi wajah gagal. Anda dapat mencoba ulang atau memasukkan PIN.',
      qrScanned: 'Kode QR terdeteksi. Silakan periksa nominal penarikan lalu konfirmasi.',
      qrExpired: 'Kode QR tanpa kartu telah kedaluwarsa. Silakan buat permintaan baru jika diperlukan.',
      qrInvalid: 'Kode QR tidak valid atau sudah digunakan. Silakan coba lagi.',
      voiceCmdUnrecognized: 'Perintah suara tidak dikenali. Coba ucapkan tarik tunai, info saldo, mutasi rekening, ulangi, atau selesai.',
      voiceCmdPinBlocked: 'Perintah suara dinonaktifkan saat memasukkan PIN demi menjaga privasi Anda.',
      voiceCmdAuthRequired: 'Silakan masukkan kartu dan selesaikan autentikasi terlebih dahulu sebelum menggunakan perintah suara.',
      voiceCmdLockedOut: 'Perintah suara dinonaktifkan karena sesi kartu ini dikunci.',
      voiceCmdNotValidHere: 'Perintah tersebut tidak tersedia pada layar ini. Anda dapat mengucapkan ulangi, kembali, atau batal.',
      voiceCmdConfirmWithdraw: (amt) =>
        `Anda meminta penarikan sebesar ${amt}. Silakan konfirmasi nominal ini di layar atau tekan Enter untuk melanjutkan.`,
      voiceCmdInvalidAmount: (step, max) =>
        `Nominal tidak sesuai aturan. Silakan sebutkan kelipatan ${step}, maksimal ${max}.`,
    },
  },

  fr: {
    [S.IDLE]: (ctx) =>
      `Bienvenue sur notre distributeur Secure Bank. Devise active : ${ctx.curName}. Veuillez insérer ou approcher votre carte bancaire pour commencer. Vous pouvez activer l’assistance accessibilité à tout moment.`,
    [S.OUT_OF_SERVICE]: () =>
      'Alerte sécurité. Ce distributeur est temporairement hors service suite à une détection de sabotage.',
    [S.READING]: () => 'Lecture de votre carte bancaire en cours. Veuillez patienter.',
    [S.CARD_READ_ERROR]: () =>
      'Impossible de lire votre carte. Vérifiez la puce puis choisissez relire la carte, ou annulez pour essayer un autre mode.',
    [S.CARD_BLOCKED]: () =>
      'Pour votre sécurité, cette session de carte est verrouillée. Veuillez contacter votre banque ou une agence.',
    [S.LANGUAGE]: () =>
      'Votre carte a été reconnue. Choisissez votre langue : 1 pour anglais, 2 pour français, 3 pour espagnol ou 4 pour indonésien.',
    [S.PIN]: () =>
      'Votre carte a été reconnue. Nous allons vérifier votre accès. Saisissez votre code PIN à quatre chiffres sur le clavier ou choisissez la vérification faciale assistée par caméra.',
    [S.VERIFYING]: () => 'Vérification de votre code en cours.',
    [S.BIOMETRIC_SIM]: () =>
      'Démonstration de vérification faciale par caméra. Placez votre visage face à la caméra dans le cadre ou choisissez le code PIN.',
    [S.PIN_ERROR]: (ctx) =>
      ctx.remaining === 1
        ? 'Votre code PIN est incorrect. Réessayez attentivement. Il vous reste un essai.'
        : `Code PIN incorrect. Vérifiez votre code et réessayez. Il vous reste ${ctx.remaining} essais.`,
    [S.RETAINED]: () =>
      'Échec de la vérification du code PIN. Pour votre sécurité, cette session de carte est verrouillée. Contactez votre banque ou une agence pour réinitialiser votre code.',
    [S.ACCOUNT]: () => 'Authentification réussie. Bienvenue. Sélectionnez votre compte courant ou votre compte épargne.',
    [S.MENU]: (ctx) =>
      `Menu principal en ${ctx.curName}. Quel service souhaitez-vous utiliser ? Retrait, dépôt, consultation de solde, opérations récentes, plus de services ou quitter.`,
    [S.MORE_MENU]: () => 'Plus de services : retrait rapide, devise, changement de code ou changement de compte.',
    [S.CURRENCY]: (ctx) => `Choisissez la devise. Devise actuelle : ${ctx.curName}.`,
    [S.BALANCE]: (ctx) =>
      ctx.privacyMode
        ? 'Mode privé actif : votre solde est masqué et n’est pas énoncé.'
        : ctx.balanceText
          ? `Votre solde disponible est de ${ctx.balanceText}.`
          : 'Chargement du solde.',
    [S.STATEMENT]: (ctx) =>
      ctx.privacyMode
        ? 'Mini relevé. Mode privé actif : les montants sont masqués.'
        : 'Affichage de vos dernières opérations.',
    [S.AMOUNT]: (ctx) => `Vous avez choisi retrait en ${ctx.curName}. Choisissez ou saisissez le montant souhaité.`,
    [S.OTHER]: (ctx) => `Saisissez le montant souhaité en ${ctx.curName} puis appuyez sur Valider.`,
    [S.CONFIRM]: (ctx) => `Vous demandez un retrait de ${ctx.amountText}. Veuillez confirmer à l’écran avec ou sans reçu.`,
    [S.DEPOSIT]: (ctx) => `Choisissez le montant du dépôt en ${ctx.curName}.`,
    [S.DEPOSIT_OTHER]: (ctx) => `Saisissez le montant du dépôt en ${ctx.curName} puis validez.`,
    [S.DEPOSIT_CONFIRM]: (ctx) => `Confirmez le dépôt de ${ctx.amountText} avec ou sans reçu.`,
    [S.DEPOSITING]: (ctx) => `Validation de votre dépôt de ${ctx.amountText} en cours.`,
    [S.DEPOSIT_COMPLETE]: (ctx) => `Votre dépôt de ${ctx.amountText} est terminé. Souhaitez-vous une autre opération ou quitter ?`,
    [S.CARDLESS_AMOUNT]: (ctx) => `Retrait sans carte QR. Choisissez un montant en ${ctx.curName}.`,
    [S.CARDLESS_OTHER]: (ctx) => `Saisissez le montant du retrait sans carte en ${ctx.curName}.`,
    [S.CARDLESS_QR]: (ctx) => `Votre code QR de ${ctx.amountText} est prêt. Ouvrez le scanner mobile pour scanner le code.`,
    [S.AUTHORIZING]: () => 'Connexion à votre banque en cours. Veuillez patienter.',
    [S.DECLINED]: (ctx) => `Transaction refusée. ${ctx.reasonText}.`,
    [S.RETURN_CARD]: () => 'Retrait approuvé. Reprenez d’abord votre carte avant la distribution des billets.',
    [S.DISPENSING]: (ctx) => `Votre retrait de ${ctx.amountText} est en cours de traitement. Préparation des billets.`,
    [S.TAKE_CASH]: (ctx) =>
      `Vos billets de ${ctx.amountText} sont prêts. Veuillez les récupérer dans le distributeur éclairé avant la fin du délai.`,
    [S.CASH_RETRACTED]: () => 'Billets non retirés à temps et ravalés par sécurité. Votre compte n’a pas été débité.',
    [S.PRINTING]: () => 'Impression de votre reçu en cours.',
    [S.NEW_PIN]: () => 'Saisissez un nouveau code à quatre chiffres puis validez.',
    [S.CONFIRM_PIN]: () => 'Confirmez votre nouveau code à quatre chiffres.',
    [S.PIN_CHANGED]: () => 'Votre code a bien été modifié.',
    [S.TIMEOUT_WARNING]: () => 'Avez-vous besoin de plus de temps ? Choisissez oui ou non.',
    [S.EJECT]: () => 'Restitution de votre carte en cours.',
    [S.TAKE_CARD]: () => 'Veuillez reprendre votre carte.',
    [S.CARD_FORGOTTEN]: () => 'Carte non reprise à temps et conservée par sécurité.',
    [S.GOODBYE]: () => 'Votre opération est terminée. Merci de votre visite chez Secure Bank.',
    events: {
      cashWarning: (sec) => `Rappel : il reste ${sec} secondes pour prendre vos billets avant ravalement.`,
      timeExtended: 'Le délai de retrait des billets a été prolongé de 15 secondes.',
      bioScanning: 'Caméra active. Vérification du cadrage et analyse simulée en cours.',
      bioPoorVisibility:
        'Je ne distingue pas clairement votre visage. Placez-vous face à la caméra dans un endroit bien éclairé ou choisissez le code PIN.',
      bioVisibilityOk: 'Visibilité faciale confirmée. Poursuite de la vérification simulée.',
      bioDenied: 'Accès caméra refusé. Utilisez l’analyse démo ou votre code PIN.',
      bioUnavailable: 'Aucune caméra détectée. Utilisez l’analyse démo ou votre code PIN.',
      bioSuccess: 'Vérification simulée réussie.',
      bioFailed: 'Échec de la vérification simulée. Réessayez ou utilisez votre code PIN.',
      qrScanned: 'Code QR reconnu. Vérifiez le montant puis confirmez.',
      qrExpired: 'Le code QR a expiré. Veuillez créer une nouvelle demande.',
      qrInvalid: 'Code QR invalide ou déjà utilisé.',
      voiceCmdUnrecognized: 'Commande non reconnue. Dites retrait, solde, opérations, répéter ou quitter.',
      voiceCmdPinBlocked: 'Les commandes vocales sont désactivées pendant la saisie du code PIN.',
      voiceCmdAuthRequired: 'Insérez votre carte et authentifiez-vous avant d’utiliser les commandes vocales.',
      voiceCmdLockedOut: 'Les commandes vocales sont désactivées car cette session de carte est verrouillée.',
      voiceCmdNotValidHere: 'Cette commande n’est pas disponible sur cet écran.',
      voiceCmdConfirmWithdraw: (amt) =>
        `Vous avez demandé un retrait de ${amt}. Veuillez confirmer ce montant à l’écran ou appuyer sur Valider.`,
      voiceCmdInvalidAmount: (step, max) => `Montant invalide. Utilisez un multiple de ${step}, jusqu’à ${max}.`,
    },
  },

  es: {
    [S.IDLE]: (ctx) =>
      `Bienvenido al cajero Secure Bank. Divisa activa: ${ctx.curName}. Por favor inserte o acerque su tarjeta bancaria para comenzar. También puede activar la asistencia de accesibilidad en cualquier momento.`,
    [S.OUT_OF_SERVICE]: () =>
      'Alerta de seguridad. Este cajero está fuera de servicio por detección de manipulación.',
    [S.READING]: () => 'Leyendo su tarjeta bancaria. Espere un momento.',
    [S.CARD_READ_ERROR]: () =>
      'No se pudo leer su tarjeta. Revise el chip y elija reintentar lectura, o cancele para probar otro método.',
    [S.CARD_BLOCKED]: () =>
      'Por su seguridad, esta sesión de tarjeta está bloqueada. Contacte con su banco o visite una sucursal.',
    [S.LANGUAGE]: () =>
      'Su tarjeta ha sido reconocida. Seleccione su idioma: 1 para inglés, 2 para francés, 3 para español o 4 para indonesio.',
    [S.PIN]: () =>
      'Su tarjeta ha sido reconocida. Ahora verificaremos su acceso. Introduzca su PIN de cuatro dígitos con el teclado o elija la verificación facial con cámara.',
    [S.VERIFYING]: () => 'Verificando su PIN de forma segura.',
    [S.BIOMETRIC_SIM]: () =>
      'Demostración de verificación facial con cámara. Sitúe su rostro frente a la cámara dentro del marco o elija su PIN.',
    [S.PIN_ERROR]: (ctx) =>
      ctx.remaining === 1
        ? 'Su PIN es incorrecto. Inténtelo de nuevo con cuidado. Le queda un intento.'
        : `PIN incorrecto. Revise su PIN e inténtelo de nuevo. Le quedan ${ctx.remaining} intentos.`,
    [S.RETAINED]: () =>
      'La verificación de su PIN ha fallado. Por su seguridad, esta sesión de tarjeta ha sido bloqueada. Contacte con su banco o visite una sucursal para restablecer su PIN.',
    [S.ACCOUNT]: () => 'Autenticación correcta. Bienvenido. Seleccione cuenta corriente o de ahorros.',
    [S.MENU]: (ctx) =>
      `Menú principal en ${ctx.curName}. ¿Qué servicio desea usar hoy? Puede retirar efectivo, ingresar dinero, consultar su saldo, revisar movimientos recientes, más servicios o finalizar.`,
    [S.MORE_MENU]: () => 'Más servicios: retiro rápido, cambiar divisa, cambiar PIN o cambiar cuenta.',
    [S.CURRENCY]: (ctx) => `Seleccione la divisa. Divisa actual: ${ctx.curName}.`,
    [S.BALANCE]: (ctx) =>
      ctx.privacyMode
        ? 'Modo privado activo. Su saldo está oculto y no se leerá en voz alta.'
        : ctx.balanceText
          ? `Su saldo disponible es de ${ctx.balanceText}.`
          : 'Cargando saldo.',
    [S.STATEMENT]: (ctx) =>
      ctx.privacyMode
        ? 'Mini extracto. Modo privado activo: importes ocultos.'
        : 'Mostrando sus movimientos recientes.',
    [S.AMOUNT]: (ctx) => `Ha seleccionado retirar efectivo en ${ctx.curName}. Elija o introduzca el importe deseado.`,
    [S.OTHER]: (ctx) => `Introduzca el importe a retirar en ${ctx.curName} y pulse Entrar.`,
    [S.CONFIRM]: (ctx) => `Ha solicitado un retiro de ${ctx.amountText}. Confirme este importe en pantalla con o sin recibo.`,
    [S.DEPOSIT]: (ctx) => `Seleccione el importe a ingresar en ${ctx.curName}.`,
    [S.DEPOSIT_OTHER]: (ctx) => `Introduzca el importe a ingresar en ${ctx.curName} y pulse Entrar.`,
    [S.DEPOSIT_CONFIRM]: (ctx) => `Confirme el ingreso de ${ctx.amountText} con o sin recibo.`,
    [S.DEPOSITING]: (ctx) => `Validando y abonando su ingreso de ${ctx.amountText}.`,
    [S.DEPOSIT_COMPLETE]: (ctx) => `Su ingreso de ${ctx.amountText} se completó. ¿Desea otro servicio o finalizar?`,
    [S.CARDLESS_AMOUNT]: (ctx) => `Retiro QR sin tarjeta. Elija el importe en ${ctx.curName}.`,
    [S.CARDLESS_OTHER]: (ctx) => `Introduzca el importe del retiro sin tarjeta en ${ctx.curName}.`,
    [S.CARDLESS_QR]: (ctx) => `Su código QR de ${ctx.amountText} está listo. Abra el escáner móvil para escanearlo.`,
    [S.AUTHORIZING]: () => 'Contactando con su banco. Espere por favor.',
    [S.DECLINED]: (ctx) => `Operación denegada. ${ctx.reasonText}.`,
    [S.RETURN_CARD]: () => 'Operación aprobada. Retire primero su tarjeta y luego saldrá el efectivo.',
    [S.DISPENSING]: (ctx) => `Procesando su retiro de ${ctx.amountText}. Preparando los billetes.`,
    [S.TAKE_CASH]: (ctx) =>
      `Su efectivo de ${ctx.amountText} está listo. Recójalo del dispensador iluminado antes de que expire el tiempo.`,
    [S.CASH_RETRACTED]: () => 'El efectivo no se retiró a tiempo y fue retraído de forma segura. No se realizó ningún cargo.',
    [S.PRINTING]: () => 'Imprimiendo su recibo. Espere por favor.',
    [S.NEW_PIN]: () => 'Introduzca un PIN nuevo de cuatro dígitos y pulse Entrar.',
    [S.CONFIRM_PIN]: () => 'Repita su PIN nuevo para confirmar.',
    [S.PIN_CHANGED]: () => 'Su PIN ha sido cambiado correctamente.',
    [S.TIMEOUT_WARNING]: () => '¿Necesita más tiempo? Elija sí para continuar o no para salir.',
    [S.EJECT]: () => 'Devolviendo su tarjeta.',
    [S.TAKE_CARD]: () => 'Retire su tarjeta del lector.',
    [S.CARD_FORGOTTEN]: () => 'La tarjeta no se retiró a tiempo y fue retenida por seguridad.',
    [S.GOODBYE]: () => 'Su operación se ha completado. Gracias por utilizar Secure Bank.',
    events: {
      cashWarning: (sec) => `Aviso: quedan ${sec} segundos para recoger su efectivo antes de retraerlo.`,
      timeExtended: 'El tiempo para recoger su efectivo se ha ampliado 15 segundos.',
      bioScanning: 'Cámara activa. Comprobando visibilidad y ejecutando escaneo simulado.',
      bioPoorVisibility:
        'No puedo ver su rostro con claridad. Sitúese frente a la cámara en un lugar bien iluminado o elija verificación con PIN.',
      bioVisibilityOk: 'Visibilidad facial confirmada. Continuando verificación simulada.',
      bioDenied: 'Permiso de cámara denegado. Puede usar la demo sin cámara o su PIN.',
      bioUnavailable: 'No se detectó cámara. Puede usar la demo sin cámara o su PIN.',
      bioSuccess: 'Verificación simulada completada.',
      bioFailed: 'La verificación simulada falló. Reintente o use su PIN.',
      qrScanned: 'Código QR detectado. Revise el importe y confirme.',
      qrExpired: 'El código QR ha caducado. Inicie una nueva solicitud.',
      qrInvalid: 'Código QR no válido o ya utilizado.',
      voiceCmdUnrecognized: 'Comando no reconocido. Pruebe decir retirar, saldo, movimientos, repetir o finalizar.',
      voiceCmdPinBlocked: 'Los comandos de voz están desactivados durante el ingreso de PIN por seguridad.',
      voiceCmdAuthRequired: 'Inserte su tarjeta y complete la autenticación antes de usar comandos de voz.',
      voiceCmdLockedOut: 'Los comandos de voz están desactivados porque la sesión de tarjeta está bloqueada.',
      voiceCmdNotValidHere: 'Ese comando no está disponible en esta pantalla.',
      voiceCmdConfirmWithdraw: (amt) =>
        `Ha solicitado un retiro de ${amt}. Confirme este importe en pantalla o pulse Entrar para continuar.`,
      voiceCmdInvalidAmount: (step, max) => `Importe no válido. Solicite un múltiplo de ${step}, hasta ${max}.`,
    },
  },
};

export function getVoiceEvents(lang = 'en') {
  return (SCRIPTS[lang] || SCRIPTS.en).events;
}

/**
 * Generates a natural, context-aware spoken prompt for the current ATM state
 * in EN, ID, FR, or ES while strictly respecting privacy invariants.
 */
export function buildContextualAnnouncement(state, { stringsMap, privacyMode = false } = {}) {
  if (!state) return '';
  const lang = state.lang || 'en';
  const cur = getCurrency(state.currency || 'USD');
  const scriptSet = SCRIPTS[lang] || SCRIPTS.en;
  const builder = scriptSet[state.screen];
  if (!builder) return '';

  const accountName = stringsMap?.[state.account] || state.account || '';
  const balanceText =
    state.screen === S.BALANCE && state.data && typeof state.data.available === 'number'
      ? formatSpokenMoney(state.data.available, state.data.currency || cur.code, lang)
      : '';
  const amountText = state.amountCents > 0 ? formatSpokenMoney(state.amountCents, cur.code, lang) : '';
  const stepText = formatSpokenMoney(cur.step * cur.minorUnit, cur.code, lang);
  const maxText = formatSpokenMoney(cur.dailyLimitMajor * cur.minorUnit, cur.code, lang);
  const maxDepositText = formatSpokenMoney(cur.maxDepositMajor * cur.minorUnit, cur.code, lang);
  const reasonText = (state.reason && stringsMap?.[state.reason]) || state.reason || '';

  return builder({
    curName: spokenCurrencyName(cur.code, lang),
    accountName,
    balanceText,
    amountText,
    stepText,
    maxText,
    maxDepositText,
    reasonText,
    remaining: state.remaining,
    error: state.error,
    receiptPending: state.receiptPending,
    privacyMode,
  });
}
