import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
// The harness must be imported BEFORE any module that pulls in the real
// session, so its `@eco-nojin/auth-client` mock is registered first.
import { makeApi, setActiveApi } from "./harness";
import {
  TransitionNotSupportedError,
  useCreateResource,
  useResourceList,
  useTransitionResource,
} from "../../../src/services/hooks";

/**
 * Unit tests for the shared workspace query hooks (src/services/hooks.ts).
 *
 * This file was restored after the committed copy was found corrupted (the
 * whole suite was the literal text "placeholder-test", which broke `vitest
 * run` for every contributor). Coverage targets the contract the platform
 * relies on: request formation through the real-session API client, cache
 * invalidation after writes, and the fail-fast transition guard that avoids
 * silent 404 round-trips for resource types without a server transition route.
 */

function renderHookWithProviders<T>(hook: () => T) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children?: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(hook, { wrapper }), client };
}

describe("useResourceList", () => {
  it("fetches a resource page through the session API client", async () => {
    const api = makeApi();
    api.resources.list.mockResolvedValue({ items: [{ id: "vil-1" }], nextCursor: null, total: 1 });
    setActiveApi(api);

    const { result } = renderHookWithProviders(() => useResourceList("villages"));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.resources.list).toHaveBeenCalledWith(
      "villages",
      { search: undefined },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(result.current.data).toEqual({ items: [{ id: "vil-1" }], nextCursor: null, total: 1 });
  });

  it("forwards the active search filter to the API client", async () => {
    const api = makeApi();
    api.resources.list.mockResolvedValue({ items: [], nextCursor: null, total: 0 });
    setActiveApi(api);

    const { result } = renderHookWithProviders(() => useResourceList("farms", { search: "dasht" }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(api.resources.list).toHaveBeenCalledWith("farms", { search: "dasht" }, expect.anything());
  });
});

describe("useCreateResource", () => {
  it("creates through the client and invalidates the list cache", async () => {
    const api = makeApi();
    api.resources.create.mockResolvedValue({ id: "vil-2" });
    setActiveApi(api);

    const { result, client } = renderHookWithProviders(() => useCreateResource("villages"));
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    await result.current.mutateAsync({ name: "Naroon" });

    expect(api.resources.create).toHaveBeenCalledWith("villages", { name: "Naroon" });
    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["resources", "villages"] }),
    );
  });
});

describe("useTransitionResource", () => {
  it("rejects unsupported resource types without an API round-trip", async () => {
    const api = makeApi();
    setActiveApi(api);

    const { result } = renderHookWithProviders(() => useTransitionResource("villages"));

    await expect(result.current.mutateAsync({ id: "vil-1", to: "active" })).rejects.toBeInstanceOf(
      TransitionNotSupportedError,
    );
    expect(api.resources.transition).not.toHaveBeenCalled();
  });

  it("transitions supported resource types through the client", async () => {
    const api = makeApi();
    api.resources.transition.mockResolvedValue({ ok: true });
    setActiveApi(api);

    const { result } = renderHookWithProviders(() => useTransitionResource("projects"));

    await result.current.mutateAsync({ id: "prj-1", to: "active", note: "owner review" });

    expect(api.resources.transition).toHaveBeenCalledWith("projects", "prj-1", "active", {
      note: "owner review",
    });
  });
});
