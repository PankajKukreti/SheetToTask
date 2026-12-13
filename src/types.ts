export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

// One row in the sheet = one task (or one imported line). Keep it flat so it matches CSV.
export interface SimpleTaskRow {
  id: string;
  date: string; // YYYY-MM-DD (Column 1 in Sheet)
  done: boolean; // Checkbox TRUE/FALSE (Column 2 in Sheet)
  tag?: string; // Category tag e.g. Work, Household, Shopping, Utility (Column 3 in Sheet)
  text: string; // Task name + optional legacy detail / meeting link (Column 4 in Sheet)
  order: number;
  repeatId?: string; // Same id on every copy of a repeating task
  repeatIndex?: number; // 1, 2, 3... which copy of the repeat this is
  repeatTotal?: number; // how many copies were created
  repeatEvery?: number; // 0 = every day, 7 = every week, 1 = monthly, 3 = every 3 months, 12 = yearly
  repeatEnded?: boolean; // set when a daily repeat is stopped, so it stops rolling forward
  created?: number; // when it was added (ms), for "Sort: Newest added"
  checklist?: ChecklistItem[]; // Google Keep style multi-item checklist inside the task
  note?: string; // what happened or extra details/links (shown on card and in Report)
  pinned?: boolean; // pinned tasks stay at the top of their day (Google Keep style)
  photo?: string; // compressed image data URL attached to this task (stored locally on device)
  link?: string; // saved quick link URL (http/https)
  linkPreview?: {
    title?: string;
    image?: string;
    site?: string;
  };
}

export type SortMode = 'manual' | 'tag' | 'open';

export const APP_VERSION = 'v53';
