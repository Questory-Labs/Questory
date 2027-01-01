import type { UseResourceResult } from "@questorylabs/qhttp/react";
import type { PrivacySettings, PrivacyUpdate } from "@questorylabs/shared";

export type PrivacyState = {
  settings: UseResourceResult<PrivacySettings>;
  update: (patch: PrivacyUpdate) => void;
  saving: boolean;
  error: string | null;
  resend: () => void;
  resending: boolean;
  resent: boolean;
};
