import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { normalizeFriendCode } from "@questorylabs/shared";
import { loadSharedProfile } from "@/modules/social/public/social.public.api";
import { PublicProfileView } from "@/modules/social/public/social.public.view";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

const loadProfile = cache(loadSharedProfile);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const profile = await loadProfile(code).catch(() => null);
  const robots = { index: false, follow: false };
  if (!profile) return { title: "Link not working - Questory", robots };
  const title = `${profile.name} on Questory`;
  const description = `Add ${profile.name} as a friend on Questory.`;
  return {
    title,
    description,
    robots,
    alternates: { canonical: null },
    openGraph: { title, description, type: "profile", siteName: "Questory" },
    twitter: { card: "summary", title, description },
  };
}

export default async function FriendLinkPage({ params }: Props) {
  const { code: rawCode } = await params;
  const code = normalizeFriendCode(rawCode);
  const profile = code ? await loadProfile(rawCode) : null;
  if (!code || !profile) notFound();
  return <PublicProfileView code={code} profile={profile} />;
}
