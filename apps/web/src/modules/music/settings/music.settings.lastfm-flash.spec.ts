import { describe, expect, it } from "vitest";
import { scrobblerFlashFromParams } from "./music.settings.utils";

const flash = (query: string) => scrobblerFlashFromParams(new URLSearchParams(query));

describe("scrobblerFlashFromParams", () => {
  it("returns null without a scrobbler result", () => {
    expect(flash("")).toBeNull();
    expect(flash("lastfm=other&reason=denied")).toBeNull();
    expect(flash("scrobbler=other&provider=librefm")).toBeNull();
  });

  it("keeps the legacy Last.fm params working", () => {
    expect(flash("lastfm=connected")).toEqual({ ok: true, text: "Last.fm connected." });
    expect(flash("lastfm=error")).toEqual({ ok: false, text: "Could not connect Last.fm." });
  });

  it("names the provider from the generic params", () => {
    expect(flash("scrobbler=connected&provider=librefm")).toEqual({
      ok: true,
      text: "Libre.fm connected.",
    });
    expect(flash("scrobbler=error&provider=lastfm_custom&reason=missing_token")).toEqual({
      ok: false,
      text: "Could not connect Custom Last.fm-compatible: the provider returned no token.",
    });
  });

  it("does not echo an unknown provider or reason from the URL", () => {
    expect(flash("scrobbler=error&provider=evil.example&reason=Send+your+password")).toEqual({
      ok: false,
      text: "Could not connect scrobbler.",
    });
  });

  it("maps known reasons to fixed text", () => {
    expect(flash("lastfm=error&reason=callback_failed")?.text).toBe(
      "Could not connect Last.fm: the provider callback failed.",
    );
    expect(flash("lastfm=error&reason=invalid_state")?.text).toBe(
      "Could not connect Last.fm: the sign-in link is invalid or expired.",
    );
  });

  it("does not let a reason of connected report success", () => {
    expect(flash("lastfm=error&reason=connected")).toEqual({
      ok: false,
      text: "Could not connect Last.fm.",
    });
  });
});
