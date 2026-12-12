// One task = one row in the sheet / CSV
export interface SimpleTaskRow {
  id: string;
  date: string; // YYYY-MM-DD (Column 1 in Sheet)
  done: boolean; // Checkbox TRUE/FALSE (Column 2 in Sheet)
  tag?: string; // Category tag e.g. Work, Household, Shopping, Utility (Column 3 in Sheet)
  text: string; // Task name + optional detail / meeting link (Column 4 in Sheet)
  order: number;
  repeatId?: string; // Same id on every copy of a monthly repeating task
  repeatIndex?: number; // 1, 2, 3... which copy of the repeat this is
  repeatTotal?: number; // how many copies were created
  repeatEvery?: number; // months between copies: 0 = every day, 1 = monthly, 3 = every 3 months, 12 = yearly
  repeatEnded?: boolean; // set when a daily repeat is stopped, so it stops rolling forward
  created?: number; // when it was added (ms), for "Sort: Newest added"
  note?: string; // what happened, e.g. "Client replied: not needed" (shown in Report)
}

export type SortMode = 'manual' | 'tag' | 'open';
