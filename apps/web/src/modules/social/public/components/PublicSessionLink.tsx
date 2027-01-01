"use client";

import Link from "next/link";
import { useUser } from "@/hooks/useUser";

export const PublicSessionLink = ({ code }: { code?: string }) => {
  const { authReady, isAuthenticated } = useUser();
  if (!authReady) return <span className="min-h-11" />;
  const next = code ? `?next=${encodeURIComponent(`/u/${code}`)}` : "";
  return (
    <Link
      href={isAuthenticated ? "/dashboard" : `/login${next}`}
      className="inline-flex min-h-11 items-center text-sm font-medium !text-[var(--muted)] transition-colors hover:!text-[var(--ink)]"
    >
      {isAuthenticated ? "Open Questory" : "Sign in"}
    </Link>
  );
};
