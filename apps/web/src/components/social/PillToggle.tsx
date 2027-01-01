"use client";

export const PillToggle = <T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-1">
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        aria-pressed={option.value === value}
        onClick={() => onChange(option.value)}
        className={`min-h-11 rounded-full px-4 text-sm transition-colors ${
          option.value === value
            ? "bg-white/[0.12] text-white"
            : "text-[var(--muted)] hover:text-[var(--ink)]"
        }`}
      >
        {option.label}
      </button>
    ))}
  </div>
);
