"use client";

import type { ScrobblerMode } from "@questorylabs/shared";
import { Button } from "@/components/ui";
import { SCROBBLER_MODE_OPTIONS } from "../music.settings.constants";

export const ScrobblerModePicker = ({
  value,
  onChange,
  disabled = false,
}: {
  value: ScrobblerMode;
  onChange: (mode: ScrobblerMode) => void;
  disabled?: boolean;
}) => {
  const current = SCROBBLER_MODE_OPTIONS.find((option) => option.value === value);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Scrobbler mode">
        {SCROBBLER_MODE_OPTIONS.map((option) => (
          <Button
            key={option.value}
            type="button"
            variant={option.value === value ? "primary" : "ghost"}
            aria-pressed={option.value === value}
            disabled={disabled}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {current ? <p className="text-xs text-[var(--muted)]">{current.hint}</p> : null}
    </div>
  );
};
