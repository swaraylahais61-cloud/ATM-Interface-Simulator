// The guided 3D walkthrough: one chapter per layer of defence. Each chapter frames a part of
// the machine, puts something on the ATM screen and plays a short demo on the hardware.

import { DEFAULT_CURRENCY, getCurrency, toMinorUnits } from '../core/currencies.js';
import { DEFAULT_LANGUAGE, strings } from '../core/i18n.js';
import { uiStrings } from '../core/i18n-ui.js';
import { formatMoney } from '../core/money.js';

const buildScreen = (title, lines = [], tone = 'normal', footer = '') => ({
  title,
  lines,
  options: [],
  footer,
  tone,
});

export function getChapters(lang = DEFAULT_LANGUAGE, currency = DEFAULT_CURRENCY) {
  const t = strings(lang);
  const ui = uiStrings(lang).tour.chapters;
  const cur = getCurrency(currency);
  const sampleCash = formatMoney(toMinorUnits(cur.fastCashMajor, cur.code), cur.code);
  const footer = t.footer;

  return [
    {
      id: 'machine',
      kicker: ui.machine.kicker,
      title: ui.machine.title,
      body: ui.machine.body,
      points: ui.machine.points,
      shot: 'overview',
      screen: buildScreen(ui.machine.screenTitle, ui.machine.screenLines, 'normal', footer),
    },
    {
      id: 'chip',
      kicker: ui.chip.kicker,
      title: ui.chip.title,
      body: ui.chip.body,
      points: ui.chip.points,
      shot: 'card',
      screen: buildScreen(ui.chip.screenTitle, ui.chip.screenLines, 'busy', footer),
      async run(rig, alive) {
        rig.showCard();
        await rig.insertCard();
        if (!alive()) return;
        await new Promise((r) => setTimeout(r, 1400));
        if (!alive()) return;
        await rig.ejectCard();
      },
    },
    {
      id: 'nfc',
      kicker: ui.nfc.kicker,
      title: ui.nfc.title,
      body: ui.nfc.body,
      points: ui.nfc.points,
      shot: 'nfc',
      screen: buildScreen(ui.nfc.screenTitle, ui.nfc.screenLines, 'normal', footer),
      async run(rig) {
        rig.hideCard();
        await rig.tapCard();
      },
    },
    {
      id: 'epp',
      kicker: ui.epp.kicker,
      title: ui.epp.title,
      body: ui.epp.body,
      points: ui.epp.points,
      shot: 'keypad',
      screen: buildScreen(ui.epp.screenTitle, ['_  _  _  _', '', ui.epp.screenHint], 'normal', footer),
      async run(rig, alive) {
        const dots = (n) => Array.from({ length: 4 }, (_, i) => (i < n ? '•' : '_')).join('  ');
        const keys = ['4', '8', '2', '6'];
        for (let i = 0; i < keys.length; i++) {
          await new Promise((r) => setTimeout(r, 450));
          if (!alive()) return;
          rig.pressKey(`Key ${keys[i]}`);
          rig.renderScreen(buildScreen(ui.epp.screenTitle, [dots(i + 1), '', ui.epp.screenHint], 'normal', footer));
        }
        await new Promise((r) => setTimeout(r, 450));
        if (!alive()) return;
        rig.pressKey('Key Enter');
        rig.renderScreen(buildScreen(ui.epp.verifyingTitle, [ui.epp.verifyingLine], 'busy', footer));
      },
    },
    {
      id: 'privacy',
      kicker: ui.privacy.kicker,
      title: ui.privacy.title,
      body: ui.privacy.body,
      points: ui.privacy.points,
      shot: 'screen',
      screen: buildScreen(ui.privacy.screenTitle, ui.privacy.screenLines, 'normal', footer),
    },
    {
      id: 'cash',
      kicker: ui.cash.kicker,
      title: ui.cash.title,
      body: ui.cash.body,
      points: ui.cash.points,
      shot: 'cash',
      screen: buildScreen(ui.cash.screenTitle, [sampleCash], 'success', footer),
      async run(rig, alive) {
        await rig.presentCash();
        if (!alive()) return;
        await new Promise((r) => setTimeout(r, 2200));
        if (!alive()) return;
        await rig.retractCash();
      },
    },
    {
      id: 'journal',
      kicker: ui.journal.kicker,
      title: ui.journal.title,
      body: ui.journal.body,
      points: ui.journal.points,
      shot: 'receipt',
      screen: buildScreen(ui.journal.screenTitle, ui.journal.screenLines, 'busy', footer),
      async run(rig, alive) {
        await rig.printReceipt();
        if (!alive()) return;
        await new Promise((r) => setTimeout(r, 1600));
        if (!alive()) return;
        await rig.takeReceipt();
      },
    },
    {
      id: 'attack',
      kicker: ui.attack.kicker,
      title: ui.attack.title,
      body: ui.attack.body,
      points: ui.attack.points,
      shot: 'attack',
      screen: buildScreen(ui.attack.screenTitle, ui.attack.screenLines, 'alert', ''),
      async run(rig) {
        rig.setSkimmer(true);
        rig.alarm(true);
      },
      leave(rig) {
        rig.setSkimmer(false);
        rig.alarm(false);
      },
    },
    {
      id: 'finale',
      kicker: ui.finale.kicker,
      title: ui.finale.title,
      body: ui.finale.body,
      points: ui.finale.points,
      shot: 'front',
      screen: buildScreen(ui.finale.screenTitle, ui.finale.screenLines, 'normal', footer),
      cta: true,
    },
  ];
}

export const CHAPTERS = getChapters();
