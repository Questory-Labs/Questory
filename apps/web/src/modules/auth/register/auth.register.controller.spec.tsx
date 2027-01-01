import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";

const replace = vi.hoisted(() => vi.fn());
const query = vi.hoisted(() => ({ next: null as string | null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => ({ get: () => query.next }),
}));
vi.mock("@/hooks/useUser", () => ({ useUser: () => ({ isAuthenticated: true }) }));
vi.mock("@/lib/auth-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth-api")>()),
  fetchSignupStatus: vi.fn(async () => ({ open: true })),
  fetchRegisterChallenge: vi.fn(async () => null),
}));

import { renderWithStore } from "@/test/mock-api";
import { RegisterController } from "./auth.register.controller";

const View = () => null;

describe("RegisterController", () => {
  afterEach(() => {
    cleanup();
    replace.mockClear();
  });

  it.each([
    ["/u/7KM4XQ2WRT", "/u/7KM4XQ2WRT"],
    [null, "/dashboard"],
    ["https://evil.example", "/dashboard"],
  ])("sends a signed-in visitor with next=%s to %s", async (next, target) => {
    query.next = next;
    renderWithStore(
      <RegisterController>
        <View />
      </RegisterController>,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith(target));
  });
});
