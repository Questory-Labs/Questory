"use client";

import { useState } from "react";
import { useAction } from "@questorylabs/qhttp/react";
import { useEnterpriseEnabled } from "@/hooks/useEnterpriseEnabled";
import { parseApiError } from "@/lib/auth-api";
import { browserTimeZone } from "@/lib/dates";
import { createGoal, deleteGoal } from "@/lib/goals";
import { goalFrom, type GoalSource } from "@/lib/social";

const keyOf = (source: Pick<GoalSource, "domain" | "ref">) => `${source.domain}:${source.ref}`;

export const useSocialGoal = () => {
  const { enabled } = useEnterpriseEnabled();
  const [goals, setGoals] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const toggle = useAction({
    run: async (source: GoalSource) => {
      const existing = goals[keyOf(source)];
      if (!existing) return (await createGoal(goalFrom(source, browserTimeZone()))).id;
      await deleteGoal(existing);
      return "";
    },
    touches: [["goals"]],
    onSuccess: (id, source) => {
      setError(null);
      setGoals((current) => ({ ...current, [keyOf(source)]: id }));
    },
    onError: (err) => setError(parseApiError(err).message),
  });
  return {
    enabled,
    error,
    busy: toggle.busy,
    isSet: (source: Pick<GoalSource, "domain" | "ref">) => Boolean(goals[keyOf(source)]),
    toggle: (source: GoalSource) => toggle.submit(source),
  };
};

export type SocialGoalState = ReturnType<typeof useSocialGoal>;
