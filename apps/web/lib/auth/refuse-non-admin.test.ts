import { beforeEach, describe, expect, it, vi } from "vitest";

const { lookUpCurrentUser } = vi.hoisted(() => ({
  lookUpCurrentUser: vi.fn(),
}));
vi.mock("@/lib/auth/current-user", () => ({ lookUpCurrentUser }));

import { refuseNonAdmin } from "./refuse-non-admin";

describe("refuseNonAdmin", () => {
  beforeEach(() => lookUpCurrentUser.mockReset());

  it.each([
    ["a signed-out visitor", null, 401],
    ["a signed-in reader", { id: 2, admin: false }, 403],
    ["anyone while the sign-in cannot be checked", "unavailable", 503],
  ])("refuses %s with an empty answer", async (_, user, status) => {
    lookUpCurrentUser.mockResolvedValue(user);

    const refusal = await refuseNonAdmin();

    expect(refusal?.status).toBe(status);
    expect(await refusal?.text()).toBe("");
  });

  it("lets the admin through", async () => {
    lookUpCurrentUser.mockResolvedValue({ id: 1, admin: true });

    await expect(refuseNonAdmin()).resolves.toBeNull();
  });
});
