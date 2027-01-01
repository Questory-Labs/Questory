import type { AuthChallenge } from "@/lib/auth-api";
import type { Dispatch, FormEvent, SetStateAction } from "react";

export type LoginViewProps = {
  error: string | null;
  setError: Dispatch<SetStateAction<string | null>>;
  pending: boolean;
  credentialError?: boolean;
  lockSecondsLeft?: number;
  challenge: AuthChallenge | null;
  challengeLoading: boolean;
  refreshChallenge: () => Promise<AuthChallenge | null>;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void | Promise<void>;
  showDemo?: boolean;
  demoPending?: boolean;
  demoError?: string | null;
  startDemo?: () => void;
  registerHref?: string;
};
