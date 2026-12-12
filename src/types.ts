// One task = one row in the sheet / CSV
export interface SimpleTaskRow {
  id: string;
  date: string; // YYYY-MM-DD (Column 1 in Sheet)
  done: boolean; // Checkbox TRUE/FALSE (Column 2 in Sheet)
  tag?: string; // Category tag e.g. Work, Household, Shopping, Utility (Column 3 in Sheet)
  text: string; // Task name + optional detail / meeting link (Column 4 in Sheet)
  order: number;
  repeatId?: string; // Same id on every copy of a monthly repeating task
  repeatIndex?: number; // 1, 2, 3... which month of the repeat this copy is
  repeatTotal?: number; // 3, 6 or 12 months
}

export type SortMode = 'manual' | 'tag' | 'open';
