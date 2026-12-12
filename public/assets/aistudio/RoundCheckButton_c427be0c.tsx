import { Check } from 'lucide-react';

interface RoundCheckButtonProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
  variant?: 'done' | 'select';
  colorVar?: string;
  compact?: boolean;
  title?: string;
}

/** Clean Google-Tasks-style hollow circle (used across both phone and laptop). */
export function RoundCheckButton({
  checked,
  onToggle,
  label,
  variant = 'done',
  colorVar,
  compact = false,
  title,
}: RoundCheckButtonProps) {
  const activeBg = variant === 'select' ? 'var(--pri-bg)' : 'var(--ok)';
  const activeText = variant === 'select' ? 'var(--pri-fg)' : '#ffffff';
  const idleBorder = colorVar ? `color-mix(in srgb, var(${colorVar}) 60%, var(--mut))` : undefined;

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      title={title}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={
        compact
          ? 'w-6 h-6 -ml-0.5 mt-0.5 flex items-center justify-center shrink-0 cursor-pointer rounded-full hover:bg-[var(--fg)]/8 transition-colors duration-500 ease-in-out'
          : 'min-w-[44px] min-h-[44px] -ml-2 -my-2 flex items-center justify-center shrink-0 cursor-pointer'
      }
    >
      <span
        style={
          checked
            ? { backgroundColor: activeBg, borderColor: activeBg, color: activeText }
            : idleBorder
            ? { borderColor: idleBorder }
            : undefined
        }
        className={`${compact ? 'w-[18px] h-[18px]' : 'w-5 h-5'} rounded-full border-[1.75px] flex items-center justify-center transition-all duration-500 ease-in-out ${
          checked ? 'scale-105' : 'border-[var(--mut)]/65 bg-transparent hover:border-[var(--ok)]'
        }`}
      >
        {checked && <Check className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} strokeWidth={3} />}
      </span>
    </button>
  );
}
