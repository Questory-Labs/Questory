"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Button, buttonVariants, ResourceStatus, SkeletonListRows, Switch } from "@questorylabs/ui";
import {
  ACCOUNT_EMAIL_TYPES,
  type AccountEmailSettings,
  type AccountEmailType,
} from "@questorylabs/shared";
import { LoadError } from "@/components/social/LoadError";
import { ProfileSection } from "@/modules/steam/settings-profile/components/ProfileSection";
import { AudienceTable } from "./components/AudienceTable";
import {
  DISCOVERY_SWITCHES,
  EMAIL_LABEL,
  EMAIL_UNAVAILABLE,
} from "./social.privacy.constants";
import type { PrivacyState } from "./social.privacy.types";

const Group = ({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) => (
  <section aria-label={title} className="mt-6 border-t border-white/[0.08] pt-5">
    <h3 className="text-base">{title}</h3>
    <p className="mt-0.5 mb-3 text-sm text-[var(--muted)]">{hint}</p>
    {children}
  </section>
);

const SwitchRow = ({
  name,
  hint,
  on,
  disabled,
  onToggle,
}: {
  name: string;
  hint: string;
  on: boolean;
  disabled: boolean;
  onToggle: () => void;
}) => (
  <div className="flex items-center justify-between gap-4 py-2.5">
    <div>
      <p>{name}</p>
      <p className="text-sm text-[var(--muted)]">{hint}</p>
    </div>
    <Switch on={on} disabled={disabled} aria-label={name} onToggle={onToggle} />
  </div>
);

const emailHint = (email: AccountEmailSettings): string => {
  if (email.unavailable) return EMAIL_UNAVAILABLE[email.unavailable];
  return `Sent to ${email.address}.${email.types.length ? "" : " All off until you choose."}`;
};

const ConfirmNotice = ({ state, error }: { state: PrivacyState; error: string | null }) => (
  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[18px] border border-[var(--warm)]/35 bg-[var(--warm)]/[0.08] px-[18px] py-3.5">
    <p className="flex-[1_1_220px] text-sm">
      {error
        ? "We couldn't send the confirmation email. Nothing is sent until you confirm."
        : "Nothing is sent until you open the link in the email we just sent you."}
    </p>
    <Button
      className="min-h-11"
      variant="secondary"
      disabled={state.resending}
      onClick={state.resend}
    >
      {state.resending ? "Sending…" : state.resent ? "Sent again" : "Resend link"}
    </Button>
  </div>
);

export const PrivacySettingsSection = ({
  state,
  showGoals,
  index,
}: {
  state: PrivacyState;
  showGoals: boolean;
  index: number;
}) => {
  const { settings, saving, update } = state;
  const value = settings.value;

  const toggleEmail = (type: AccountEmailType) => {
    if (!value) return;
    const { types } = value.email;
    update({
      emailTypes: types.includes(type)
        ? types.filter((current) => current !== type)
        : [...types, type],
    });
  };

  return (
    <ProfileSection
      id="profile-privacy"
      index={index}
      title="Privacy"
      description="Who sees what. Applies to your profile, comparing, catching up and the links you share. Only me also switches off rewind and badge links for that section."
      className="scroll-mt-20"
    >
      <ResourceStatus
        failed={settings.failed && !value}
        empty={settings.empty}
        loading={<SkeletonListRows className="mt-4" count={4} />}
        error={
          <div className="mt-4">
            <LoadError
              title="Could not load your privacy settings."
              onRetry={() => void settings.reload()}
            />
          </div>
        }
      >
        {value ? (
          <>
            {state.error ? (
              <p role="alert" className="mt-3 text-sm text-[var(--danger)]">
                {state.error}
              </p>
            ) : null}
            <div className="mt-5">
              <AudienceTable
                audiences={value.audiences}
                disabled={saving}
                onChange={(section, audience) => update({ audiences: { [section]: audience } })}
              />
            </div>
            <p className="mt-3.5 text-sm text-[var(--muted)]">
              Prices and hidden games never show to anyone. A Steam library that&apos;s public on
              Steam can still be compared by your Steam friends.
            </p>
            <Link
              href="/settings/profile/preview"
              className={`${buttonVariants({ variant: "secondary" })} mt-4 min-h-11`}
            >
              See your profile as others do
            </Link>

            <Group title="Being found" hint="How people get to you.">
              {DISCOVERY_SWITCHES.map(({ key, name, hint }) => (
                <SwitchRow
                  key={key}
                  name={name}
                  hint={hint}
                  on={value[key]}
                  disabled={saving}
                  onToggle={() => update({ [key]: !value[key] })}
                />
              ))}
            </Group>

            <Group title="Emails" hint={emailHint(value.email)}>
              {!value.email.unavailable && value.email.types.length && !value.email.confirmed ? (
                <ConfirmNotice state={state} error={value.email.error} />
              ) : null}
              {ACCOUNT_EMAIL_TYPES.filter(
                (type) => type !== "goal-completed" || showGoals,
              ).map((type) => (
                <SwitchRow
                  key={type}
                  {...EMAIL_LABEL[type]}
                  on={value.email.types.includes(type)}
                  disabled={saving || Boolean(value.email.unavailable)}
                  onToggle={() => toggleEmail(type)}
                />
              ))}
            </Group>
          </>
        ) : null}
      </ResourceStatus>
    </ProfileSection>
  );
};
