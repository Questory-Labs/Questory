"use client";

import { Button, EmptyState } from "@questorylabs/ui";

export const LoadError = ({ title, onRetry }: { title: string; onRetry: () => void }) => (
  <EmptyState
    title={<span className="text-[var(--danger)]">{title}</span>}
    description={
      <Button size="sm" variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    }
  />
);
