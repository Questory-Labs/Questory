import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "./clipboard";

describe("copyText", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reports whether the browser allowed the copy", async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("no"));
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await copyText("abc")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("abc");
    expect(await copyText("abc")).toBe(false);
  });

  it("fails cleanly without a clipboard", async () => {
    vi.stubGlobal("navigator", {});
    expect(await copyText("abc")).toBe(false);
  });
});
