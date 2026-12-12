// Tag colours: preset tags get fixed colours, custom tags get one picked from their name
export const PRESET_TAGS: Array<{ name: string; colorVar: string }> = [
  { name: 'Work', colorVar: '--c1' },
  { name: 'Household', colorVar: '--c2' },
  { name: 'Shopping', colorVar: '--c3' },
  { name: 'Utility', colorVar: '--c5' },
  { name: 'Personal', colorVar: '--c4' },
  { name: 'Urgent', colorVar: '--c6' },
];

export const EXTRA_COLOR_VARS = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6'] as const;

export function getTagColorVar(tag?: string): string {
  const clean = (tag || '').trim();
  if (!clean) return '--c8';
  const preset = PRESET_TAGS.find((t) => t.name.toLowerCase() === clean.toLowerCase());
  if (preset) return preset.colorVar;
  let sum = 0;
  for (let i = 0; i < clean.length; i++) {
    sum += clean.charCodeAt(i);
  }
  return EXTRA_COLOR_VARS[sum % EXTRA_COLOR_VARS.length];
}

/** Regular cards stay calm & neutral; only Pinned open cards receive a subtle highlight tint. */
export function getTagCardStyle(
  tag?: string,
  done?: boolean,
  pinned?: boolean
): { backgroundColor: string; borderColor: string } | undefined {
  if (!pinned || done) return undefined;
  const cVar = tag?.trim() ? getTagColorVar(tag) : '--c1';
  return {
    backgroundColor: `color-mix(in srgb, var(${cVar}) 7%, var(--bg))`,
    borderColor: `color-mix(in srgb, var(${cVar}) 32%, var(--line))`,
  };
}
