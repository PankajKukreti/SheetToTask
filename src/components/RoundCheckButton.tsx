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
      className={`relative flex items-center justify-center shrink-0 cursor-pointer rounded-full hover:bg-[var(--fg)]/8 transition-colors duration-500 ease-in-out ${
        compact
          ? 'w-5 h-5 mt-[1px] before:content-[""] before:absolute before:-inset-1.5'
          : 'w-5 h-5 mt-[2px] before:content-[""] before:absolute before:-inset-2.5'
      }`}
    >
      <span
        style={
          checked
            ? { backgroundColor: activeBg, borderColor: activeBg, color: activeText }
            : idleBorder
            ? { borderColor: idleBorder }
            : undefined
        }
        className={`${
          compact ? 'w-[15px] h-[15px]' : 'w-4 h-4'
        } rounded-full border-[1.5px] flex items-center justify-center transition-all duration-500 ease-in-out ${
          checked ? 'scale-105' : 'border-[var(--mut)]/65 bg-transparent hover:border-[var(--ok)]'
        }`}
      >
        {checked && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
      </span>
    </button>
  );
}
