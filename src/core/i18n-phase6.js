// Phase 6 centralized translations: Card-first auth, Smart Face Visibility feedback,
// 3-Attempt PIN Lockout, Safe Authenticated Voice Commands, Live Captions & Operator Demo Recovery
// across English (en), Bahasa Indonesia (id), Français (fr), and Español (es).

export const PHASE6_UI = {
  en: {
    phase6: {
      appLangLabel: 'ATM & Voice Language',
      appLangDesc: 'Synchronizes all ATM screens, spoken instructions, errors, currency pronunciation, and voice commands.',
      captionsToggle: 'Visual Live Captions',
      captionsToggleDesc: 'Displays every spoken ATM instruction and alert as readable on-screen text for deaf and hard-of-hearing customers.',
      captionsLabel: 'ATM Live Captions',
      extendTimeBtn: 'Extend Time (+15s)',
      extendTimeDone: 'Time extended by 15 seconds.',
      operatorRecoveryTitle: 'Operator / Presenter Demo Recovery',
      operatorRecoveryNote:
        'Simulated security lockout. In a real ATM, PIN resets require contacting your bank or visiting a branch. Presenters can reset the demo card lock in Attack Lab.',
      simCardReadFailTitle: 'Simulated Card Read Failure',
      simCardReadFailBody: 'Demonstrates safe recovery when a damaged chip or unstable contactless tap cannot be read.',
      simCardReadFailBtn: 'Trigger read error',
      pinLockoutBanner:
        'Simulated security restriction: this card session is locked after 3 failed PIN attempts. Contact your bank or visit a branch to reset your PIN.',
      pinFirstAttemptHint: 'Incorrect PIN. Please check your PIN and try again. You have 2 attempts remaining.',
      pinSecondAttemptHint: 'Your PIN is incorrect. Please try again carefully. You have 1 attempt remaining.',
      faceVisChecking: 'Checking camera framing and lighting…',
      faceVisClearBadge: 'Visibility check passed',
      faceVisPoorBadge: 'Low visibility',
      faceVisPoorHeading: 'Cannot see your face clearly',
      faceVisPoorBody:
        'I cannot see your face clearly. Please position yourself in front of the camera and make sure the area is well lit. You can also choose PIN verification.',
      faceVisObstructionHint:
        'If glare, low lighting, or an item covering part of your face reduces camera clarity, adjust your angle or lighting so the camera has a clearer view.',
      faceVisSeparationNote:
        'Face visibility check verifies framing and lighting only — it does not perform real facial identity recognition.',
      faceVisPoorOpt: 'Simulate poor face visibility',
      faceVisRetryBtn: 'Check Visibility Again',
      faceHintAligned: 'Face aligned inside frame — hold steady…',
      faceHintTooDark: 'Lighting is too dark — face a brighter light source.',
      faceHintTooBright: 'Too much glare — adjust your angle slightly.',
      faceHintOffCenter: 'Center your face inside the oval guide.',
      faceHintTooFar: 'Move slightly closer to the camera.',
      faceHintTooClose: 'Move slightly back so your face fits inside the oval.',
      faceHintNoFace: 'Position your face directly inside the oval guide.',
      speechAccentLabel: 'Voice Recognition Accent / Region',
      speechAccentDesc: 'Improves speech detection accuracy for your regional accent and pronunciation.',
      voiceCmdHearing: (text) => `Listening: "${text}…"`,
      voiceCmdAuthRequired: 'Authenticate with your card first to enable transaction voice commands.',
      voiceCmdLockedOut: 'Voice commands are disabled because this card session is locked.',
      voiceCmdNotValidHere: 'That voice command is not available on this screen.',
      voiceCmdConfirmRequired: (amt) =>
        `Requested ${amt}. Please confirm on screen or press Enter — voice alone never deducts funds.`,
      voiceCmdAmountInvalid: (step, max) =>
        `Requested amount is invalid. Use multiples of ${step}, up to ${max}.`,
      voiceFallbackWarning: (locale, name) =>
        `Notice: Your system does not have a native ${locale} voice installed. Using ${name} as fallback (interface text remains synchronized).`,
    },
  },
  id: {
    phase6: {
      appLangLabel: 'Bahasa ATM & Suara',
      appLangDesc: 'Menyelaraskan seluruh layar ATM, panduan suara, pesan kesalahan, pelafalan mata uang, dan perintah suara.',
      captionsToggle: 'Teks Panduan Langsung (Tunarungu)',
      captionsToggleDesc: 'Menampilkan seluruh instruksi dan peringatan suara sebagai teks terbaca di layar untuk pengguna tunarungu atau gangguan pendengaran.',
      captionsLabel: 'Teks Langsung ATM',
      extendTimeBtn: 'Tambah Waktu (+15d)',
      extendTimeDone: 'Waktu diperpanjang 15 detik.',
      operatorRecoveryTitle: 'Pemulihan Demo Operator / Presenter',
      operatorRecoveryNote:
        'Pembatasan keamanan simulasi. Pada ATM nyata, reset PIN harus dilakukan melalui bank atau kantor cabang. Presenter dapat memulihkan kartu demo melalui Lab Serangan.',
      simCardReadFailTitle: 'Simulasi Gagal Baca Kartu',
      simCardReadFailBody: 'Menunjukkan pemulihan aman ketika chip kartu bermasalah atau tempelan nirsentuh gagal terbaca.',
      simCardReadFailBtn: 'Picu gagal baca',
      pinLockoutBanner:
        'Pembatasan keamanan simulasi: sesi kartu ini dikunci setelah 3 kali PIN salah. Silakan hubungi bank atau kunjungi cabang untuk reset PIN Anda.',
      pinFirstAttemptHint: 'PIN tidak sesuai. Periksa kembali PIN Anda dan coba lagi. Anda memiliki 2 kesempatan tersisa.',
      pinSecondAttemptHint: 'PIN Anda masih tidak sesuai. Silakan coba lagi dengan teliti. Anda memiliki 1 kesempatan tersisa.',
      faceVisChecking: 'Memeriksa posisi wajah dan pencahayaan kamera…',
      faceVisClearBadge: 'Visibilitas wajah jelas',
      faceVisPoorBadge: 'Visibilitas kurang jelas',
      faceVisPoorHeading: 'Wajah tidak terlihat jelas',
      faceVisPoorBody:
        'Kamera tidak dapat melihat wajah Anda dengan jelas. Mohon posisikan diri di depan kamera dengan pencahayaan yang cukup, atau pilih verifikasi PIN.',
      faceVisObstructionHint:
        'Jika silau, cahaya redup, atau benda yang menutupi sebagian wajah menghalangi pandangan kamera, sesuaikan posisi atau pencahayaan agar wajah terlihat lebih jelas.',
      faceVisSeparationNote:
        'Pemeriksaan visibilitas hanya mengecek posisi dan pencahayaan — bukan pengenalan identitas wajah nyata.',
      faceVisPoorOpt: 'Simulasi wajah kurang jelas',
      faceVisRetryBtn: 'Periksa Visibilitas Lagi',
      faceHintAligned: 'Wajah sejajar di dalam bingkai — mohon tetap tenang…',
      faceHintTooDark: 'Pencahayaan terlalu gelap — arahkan ke tempat yang lebih terang.',
      faceHintTooBright: 'Terlalu silau — sesuaikan sudut posisi Anda.',
      faceHintOffCenter: 'Posisikan wajah tepat di tengah bingkai oval.',
      faceHintTooFar: 'Dekatkan wajah sedikit ke kamera.',
      faceHintTooClose: 'Mundur sedikit agar wajah pas di dalam bingkai oval.',
      faceHintNoFace: 'Arahkan wajah Anda langsung ke dalam bingkai oval.',
      speechAccentLabel: 'Aksen / Wilayah Pengenalan Suara',
      speechAccentDesc: 'Meningkatkan akurasi deteksi suara sesuai aksen dan pelafalan Anda.',
      voiceCmdHearing: (text) => `Mendengar: "${text}…"`,
      voiceCmdAuthRequired: 'Autentikasi kartu Anda terlebih dahulu untuk mengaktifkan perintah suara transaksi.',
      voiceCmdLockedOut: 'Perintah suara dinonaktifkan karena sesi kartu ini dikunci.',
      voiceCmdNotValidHere: 'Perintah suara tersebut tidak tersedia pada layar ini.',
      voiceCmdConfirmRequired: (amt) =>
        `Permintaan ${amt}. Silakan konfirmasi di layar atau tekan Enter — perintah suara tidak memotong saldo otomatis.`,
      voiceCmdAmountInvalid: (step, max) =>
        `Nominal tidak sesuai aturan ATM. Gunakan kelipatan ${step}, maksimal ${max}.`,
      voiceFallbackWarning: (locale, name) =>
        `Perhatian: Perangkat belum memiliki suara bawaan ${locale}. Menggunakan ${name} sebagai cadangan (teks layar tetap selaras).`,
    },
  },
  fr: {
    phase6: {
      appLangLabel: 'Langue du DAB et de la voix',
      appLangDesc: 'Synchronise les écrans du DAB, les annonces vocales, les erreurs, les devises et les commandes vocales.',
      captionsToggle: 'Sous-titres visuels en direct',
      captionsToggleDesc: 'Affiche chaque instruction vocale et alerte en texte lisible pour les clients sourds ou malentendants.',
      captionsLabel: 'Sous-titres DAB',
      extendTimeBtn: 'Prolonger (+15 s)',
      extendTimeDone: 'Délai prolongé de 15 secondes.',
      operatorRecoveryTitle: 'Réinitialisation démo opérateur',
      operatorRecoveryNote:
        'Blocage de sécurité simulé. Sur un vrai DAB, la réinitialisation du code exige de contacter votre banque. L’opérateur peut débloquer la carte démo dans le Labo attaques.',
      simCardReadFailTitle: 'Échec de lecture de carte simulé',
      simCardReadFailBody: 'Illustre la récupération sécurisée lorsqu’une puce ou un contact NFC ne peut pas être lu.',
      simCardReadFailBtn: 'Simuler erreur lecture',
      pinLockoutBanner:
        'Restriction de sécurité simulée : cette session de carte est verrouillée après 3 codes erronés. Contactez votre banque ou une agence pour réinitialiser votre code.',
      pinFirstAttemptHint: 'Code incorrect. Vérifiez votre code et réessayez. Il vous reste 2 essais.',
      pinSecondAttemptHint: 'Code incorrect. Réessayez attentivement. Il vous reste 1 essai.',
      faceVisChecking: 'Vérification du cadrage et de l’éclairage…',
      faceVisClearBadge: 'Visibilité satisfaisante',
      faceVisPoorBadge: 'Visibilité insuffisante',
      faceVisPoorHeading: 'Visage peu visible',
      faceVisPoorBody:
        'Je ne distingue pas clairement votre visage. Placez-vous face à la caméra dans un endroit bien éclairé, ou choisissez la vérification par code PIN.',
      faceVisObstructionHint:
        'Si un reflet, un faible éclairage ou un élément devant le visage gêne la caméra, ajustez votre position ou la lumière pour une vue plus nette.',
      faceVisSeparationNote:
        'Le contrôle de visibilité vérifie uniquement le cadrage et l’éclairage — il ne réalise aucune reconnaissance d’identité réelle.',
      faceVisPoorOpt: 'Simuler faible visibilité',
      faceVisRetryBtn: 'Revérifier la visibilité',
      faceHintAligned: 'Visage aligné dans le cadre — restez immobile…',
      faceHintTooDark: 'Éclairage trop faible — placez-vous face à la lumière.',
      faceHintTooBright: 'Trop de reflets — ajustez légèrement votre angle.',
      faceHintOffCenter: 'Centrez votre visage dans le cadre ovale.',
      faceHintTooFar: 'Rapprochez-vous légèrement de la caméra.',
      faceHintTooClose: 'Reculez légèrement pour cadrer votre visage.',
      faceHintNoFace: 'Placez votre visage directement dans le cadre ovale.',
      speechAccentLabel: 'Accent / région de reconnaissance vocale',
      speechAccentDesc: 'Améliore la détection vocale selon votre accent et votre prononciation.',
      voiceCmdHearing: (text) => `Écoute : « ${text}… »`,
      voiceCmdAuthRequired: 'Authentifiez votre carte avant d’utiliser les commandes vocales de transaction.',
      voiceCmdLockedOut: 'Les commandes vocales sont désactivées car cette session de carte est verrouillée.',
      voiceCmdNotValidHere: 'Cette commande vocale n’est pas disponible sur cet écran.',
      voiceCmdConfirmRequired: (amt) =>
        `Demande de ${amt}. Veuillez confirmer à l’écran ou appuyer sur Valider — la voix seule ne débite jamais votre compte.`,
      voiceCmdAmountInvalid: (step, max) =>
        `Montant invalide. Utilisez des multiples de ${step}, jusqu’à ${max}.`,
      voiceFallbackWarning: (locale, name) =>
        `Avis : aucune voix système ${locale} installée. Utilisation de ${name} par défaut (l’interface reste traduite).`,
    },
  },
  es: {
    phase6: {
      appLangLabel: 'Idioma del cajero y voz',
      appLangDesc: 'Sincroniza pantallas, guía por voz, errores, pronunciación de divisas y comandos de voz.',
      captionsToggle: 'Subtítulos visuales en directo',
      captionsToggleDesc: 'Muestra cada instrucción hablada y alerta como texto visible para usuarios sordos o con hipoacusia.',
      captionsLabel: 'Subtítulos del cajero',
      extendTimeBtn: 'Ampliar tiempo (+15 s)',
      extendTimeDone: 'Tiempo ampliado en 15 segundos.',
      operatorRecoveryTitle: 'Recuperación demo de operador',
      operatorRecoveryNote:
        'Bloqueo de seguridad simulado. En un cajero real, restablecer el PIN requiere contactar con su banco o acudir a una sucursal. El presentador puede desbloquear la tarjeta en el Lab. ataques.',
      simCardReadFailTitle: 'Fallo simulado de lectura de tarjeta',
      simCardReadFailBody: 'Demuestra una recuperación segura cuando un chip o toque sin contacto no puede leerse.',
      simCardReadFailBtn: 'Simular error lectura',
      pinLockoutBanner:
        'Restricción de seguridad simulada: esta sesión de tarjeta se ha bloqueado tras 3 intentos fallidos de PIN. Contacte con su banco o visite una sucursal para restablecerlo.',
      pinFirstAttemptHint: 'PIN incorrecto. Revise su PIN e inténtelo de nuevo. Le quedan 2 intentos.',
      pinSecondAttemptHint: 'Su PIN es incorrecto. Inténtelo de nuevo con cuidado. Le queda 1 intento.',
      faceVisChecking: 'Comprobando encuadre e iluminación de la cámara…',
      faceVisClearBadge: 'Visibilidad correcta',
      faceVisPoorBadge: 'Poca visibilidad',
      faceVisPoorHeading: 'No se ve su rostro con claridad',
      faceVisPoorBody:
        'No puedo ver su rostro con claridad. Sitúese frente a la cámara en una zona bien iluminada o elija la verificación con PIN.',
      faceVisObstructionHint:
        'Si el reflejo, la poca luz o algún elemento frente al rostro reduce la visibilidad de la cámara, ajuste su posición o la iluminación.',
      faceVisSeparationNote:
        'La comprobación de visibilidad verifica solo encuadre e iluminación — no realiza reconocimiento real de identidad.',
      faceVisPoorOpt: 'Simular poca visibilidad facial',
      faceVisRetryBtn: 'Comprobar visibilidad de nuevo',
      faceHintAligned: 'Rostro alineado en el marco — manténgase quieto…',
      faceHintTooDark: 'Poca iluminación — sitúese en una zona más iluminada.',
      faceHintTooBright: 'Demasiado reflejo — ajuste ligeramente el ángulo.',
      faceHintOffCenter: 'Centre su rostro dentro del marco ovalado.',
      faceHintTooFar: 'Acérquese ligeramente a la cámara.',
      faceHintTooClose: 'Aléjese ligeramente para encuadrar su rostro.',
      faceHintNoFace: 'Sitúe su rostro directamente dentro del marco ovalado.',
      speechAccentLabel: 'Acento / región de reconocimiento de voz',
      speechAccentDesc: 'Mejora la precisión del reconocimiento según su acento y pronunciación.',
      voiceCmdHearing: (text) => `Escuchando: «${text}…»`,
      voiceCmdAuthRequired: 'Autentique su tarjeta primero para habilitar los comandos de voz de operaciones.',
      voiceCmdLockedOut: 'Los comandos de voz están desactivados porque la sesión de tarjeta está bloqueada.',
      voiceCmdNotValidHere: 'Ese comando de voz no está disponible en esta pantalla.',
      voiceCmdConfirmRequired: (amt) =>
        `Ha solicitado ${amt}. Confirme en pantalla o pulse Entrar — la voz por sí sola nunca realiza cargos.`,
      voiceCmdAmountInvalid: (step, max) =>
        `Importe no válido. Use múltiplos de ${step}, hasta ${max}.`,
      voiceFallbackWarning: (locale, name) =>
        `Aviso: su sistema no tiene una voz nativa ${locale} instalada. Usando ${name} como alternativa (el texto sigue sincronizado).`,
    },
  },
};
