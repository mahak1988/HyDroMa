import { describe, it, expect } from "vitest";
import { HttpStacSearchPort } from "../src/adapters/stac-search-port";

type Captured = { path: string; query?: Record<string, unknown> };

function fakeTransport() {
  const calls: Captured[] = [];
  return {
    calls,
    request<T>(options: Captured): Promise<T> {
      calls.push({ path: options.path, query: options.query });
      return Promise.resolve({} as T);
    },
  };
}

describe("HttpStacSearchPort", () => {
  it("search hits the real STAC search route and passes scalar params verbatim", async () => {
    const transport = fakeTransport();
    const port = new HttpStacSearchPort(transport);
    await port.search({ bbox: "35,51,36,52", datetime: "2026-01-01/2026-02-01", limit: 5, empty: "", nil: null });
    expect(transport.calls).toHaveLength(1);
    expect(transport.calls[0]?.path).toBe("v1/stac/search");
    expect(transport.calls[0]?.query).toEqual({ bbox: "35,51,36,52", datetime: "2026-01-01/2026-02-01", limit: 5 });
  });

  it("joins array values into the STAC comma convention", async () => {
    const transport = fakeTransport();
    const port = new HttpStacSearchPort(transport);
    await port.search({ collections: ["era5", "sentinel-2"] });
    expect(transport.calls[0]?.query).toEqual({ collections: "era5,sentinel-2" });
  });

  it("getCollection hits the real collection route with the encoded id", async () => {
    const transport = fakeTransport();
    const port = new HttpStacSearchPort(transport);
    await port.getCollection("era5-archive");
    expect(transport.calls).toHaveLength(1);
    expect(transport.calls[0]?.path).toBe("v1/stac/collections/era5-archive");
  });

  it("getCollection refuses an empty id (fail-closed)", async () => {
    const port = new HttpStacSearchPort(fakeTransport());
    await expect(port.getCollection("")).rejects.toBeInstanceOf(TypeError);
    await expect(port.getCollection("   ")).rejects.toBeInstanceOf(TypeError);
  });
});
