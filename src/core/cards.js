// Simulated card and payment-method profiles for educational ATM demonstrations.
//
// IMPORTANT: All profiles are strictly simulated for educational use.
// No real card numbers, payment networks, private keys, wallets or blockchain custody exist here.

export const DEFAULT_CARD_ID = 'emv-chip';

export const CARD_PROFILES = Object.freeze([
  {
    id: 'emv-chip',
    pan: '4000 1234 5678 4321',
    holder: 'JOHN A. DOE',
    expiry: '09/29',
    pin: '4826',
    category: 'chip',
    methods: ['chip', 'nfc'],
    supportsDeposit: true,
    simulatedCrypto: false,
    accent: '#2de2c4',
  },
  {
    id: 'contactless-tap',
    pan: '5200 8841 3390 7712',
    holder: 'JOHN A. DOE',
    expiry: '11/29',
    pin: '4826',
    category: 'contactless',
    methods: ['nfc'],
    supportsDeposit: true,
    simulatedCrypto: false,
    accent: '#7cb4ff',
  },
  {
    id: 'traditional-bank',
    pan: '4532 9012 4488 1094',
    holder: 'SARI PRATIWI',
    expiry: '06/28',
    pin: '4826',
    category: 'traditional',
    methods: ['chip'],
    supportsDeposit: true,
    simulatedCrypto: false,
    accent: '#ffb547',
  },
  {
    id: 'crypto-linked',
    pan: '4921 6700 8412 3105',
    holder: 'ALEX MERCER',
    expiry: '03/30',
    pin: '4826',
    category: 'crypto',
    methods: ['chip', 'nfc'],
    supportsDeposit: true,
    simulatedCrypto: true,
    // Read-only educational display data: strictly separate from fiat ATM Checking/Savings balances.
    // Never treated as fiat funds, never invokes blockchain or custody operations.
    cryptoReference: [
      { asset: 'BTC', amount: '0.1250' },
      { asset: 'ETH', amount: '1.8500' },
      { asset: 'USDC', amount: '2,400.00' },
    ],
    accent: '#c084fc',
  },
]);

export function getCardProfile(id) {
  return CARD_PROFILES.find((c) => c.id === id) || CARD_PROFILES[0];
}

export function cardSupportsMethod(profile, method) {
  const card = typeof profile === 'string' ? getCardProfile(profile) : profile;
  return card.methods.includes(method);
}

export function maskPan(pan) {
  const digits = pan.replace(/\D/g, '');
  if (digits.length < 8) return pan;
  return `${digits.slice(0, 4)} •••• •••• ${digits.slice(-4)}`;
}
