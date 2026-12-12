import type { SimpleTaskRow } from '../types';
import { TODAY, addDays, addMonthsKeepDay } from '../lib/dates';

// Sample tasks shown on first visit. Dates are relative to today so the demo always looks fresh.
// Every sample id starts with "s-" so the app can offer "Clear sample tasks".

const day = (offset: number) => addDays(TODAY, offset);

const rows: Array<Omit<SimpleTaskRow, 'order'>> = [
  { id: 's-1', date: day(-1), done: false, tag: 'Household', text: 'Call plumber to check kitchen sink tap' },
  { id: 's-2', date: day(0), done: false, tag: 'Work', text: 'Client kickoff call at 4:00 PM\nhttps://meet.google.com/abc-mnop-xyz' },
  { id: 's-3', date: day(0), done: false, tag: 'Work', text: 'Send revised leaflet PDF + print estimate\nCheck A4 bleed margins before export' },
  { id: 's-4', date: day(0), done: false, tag: 'Shopping', text: 'Printer paper, ink cartridges & coffee beans' },
  { id: 's-5', date: day(0), done: true, tag: 'Personal', text: 'Morning walk — 30 minutes' },
  { id: 's-6', date: day(1), done: false, tag: 'Work', text: 'Design review\nhttps://meet.google.com/def-qrst-uvw\nPrepare 3 cover options' },
  { id: 's-7', date: day(1), done: false, tag: 'Household', text: 'Drop winter jackets for dry cleaning' },
  { id: 's-8', date: day(2), done: false, tag: 'Shopping', text: 'Weekly vegetables, fruits & pantry groceries' },
  { id: 's-9', date: day(2), done: true, tag: 'Utility', text: 'Back up phone photos to Drive' },
  { id: 's-10', date: day(4), done: false, tag: 'Urgent', text: 'Renew vehicle insurance' },
];

// A monthly repeating bill (12 months), to show the ↻ repeat badge
const bill = Array.from({ length: 12 }, (_, i) => ({
  id: `s-bill-${i + 1}`,
  date: addMonthsKeepDay(day(3), i),
  done: false,
  tag: 'Utility',
  text: 'Pay electricity & internet bill',
  repeatId: 's-r-bill',
  repeatIndex: i + 1,
  repeatTotal: 12,
  repeatEvery: 1,
}));

// Every sample title starts with "Sample · " so it's clear it's an example
export const SAMPLE_TASKS: SimpleTaskRow[] = [...rows, ...bill].map((t) => ({
  ...t,
  text: 'Sample · ' + t.text,
  order: [...rows, ...bill].filter((o) => o.date === t.date).indexOf(t) + 1,
}));
