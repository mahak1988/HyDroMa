import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { makeApi, setActiveApi, type FakeApi } from "./harness";
import type { ReactNode } from "react";
import { TransitionNotSupportedError, useTransitionResource } from "../../../src/services/hooks";

/**
 * Witness suite for the NS-M-005 transition-guard slice (useTransitionResource).
 *
 * Contract under test: the hook fails fast for every resource type without a
 * server transition route (only cropCycles and projects have one), rejecting
 * with TransitionNotSupportedError BEFORE the API client method is ever
 * called — the silent 404 round-trip is gone. The two supported types reach
 * the narrowed client literal with the exact arguments, and a success
 * invalidates both the collection and the single-record query keys.
 */

function hookHarness() {
  const api: FakeApi = makeApi();
  setActiveApi(api);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { api, client, wrapper };
}

describe("useTransitionResource (NS-M-005 transition guard)", () => {
  it("rejects an unsupported resource type fail-fast and never calls the API client", async () => {
    const { api, wrapper } = hookHarness();
    const { result } = renderHook(() => useTransitionResource("farms"), { wrapper });

    await expect(result.current.mutateAsync({ id: "f1", to: "archived" })).rejects.toMatchObject({
      name: "TransitionNotSupportedError",
      code: "transition_not_supported",
      resourceType: "farms",
    });
    expect(api.resources.transition).not.toHaveBeenCalled();
  });

  it("sends a cropCycles transition through the client literal with exact arguments", async () => {
    const { api, wrapper } = hookHarness();
    api.resources.transition.mockResolvedValue({ id: "cc-1", type: "cropCycles", status: "harvested" });
    const { result } = renderHook(() => useTransitionResource("cropCycles"), { wrapper });

    await result.current.mutateAsync({ id: "cc-1", to: "harvested", actualYield: 800 });
    await waitFor(() => expect(api.resources.transition).toHaveBeenCalledTimes(1));
    expect(api.resources.transition).toHaveBeenCalledWith("cropCycles", "cc-1", "harvested", {
      actualYield: 800,
    });
  });

  it("sends a projects transition through the client literal and invalidates both query keys", async () => {
    const { api, client, wrapper } = hookHarness();
    api.resources.transition.mockResolvedValue({ id: "p-1", type: "projects", status: "archived" });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useTransitionResource("projects"), { wrapper });

    await result.current.mutateAsync({ id: "p-1", to: "archived" });
    await waitFor(() => expect(invalidateSpy).toHaveBeenCalled());
    expect(api.resources.transition).toHaveBeenCalledWith("projects", "p-1", "archived", {});
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["resources", "projects"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["resources", "projects", "p-1"] });
  });

  it("keeps the guard error shape: a real Error carrying the typed resourceType", async () => {
    const { wrapper } = hookHarness();
    const { result } = renderHook(() => useTransitionResource("villages"), { wrapper });

    const error = await result.current.mutateAsync({ id: "v-1", to: "archived" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TransitionNotSupportedError);
    expect(error).toBeInstanceOf(Error);
    const guardError = error as TransitionNotSupportedError;
    expect(guardError.message).toContain("transition_not_supported");
    expect(guardError.resourceType).toBe("villages");
  });
});
