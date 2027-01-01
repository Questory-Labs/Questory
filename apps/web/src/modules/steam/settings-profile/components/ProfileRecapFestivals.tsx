"use client";

import {
  FESTIVAL_LABELS,
  FESTIVALS,
  type Festival,
  type RecapSettings,
} from "@questorylabs/shared";

const countryName = (code: string): string => {
  try {
    return new Intl.DisplayNames("en", { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
};

const hintFor = ({ festivalsFromCountry, country }: RecapSettings): string => {
  if (!festivalsFromCountry) return "Your own picks.";
  return country
    ? `Picked for ${countryName(country)}. Change any of them.`
    : "All of them, because your account has no country. Change any of them.";
};

export const ProfileRecapFestivals = ({
  settings,
  busy,
  onChange,
}: {
  settings: RecapSettings;
  busy: boolean;
  onChange: (festivals: Festival[] | null) => void;
}) => {
  const toggle = (id: Festival) =>
    onChange(
      FESTIVALS.filter((other) => settings.festivals.includes(other) !== (other === id)),
    );
  return (
    <div className="mt-5">
      <p id="profile-festivals-label" className="font-normal">
        Festivals in your recap emails
      </p>
      <p className="text-sm text-[var(--muted)]">{hintFor(settings)}</p>
      <div
        role="group"
        aria-labelledby="profile-festivals-label"
        className="mt-2.5 flex flex-wrap gap-1.5"
      >
        {FESTIVALS.map((id) => {
          const shown = settings.festivals.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={shown}
              disabled={busy}
              onClick={() => toggle(id)}
              className={`min-h-11 rounded-full border px-4 text-sm transition-colors disabled:opacity-60 ${
                shown
                  ? "border-white/[0.12] bg-white/[0.12] text-white"
                  : "border-white/[0.08] text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {FESTIVAL_LABELS[id]}
            </button>
          );
        })}
      </div>
      {settings.festivalsFromCountry ? null : (
        <button
          type="button"
          disabled={busy}
          onClick={() => onChange(null)}
          className="mt-2.5 min-h-11 text-sm text-[var(--muted)] underline hover:text-[var(--ink)]"
        >
          Use my country&apos;s list
        </button>
      )}
    </div>
  );
};
