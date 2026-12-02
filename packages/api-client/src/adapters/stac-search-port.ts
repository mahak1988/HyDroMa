/**
 * HTTP implementation of the STAC search port contract
 * (`contracts/stac-search-port.md`).
 *
 * The port is the only legal coupling between spatial consumers and the STAC
 * API surface. Until this wave the class was an empty stub returning `{items:
 * []}` / `null` while the real routes `GET /v1/stac/search` and
 * `GET /v1/stac/collections/:id` existed on the API — a designed-but-unwired
 * backend↔frontend gap. The implementation talks through the shared
 * api-client transport (never `fetch` directly) and passes scalar query
 * parameters verbatim; the server applies the public compute/metadata buckets
 * itself.
 */
export interface StacSearchPort {
  search(query: unknown): Promise<unknown>;
  getCollection(id: string): Promise<unknown>;
}

/** Structural subset of the api-client transport this port needs. */
export type StacTransport = {
  request<T>(options: {
    path: string;
    query?: Record<string, string | number | boolean | undefined | null>;
    signal?: AbortSignal;
  }): Promise<T>;
};

export class HttpStacSearchPort implements StacSearchPort {
  constructor(private readonly transport: StacTransport) {}

  async search(query: unknown): Promise<unknown> {
    const params: Record<string, string | number | boolean> = {};
    if (query !== null && typeof query === "object") {
      for (const [key, value] of Object.entries(query as Record<string, unknown>)) {
        if (value === undefined || value === null || value === "") continue;
        params[key] = Array.isArray(value) ? value.map(String).join(",") : (value as string | number | boolean);
      }
    }
    return this.transport.request<unknown>({ path: "v1/stac/search", query: params });
  }

  async getCollection(id: string): Promise<unknown> {
    if (typeof id !== "string" || id.trim() === "") {
      throw new TypeError("getCollection requires a non-empty collection id");
    }
    return this.transport.request<unknown>({ path: `v1/stac/collections/${encodeURIComponent(id)}` });
  }
}
