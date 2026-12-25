import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Locale } from './api';

const en = {
  appName: 'wg-kasse',
  tagline: 'Shared expenses and chores for your flatshare',
  login: 'Log in',
  register: 'Create account',
  logout: 'Log out',
  email: 'Email',
  password: 'Password',
  passwordHint: 'At least 10 characters',
  name: 'Your name',
  noAccount: 'New here? Create an account',
  haveAccount: 'Already have an account? Log in',
  myWgs: 'My WGs',
  noWgs: 'You are not in a WG yet. Create one, or open an invite link from a flatmate.',
  newWg: 'New WG',
  wgName: 'WG name',
  create: 'Create',
  members: 'Members',
  invite: 'Invite flatmates',
  inviteCopied: 'Invite link copied',
  inviteValid: 'Valid for 7 days',
  joinTitle: 'Join {wg}',
  join: 'Join WG',
  inviteInvalid: 'This invite link is invalid or has expired.',
  balances: 'Balances',
  settleUp: 'Settle up',
  allSettled: 'Everyone is even.',
  pays: '{from} pays {to}',
  markPaid: 'Mark as paid',
  expenses: 'Expenses',
  noExpenses: 'No expenses yet.',
  addExpense: 'Add expense',
  description: 'Description',
  amount: 'Amount',
  paidBy: 'Paid by',
  date: 'Date',
  category: 'Category',
  splitBetween: 'Split between',
  save: 'Save',
  delete: 'Delete',
  paidByLine: '{name} paid',
  you: 'you',
  owed: 'gets back',
  owes: 'owes',
  even: 'even',
  invalidAmount: 'Enter an amount like 12,50',
  pickMembers: 'Pick at least one person',
  editExpense: 'Edit expense',
  edit: 'Edit',
  cancel: 'Cancel',
  splitMode: 'How to split',
  'split.equal': 'Equally',
  'split.shares': 'By shares',
  'split.exact': 'Exact amounts',
  invalidShares: 'Shares must be whole numbers',
  exactMismatch: 'The amounts must add up to the total',
  remaining: '{amount} left to assign',
  exportCsv: 'Export CSV',
  chores: 'Chores this week',
  noChores: 'No chores yet. Add one and it rotates through everyone weekly.',
  choreName: 'Chore, e.g. Kitchen',
  addChore: 'Add chore',
  doneByName: 'Done by {name}',
  next: 'Next',
  remove: 'Remove',
  live: 'Live',
  offline: 'Offline',
  waitingToSync: 'saved on this phone, syncs when you are back online',
  syncRejected: '{count} offline expense(s) could not be saved',
  youAreOffline: 'You are offline. Changes are saved on this phone and sync later.',
  language: 'Language',
  close: 'Close',
  youGetBack: 'You get back',
  youOwe: 'You owe',
  youAreEven: 'You are even',
  windowHint: 'A dark window means that flatmate owes money.',
  allLightsOn: 'All square, so every light is on.',
  spentIn: 'Spent in {month}',
  loading: 'Loading',
  'category.groceries': 'Groceries',
  'category.household': 'Household',
  'category.rent': 'Rent',
  'category.utilities': 'Utilities',
  'category.internet': 'Internet',
  'category.other': 'Other',
  'error.invalid_credentials': 'Wrong email or password',
  'error.conflict': 'An account with this email already exists',
  'error.generic': 'Something went wrong. Please try again.',
};

export type MessageKey = keyof typeof en;

const de: Record<MessageKey, string> = {
  appName: 'wg-kasse',
  tagline: 'Gemeinsame Ausgaben und Putzplan für deine WG',
  login: 'Anmelden',
  register: 'Konto erstellen',
  logout: 'Abmelden',
  email: 'E-Mail',
  password: 'Passwort',
  passwordHint: 'Mindestens 10 Zeichen',
  name: 'Dein Name',
  noAccount: 'Neu hier? Konto erstellen',
  haveAccount: 'Schon ein Konto? Anmelden',
  myWgs: 'Meine WGs',
  noWgs: 'Du bist noch in keiner WG. Erstelle eine oder öffne einen Einladungslink.',
  newWg: 'Neue WG',
  wgName: 'Name der WG',
  create: 'Erstellen',
  members: 'Mitbewohner:innen',
  invite: 'Mitbewohner:innen einladen',
  inviteCopied: 'Einladungslink kopiert',
  inviteValid: '7 Tage gültig',
  joinTitle: '{wg} beitreten',
  join: 'WG beitreten',
  inviteInvalid: 'Dieser Einladungslink ist ungültig oder abgelaufen.',
  balances: 'Salden',
  settleUp: 'Ausgleichen',
  allSettled: 'Alle sind quitt.',
  pays: '{from} zahlt an {to}',
  markPaid: 'Als bezahlt markieren',
  expenses: 'Ausgaben',
  noExpenses: 'Noch keine Ausgaben.',
  addExpense: 'Ausgabe hinzufügen',
  description: 'Beschreibung',
  amount: 'Betrag',
  paidBy: 'Bezahlt von',
  date: 'Datum',
  category: 'Kategorie',
  splitBetween: 'Aufteilen auf',
  save: 'Speichern',
  delete: 'Löschen',
  paidByLine: '{name} hat bezahlt',
  you: 'du',
  owed: 'bekommt',
  owes: 'schuldet',
  even: 'quitt',
  invalidAmount: 'Gib einen Betrag wie 12,50 ein',
  pickMembers: 'Wähle mindestens eine Person',
  editExpense: 'Ausgabe bearbeiten',
  edit: 'Bearbeiten',
  cancel: 'Abbrechen',
  splitMode: 'Wie aufteilen',
  'split.equal': 'Gleichmäßig',
  'split.shares': 'Nach Anteilen',
  'split.exact': 'Genaue Beträge',
  invalidShares: 'Anteile müssen ganze Zahlen sein',
  exactMismatch: 'Die Beträge müssen zusammen den Gesamtbetrag ergeben',
  remaining: 'Noch {amount} zu verteilen',
  exportCsv: 'CSV exportieren',
  chores: 'Putzplan diese Woche',
  noChores: 'Noch keine Aufgaben. Füge eine hinzu, sie rotiert jede Woche durch alle.',
  choreName: 'Aufgabe, z. B. Küche',
  addChore: 'Aufgabe hinzufügen',
  doneByName: 'Erledigt von {name}',
  next: 'Als Nächstes',
  remove: 'Entfernen',
  live: 'Live',
  offline: 'Offline',
  waitingToSync: 'auf diesem Handy gespeichert, wird synchronisiert, sobald du online bist',
  syncRejected: '{count} Offline-Ausgabe(n) konnten nicht gespeichert werden',
  youAreOffline:
    'Du bist offline. Änderungen werden auf diesem Handy gespeichert und später synchronisiert.',
  language: 'Sprache',
  close: 'Schließen',
  youGetBack: 'Du bekommst zurück',
  youOwe: 'Du schuldest',
  youAreEven: 'Du bist quitt',
  windowHint: 'Dunkles Fenster: Hier schuldet jemand noch Geld.',
  allLightsOn: 'Alles ausgeglichen, überall brennt Licht.',
  spentIn: 'Ausgegeben im {month}',
  loading: 'Wird geladen',
  'category.groceries': 'Lebensmittel',
  'category.household': 'Haushalt',
  'category.rent': 'Miete',
  'category.utilities': 'Nebenkosten',
  'category.internet': 'Internet',
  'category.other': 'Sonstiges',
  'error.invalid_credentials': 'E-Mail oder Passwort falsch',
  'error.conflict': 'Es gibt bereits ein Konto mit dieser E-Mail',
  'error.generic': 'Etwas ist schiefgelaufen. Bitte versuche es erneut.',
};

export const messages: Record<Locale, Record<MessageKey, string>> = { en, de };
export const intlLocale: Record<Locale, string> = { en: 'en-GB', de: 'de-DE' };

export function translate(
  locale: Locale,
  key: MessageKey,
  vars: Record<string, string> = {},
): string {
  return messages[locale][key].replace(
    /\{(\w+)\}/g,
    (_, name: string) => vars[name] ?? `{${name}}`,
  );
}

interface I18n {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, vars?: Record<string, string>) => string;
}

const I18nContext = createContext<I18n | null>(null);

function initialLocale(): Locale {
  const stored = localStorage.getItem('locale');
  if (stored === 'en' || stored === 'de') return stored;
  return navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en';
}

export function I18nProvider({
  children,
  locale: fixed,
}: {
  children: ReactNode;
  locale?: Locale;
}) {
  const [locale, setLocaleState] = useState<Locale>(() => fixed ?? initialLocale());
  const setLocale = useCallback((next: Locale) => {
    localStorage.setItem('locale', next);
    document.documentElement.lang = next;
    setLocaleState(next);
  }, []);
  const value = useMemo<I18n>(
    () => ({ locale, setLocale, t: (key, vars) => translate(locale, key, vars) }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
