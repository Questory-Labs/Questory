"use client";

import { useId } from "react";
import {
  PRIVACY_AUDIENCES,
  PRIVACY_SECTIONS,
  type PrivacyAudience,
  type PrivacyAudiences,
  type PrivacySection,
} from "@questorylabs/shared";
import { AUDIENCE_LABEL, SECTION_LABEL } from "../social.privacy.constants";

const gridClass =
  "grid grid-cols-[minmax(0,1fr)_repeat(3,62px)] items-center sm:grid-cols-[minmax(0,1fr)_repeat(3,104px)]";

export const AudienceTable = ({
  audiences,
  disabled,
  onChange,
}: {
  audiences: PrivacyAudiences;
  disabled: boolean;
  onChange: (section: PrivacySection, audience: PrivacyAudience) => void;
}) => {
  const baseId = useId();
  return (
    <div>
      <div className={`${gridClass} pb-2`} aria-hidden="true">
        <span />
        {PRIVACY_AUDIENCES.map((audience) => (
          <span
            key={audience}
            className="text-center text-sm leading-tight text-[var(--muted)]"
          >
            {AUDIENCE_LABEL[audience]}
          </span>
        ))}
      </div>
      {PRIVACY_SECTIONS.map((section) => {
        const { name, color } = SECTION_LABEL[section];
        return (
          <div
            key={section}
            role="radiogroup"
            aria-label={name}
            className={`${gridClass} min-h-[58px] border-t border-white/[0.06]`}
          >
            <p className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-[9px] w-[9px] flex-none rounded-full"
                style={{ background: color }}
              />
              {name}
            </p>
            {PRIVACY_AUDIENCES.map((audience) => (
              <label key={audience} className="grid h-12 cursor-pointer place-items-center">
                <input
                  type="radio"
                  name={`${baseId}-${section}`}
                  value={audience}
                  checked={audiences[section] === audience}
                  disabled={disabled}
                  aria-label={`${name}: ${AUDIENCE_LABEL[audience]}`}
                  onChange={() => onChange(section, audience)}
                  className="h-[22px] w-[22px] cursor-pointer appearance-none rounded-full border-[1.5px] border-[#6d6d73] transition-[border-width,border-color] duration-200 checked:border-[7px] checked:border-[var(--ink)]"
                />
              </label>
            ))}
          </div>
        );
      })}
    </div>
  );
};
