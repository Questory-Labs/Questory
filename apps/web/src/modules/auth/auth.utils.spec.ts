import { describe, expect, it } from "vitest";
import { safeNextPath, withNextPath } from "./auth.utils";

describe("auth.utils", () => {
  it("keeps safe next paths and falls back to the dashboard", () => {
    expect(safeNextPath(null)).toBe("/dashboard");
    expect(safeNextPath("/library")).toBe("/library");
    expect(safeNextPath("/u/7KM4XQ2WRT")).toBe("/u/7KM4XQ2WRT");
    expect(safeNextPath("https://evil.example")).toBe("/dashboard");
    expect(safeNextPath("//evil.example")).toBe("/dashboard");
  });

  it("rejects control characters that browsers strip from addresses", () => {
    expect(safeNextPath("/\t/evil.example")).toBe("/dashboard");
    expect(safeNextPath("/%09/evil.example")).toBe("/dashboard");
    expect(safeNextPath("/\n/evil.example")).toBe("/dashboard");
  });

  it("carries the next path only when there is one", () => {
    expect(withNextPath("/register", "/dashboard")).toBe("/register");
    expect(withNextPath("/register", "/u/7KM4XQ2WRT")).toBe(
      "/register?next=%2Fu%2F7KM4XQ2WRT",
    );
  });
});
