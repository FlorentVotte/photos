import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockIsAuthenticated } = vi.hoisted(() => ({ mockIsAuthenticated: vi.fn() }));

vi.mock("@/lib/auth", () => ({ isAuthenticated: () => mockIsAuthenticated() }));

import AdminLayout from "./layout";

describe("AdminLayout", () => {
  beforeEach(() => vi.clearAllMocks());

  it("redirects to login on its own when there is no valid session", async () => {
    mockIsAuthenticated.mockResolvedValue(false);

    // redirect() signals by throwing an error that carries its target.
    await expect(AdminLayout({ children: "admin" })).rejects.toMatchObject({
      digest: expect.stringContaining("/login?redirect=/admin"),
    });
  });

  it("renders the page for a valid session", async () => {
    mockIsAuthenticated.mockResolvedValue(true);

    await expect(AdminLayout({ children: "admin" })).resolves.toBe("admin");
  });
});
