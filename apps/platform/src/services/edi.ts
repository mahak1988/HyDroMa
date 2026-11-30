/**
 * EDI query slice for the platform workspace (blueprint §16–18).
 *
 * Kept as a dedicated module of the services query layer: it exposes the
 * `/v1/edi/imports` surface through the same real-session ApiClient as
 * `services/hooks.ts`. No demo fallback — an unreachable backend surfaces as
 * an error state the UI renders honestly.
 */
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useRealSession } from "@eco-nojin/auth-client";
import type { ApiClient, EdiImportSummary } from "@eco-nojin/api-client";

const STALE_MS = 30_000;

function useApi(): ApiClient {
  return useRealSession().api;
}

/** EDI canonical imports — the real-source ingest history (blueprint §16–18). */
export function useEdiImports(): UseQueryResult<{ items: EdiImportSummary[]; total: number }> {
  const api = useApi();
  return useQuery({ queryKey: ["edi", "imports"], queryFn: ({ signal }) => api.edi.listImports({ signal }), staleTime: STALE_MS });
}
