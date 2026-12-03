/**
 * Shared query layer for the platform workspace (TanStack Query).
 *
 * Every hook is thin: it reads the authoritative API client from the real
 * session and exposes typed query/mutation results. There is NO fallback to
 * demo data — an unreachable backend surfaces as an error state the UI renders
 * honestly. Non-idempotent mutations are never auto-retried (the transport only
 * retries GET), matching the API client policy.
 */
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useRealSession } from "@eco-nojin/auth-client";
import type { ApiClient } from "@eco-nojin/api-client";
import type {
  AdjustmentRequest,
  ApiSeller,
  Challenge,
  EcoCoinReconcile,
  EcoCoinSummary,
  HicStatus,
  HydromaRun,
  MrvBaseline,
  MrvEvidence,
  MrvIndicator,
  MrvPlan,
  MrvReport,
  MrvVerification,
  SoilProfile,
  SoilObservation,
  EnvParameter,
  EnvObservation,
  LedgerEntry,
  LedgerQuery,
  Participation,
  RewardRule,
  Territory,
  VerifyResult,
} from "@eco-nojin/api-client";
import type { ResourceType } from "./capabilities";

export type ResourceRecord = { id: string; type?: string; [key: string]: unknown };
export type ResourcePage = { items: ResourceRecord[]; nextCursor: string | null; total: number };

const STALE_MS = 30_000;

function useApi(): ApiClient {
  return useRealSession().api;
}

/** List a generic resource collection (landscapes, villages, projects, …). */
export function useResourceList(
  type: ResourceType,
  query: { search?: string } = {},
): UseQueryResult<ResourcePage> {
  const api = useApi();
  return useQuery({
    queryKey: ["resources", type, query.search ?? ""],
    queryFn: ({ signal }) => api.resources.list(type, { search: query.search }, { signal }) as Promise<ResourcePage>,
    staleTime: STALE_MS,
  });
}

/** Fetch a single resource record by id. */
export function useResource(type: ResourceType, id: string): UseQueryResult<ResourceRecord> {
  const api = useApi();
  return useQuery({
    queryKey: ["resources", type, id],
    queryFn: ({ signal }) => api.resources.get(type, id, { signal }) as Promise<ResourceRecord>,
    staleTime: STALE_MS,
  });
}

/** Create a resource record (write role required by the backend). */
export function useCreateResource(type: ResourceType) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) => api.resources.create(type, payload),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["resources", type] });
    },
  });
}

/** Update a resource record (PATCH; write role required). */
export function useUpdateResource(type: ResourceType) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Record<string, unknown> }) => api.resources.update(type, id, patch),
    onSuccess: (_data, { id }) => {
      void client.invalidateQueries({ queryKey: ["resources", type] });
      void client.invalidateQueries({ queryKey: ["resources", type, id] });
    },
  });
}

/** Delete a resource record (DELETE; owner/admin only, enforced by the backend). */
export function useDeleteResource(type: ResourceType) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.resources.remove(type, id),
    onSuccess: (_data, id) => {
      void client.invalidateQueries({ queryKey: ["resources", type] });
      void client.invalidateQueries({ queryKey: ["resources", type, id] });
    },
  });
}

/**
 * Explicit client-side error for resource types that have no server transition
 * route. The server exposes `POST /v1/resources/:type/:id/transition` only for
 * `cropCycles` and `projects`; every other type used to surface as a silent 404
 * round-trip and now fails fast HERE (NS-M-005 re-delivery of the lost
 * NS-M-004 follow-up slice).
 */
export class TransitionNotSupportedError extends Error {
  readonly code = "transition_not_supported";
  readonly resourceType: ResourceType;
  constructor(resourceType: ResourceType) {
    super(
      `transition_not_supported: "${resourceType}" has no server transition route (only cropCycles and projects)`,
    );
    this.name = "TransitionNotSupportedError";
    this.resourceType = resourceType;
  }
}

/**
 * Advance a resource through a backend-enforced status workflow.
 *
 * Fail-fast guard: for every resource type other than `cropCycles`/`projects`
 * the mutation rejects immediately with {@link TransitionNotSupportedError} —
 * the API client method is never called and no 404 round-trip happens.
 */
export function useTransitionResource(type: ResourceType) {
  const api = useApi();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, to, ...extra }: { id: string; to: string; [key: string]: unknown }) => {
      if (type !== "cropCycles" && type !== "projects") {
        return Promise.reject(new TransitionNotSupportedError(type));
      }
      return api.resources.transition(type, id, to, extra);
    },
    onSuccess: (_data, { id }) => {
      void client.invalidateQueries({ queryKey: ["resources", type] });
      void client.invalidateQueries({ queryKey: ["resources", type, id] });
    },
  });
}
