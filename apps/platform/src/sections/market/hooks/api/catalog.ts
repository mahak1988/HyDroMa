import { keepPreviousData, queryKeysFactory, useMutation, useQuery, useQueryClient } from "@eco-nojin/frontend-core";
import { useRealSession } from "@eco-nojin/auth-client";
import type { Product, Seller } from "@eco-nojin/domain-types";
import { PRODUCTS, SELLERS, productBySlug, sellerBySlug } from "../../data/catalog";
import { filterProducts, type CatalogFilters } from "../../lib/filter";

/**
 * Marketplace query keys + read hooks.
 *
 * The catalog is static fixture data today, but it is read *through* TanStack
 * Query so that when an API exists only the query functions change: every
 * screen keeps caching, deduplication, `keepPreviousData` and invalidation.
 */
export const marketKeys = {
  products: queryKeysFactory("products"),
  sellers: queryKeysFactory("sellers"),
  categories: queryKeysFactory("categories"),
};

export type ProductListArgs = {
  filters: CatalogFilters;
};

export function useProducts({ filters }: ProductListArgs) {
  return useQuery({
    queryKey: marketKeys.products.list(filters),
    queryFn: () => filterProducts(PRODUCTS, filters) as Product[],
    placeholderData: keepPreviousData,
  });
}

export function useProduct(slug: string) {
  return useQuery({
    queryKey: marketKeys.products.detail(slug),
    queryFn: () => productBySlug(slug) ?? null,
    enabled: Boolean(slug),
  });
}

export function useSeller(slug: string) {
  return useQuery({
    queryKey: marketKeys.sellers.detail(slug),
    queryFn: () => sellerBySlug(slug) ?? null,
    enabled: Boolean(slug),
  });
}

export function useSellers() {
  return useQuery({
    queryKey: marketKeys.sellers.lists(),
    queryFn: () => SELLERS as Seller[],
  });
}

/* ------------------- API-backed marketplace (seller side) ------------------ */
//
// The PUBLIC catalog stays content-backed (hybrid, documented in apps.json);
// the seller workspace reads and writes REAL records: sellers registered by
// users (POST /v1/catalog/sellers), org products and their stock/price
// (GET/PATCH /v1/catalog/products). Sparse API shapes — the API returns the
// record the store owns, no fixture fields are invented.

export type ApiSeller = {
  id: string;
  slug: string;
  name: string;
  kind: string;
  country: string;
  region: string;
  verification: string;
  summary: string;
};

export type ApiProduct = {
  id: string;
  slug: string;
  sellerId: string | null;
  categoryId: string | null;
  name: string;
  price: { amountMinor: number; currency: string };
  unit: string;
  stock: number;
};

export type ApiSellerRegistration = {
  name: string;
  kind: string;
  country?: string;
  region?: string;
  summary?: string;
};

export const apiMarketKeys = {
  sellers: ["market", "api", "sellers"] as const,
  products: (filters: { sellerId?: string } = {}) => ["market", "api", "products", filters] as const,
};

export function useApiSellers() {
  const { api, status } = useRealSession();
  return useQuery({
    queryKey: apiMarketKeys.sellers,
    queryFn: ({ signal }) =>
      api.catalog.sellers(undefined, { signal }) as Promise<{ items: ApiSeller[]; nextCursor: string | null; total: number }>,
    enabled: status === "authenticated",
  });
}

export function useApiProducts(filters: { sellerId?: string } = {}) {
  const { api, status } = useRealSession();
  return useQuery({
    queryKey: apiMarketKeys.products(filters),
    queryFn: ({ signal }) =>
      api.catalog.products(filters.sellerId ? { sellerId: filters.sellerId } : {}, { signal }) as Promise<{
        items: ApiProduct[];
        nextCursor: string | null;
        total: number;
      }>,
    enabled: status === "authenticated",
  });
}

/** Register a seller for the active organization (verification starts 'pending'). */
export function useRegisterSeller() {
  const { api } = useRealSession();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: ApiSellerRegistration) => api.catalog.createSeller(payload) as Promise<ApiSeller>,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["market", "api", "sellers"] });
    },
  });
}

/** Persist a product change (stock/price/name/assignment) for the org. */
export function useUpdateApiProduct() {
  const { api } = useRealSession();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Record<string, unknown> }) => api.catalog.updateProduct(id, patch),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["market", "api", "products"] });
    },
  });
}
