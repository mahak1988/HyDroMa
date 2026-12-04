import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@eco-nojin/i18n";
import { ThemeProvider } from "@eco-nojin/frontend-core/theme";
import { ToastProvider } from "@eco-nojin/ui";
import { MemoryRouter } from "react-router-dom";

/**
 * Regression witness for the session-aware portal header (EN-PROD-001).
 *
 * Defect: PortalLayout rendered the "Sign in" link unconditionally — a user
 * with a valid session cookie still saw "Sign in" after registration, reload
 * included (live-verified via browser E2E before the fix).
 *
 * These rows pin the corrected contract:
 *  - unauthenticated session  -> header links to /login ("Sign in")
 *  - authenticated session    -> header links to /profile with the user name
 *    (data-driven label, no new locale key), and no /login link remains.
 */

const { sessionRef } = vi.hoisted(() => ({
  sessionRef: { current: null as null | { status: string; user: { id: string; email: string; name: string; status: string } | null } },
}));

vi.mock("@eco-nojin/auth-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@eco-nojin/auth-client")>();
  return {
    ...actual,
    useRealSession: () => {
      const current = sessionRef.current;
      return {
        status: current?.status ?? "loading",
        user: current?.user ?? null,
        memberships: [],
        activeOrganizationId: null,
        activeOrganization: null,
        role: null,
        api: {} as never,
        refresh: async () => undefined,
        login: async () => undefined,
        register: async () => undefined,
        acceptInvite: async () => undefined,
        logout: async () => undefined,
        setActiveOrganization: () => undefined,
      };
    },
  };
});

// Import AFTER the vi.mock registration (same ordering rule as Hooks.test.tsx).
import { PortalLayout } from "../../../src/public/app/PortalLayout";

function renderPortal(): void {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <I18nProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={["/"]}>
              <PortalLayout />
            </MemoryRouter>
          </ToastProvider>
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

function setSession(status: string, user: { id: string; email: string; name: string; status: string } | null): void {
  sessionRef.current = { status, user };
}

describe("PortalLayout header auth state", () => {
  it("row 1 — unauthenticated session renders the Sign-in link to /login and no /profile link", () => {
    setSession("unauthenticated", null);
    document.body.innerHTML = "";
    renderPortal();
    const login = screen.getAllByRole("link", { name: "Sign in" });
    expect(login.length).toBeGreaterThan(0);
    for (const link of login) expect(link.getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("link", { name: "Mia Farmer" })).toBeNull();
  });

  it("row 2 — authenticated session renders a /profile link carrying the user name and drops Sign in", () => {
    setSession("authenticated", { id: "usr-1", email: "mia@example.test", name: "Mia Farmer", status: "active" });
    document.body.innerHTML = "";
    renderPortal();
    const profile = screen.getAllByRole("link", { name: "Mia Farmer" });
    expect(profile.length).toBeGreaterThan(0);
    for (const link of profile) expect(link.getAttribute("href")).toBe("/profile");
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
  });

  it("row 3 — loading state keeps the signed-out default (no half-open account link)", () => {
    setSession("loading", null);
    document.body.innerHTML = "";
    renderPortal();
    const login = screen.getAllByRole("link", { name: "Sign in" });
    expect(login.length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Mia Farmer" })).toBeNull();
  });
});
