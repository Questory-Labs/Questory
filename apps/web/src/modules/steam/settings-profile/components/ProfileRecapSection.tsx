"use client";

import { Switch } from "@questorylabs/ui";
import type { ProfileRecap } from "../steam.settings-profile.types";
import { ProfileRecapFestivals } from "./ProfileRecapFestivals";
import { ProfileSection } from "./ProfileSection";

export const ProfileRecapSection = ({ recap }: { recap: ProfileRecap }) => {
  const value = recap.settings.value;
  const on = Boolean(value?.monthly);
  const disabled = !value || value.global || recap.save.busy;
  return (
    <ProfileSection id="profile-notifications" index={4} title="Notifications">
      <div className="mt-3.5 flex items-center gap-4">
        <div className="flex-1">
          <p id="profile-recap-label" className="font-normal">
            Monthly recap
          </p>
          <p className="text-sm text-[var(--muted)]">
            On the 1st, get a notification with last month&apos;s rewind for each area you used.
          </p>
        </div>
        <Switch
          on={on}
          aria-labelledby="profile-recap-label"
          disabled={disabled}
          onToggle={() => recap.save.submit({ monthly: !on })}
        />
      </div>
      {recap.settings.failed ? (
        <p className="mt-2 text-sm text-[var(--danger)]">Could not load recap settings.</p>
      ) : null}
      {value?.global ? (
        <p className="mt-2 text-xs text-[var(--faint)]">Enabled for everyone by your admin.</p>
      ) : null}
      {value && on ? (
        <ProfileRecapFestivals
          settings={value}
          busy={recap.save.busy}
          onChange={(festivals) => recap.save.submit({ festivals })}
        />
      ) : null}
      {recap.error ? (
        <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
          {recap.error}
        </p>
      ) : null}
    </ProfileSection>
  );
};
