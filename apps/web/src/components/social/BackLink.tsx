import Link from "next/link";

export const BackLink = ({ href, children }: { href: string; children: string }) => (
  <Link
    href={href}
    className="inline-flex min-h-11 items-center text-sm font-medium !text-[var(--muted)] transition-colors hover:!text-[var(--ink)]"
  >
    {children}
  </Link>
);
