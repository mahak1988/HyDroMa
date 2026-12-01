import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Minus, Plus } from "lucide-react";
import { useI18n } from "@eco-nojin/i18n";
import type { TranslationKey } from "@eco-nojin/i18n";
import { useRealSession } from "@eco-nojin/auth-client";
import { Alert, Badge, Button, Card, CardBody, CardHeader, Select, Table, TBody, Td, Th, THead, Tr, useToast } from "@eco-nojin/ui";
import { ApiBoundary } from "../../../components/ApiState";
import { formatMoney } from "../lib/money";
import { useApiProducts, useApiSellers, useUpdateApiProduct, type ApiProduct } from "../hooks/api/catalog";
import { loadOrders } from "../store/orders";
import { marketPath } from "../lib/paths";

type Movement = { id: string; productId: string; delta: number; at: string };

const L = {
  liveCatalog: { fa: "کاتالوگ واقعی فروشنده از API", en: "Live seller catalog from the API", ar: "كاتالوغ البائع الحي من الـ API" },
  liveNote: {
    fa: "محصولات و موجودی از API واقعی سازمان شما خوانده می‌شود و هر تغییر موجودی بی‌درنگ روی سرور ذخیره می‌گردد.",
    en: "Products and stock are read from your organization's real API and every stock change is persisted on the server immediately.",
    ar: "تُقرأ المنتجات والمخزون من الـ API الحقيقي لمنظمتك ويُحفظ كل تغيير في المخزون على الخادم فوراً.",
  },
  persistError: { fa: "ذخیرهٔ تغییر موجودی ناموفق بود.", en: "Saving the stock change failed.", ar: "فشل حفظ تغيير المخزون." },
  noSellers: { fa: "برای این سازمان فروشنده‌ای ثبت نشده است؛ از «فروشگاه‌ها» فروشندهٔ خود را ثبت کنید.", en: "No seller is registered for this organization yet; register yours from Stores.", ar: "لم يُسجَّل أي بائع لهذه المنظمة بعد؛ سجّل بائعك من المتاجر." },
  noProducts: { fa: "برای این فروشنده هنوز محصولی ثبت نشده است.", en: "No products are registered for this seller yet.", ar: "لم تُسجَّل منتجات لهذا البائع بعد." },
} as const;

type Loc = { fa: string; en: string; ar: string };

/** Persisted stock for the product after applying the delta (server is authority). */
const nextStock = (product: ApiProduct, delta: number) => Math.max(0, product.stock + delta);

export function SellerDashboardPage() {
  const { t, locale, tag, format } = useI18n();
  const l = (value: Loc) => (locale === "fa" ? value.fa : locale === "ar" ? value.ar : value.en);
  const { push } = useToast();
  const { status } = useRealSession();

  const sellersQuery = useApiSellers();
  const productsQuery = useApiProducts();
  const update = useUpdateApiProduct();

  const sellers = useMemo(() => sellersQuery.data?.items ?? [], [sellersQuery.data]);
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);
  const activeSellerId = selectedSellerId ?? sellers[0]?.id ?? "";
  const seller = sellers.find((item) => item.id === activeSellerId) ?? null;

  const products = useMemo(
    () => (productsQuery.data?.items ?? []).filter((product) => product.sellerId === activeSellerId),
    [productsQuery.data, activeSellerId],
  );

  const [movements, setMovements] = useState<Movement[]>([]);
  const orders = useMemo(() => loadOrders().filter((order) => order.sellerId === activeSellerId), [activeSellerId, movements]);

  const adjust = async (product: ApiProduct, delta: number) => {
    try {
      await update.mutateAsync({ id: product.id, patch: { stock: nextStock(product, delta) } });
      setMovements((current) => [{ id: `mv-${Date.now()}-${product.id}`, productId: product.id, delta, at: new Date().toISOString() }, ...current].slice(0, 12));
    } catch (error) {
      push({ tone: "danger", title: error instanceof Error ? error.message : l(L.persistError) });
    }
  };

  const gross = orders.reduce((sum, order) => sum + order.subtotal.amountMinor, 0);
  const currency = orders[0]?.subtotal.currency ?? "IRR";
  const lowStock = products.filter((product) => product.stock <= 5).length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-fg">{t("market.dashboardTitle")}</h1>
          <p className="mt-1 text-xs text-fg-muted">{l(L.liveCatalog)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Select aria-label={t("market.seller")} value={activeSellerId} onChange={(event) => setSelectedSellerId(event.target.value)} className="w-56">
            {sellers.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
          <Badge tone="warning">{t("market.demo")}</Badge>
        </div>
      </div>

      <Alert tone="info" title={l(L.liveCatalog)}>
        {l(L.liveNote)}
      </Alert>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: t("market.kpiRevenue"), value: formatMoney({ amountMinor: gross, currency }, tag) },
          { label: t("market.kpiOrders"), value: String(orders.length) },
          { label: t("market.kpiProducts"), value: String(products.length) },
          { label: t("market.kpiLowStock"), value: String(lowStock) },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardBody>
              <p className="text-2xs text-fg-muted">{kpi.label}</p>
              <p className="kpi-value mt-1 text-xl font-semibold text-fg">{kpi.value}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card className="min-w-0">
          <CardHeader title={t("market.productsTitle")} subtitle={seller?.name ?? undefined} />
          <CardBody>
            {status !== "authenticated" ? null : (
              <ApiBoundary state={productsQuery}>
                {sellers.length === 0 ? (
                  <p className="text-2xs text-fg-subtle">{l(L.noSellers)}</p>
                ) : products.length === 0 ? (
                  <p className="text-2xs text-fg-subtle">{l(L.noProducts)}</p>
                ) : (
                  <Table caption={t("market.productsTitle")}>
                    <THead>
                      <tr>
                        <Th>{t("market.navCatalog")}</Th>
                        <Th>{t("market.priceRange")}</Th>
                        <Th>{t("market.stock")}</Th>
                        <Th>{t("market.stockTitle")}</Th>
                      </tr>
                    </THead>
                    <TBody>
                      {products.map((product) => (
                        <Tr key={product.id}>
                          <Td>
                            <Link to={marketPath(`/p/${product.slug}`)} className="text-fg hover:underline">
                              {product.name}
                            </Link>
                          </Td>
                          <Td className="numeric text-fg-muted">{formatMoney(product.price, tag)}</Td>
                          <Td className="numeric">{product.stock}</Td>
                          <Td>
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="sm" aria-label={`${t("market.adjust")} − ${product.name}`} disabled={update.isPending} onClick={() => void adjust(product, -1)}>
                                <Minus className="size-3.5" aria-hidden="true" />
                              </Button>
                              <Button variant="ghost" size="sm" aria-label={`${t("market.intake")} + ${product.name}`} disabled={update.isPending} onClick={() => void adjust(product, +1)}>
                                <Plus className="size-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </Td>
                        </Tr>
                      ))}
                    </TBody>
                  </Table>
                )}
              </ApiBoundary>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t("market.financeTitle")} action={<Badge tone="danger">{t("market.settlementNotConnected")}</Badge>} />
            <CardBody className="space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-fg-muted">{t("market.financeGross")}</span>
                <span className="numeric text-fg">{formatMoney({ amountMinor: gross, currency }, tag)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-fg-muted">{t("market.financeFees")}</span>
                <span className="text-fg-subtle">—</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-fg-muted">{t("market.financeSettlement")}</span>
                <Badge tone="danger">{t("market.settlementNotConnected")}</Badge>
              </div>
              <p className="text-2xs text-fg-subtle">{t("market.paymentNotEnabled")}</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("market.stockTitle")} />
            <CardBody>
              {movements.length === 0 ? (
                <p className="text-2xs text-fg-subtle">{t("market.stockNote")}</p>
              ) : (
                <ul className="space-y-1.5 text-2xs">
                  {movements.slice(0, 6).map((movement) => (
                    <li key={movement.id} className="flex justify-between gap-2">
                      <span className="text-fg">{products.find((item) => item.id === movement.productId)?.name ?? movement.productId}</span>
                      <span className={movement.delta >= 0 ? "numeric text-success" : "numeric text-danger"}>
                        {movement.delta >= 0 ? "+" : ""}
                        {movement.delta}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("market.messagesTitle")} />
            <CardBody>
              <p className="text-2xs text-fg-subtle">{t("market.messagesEmpty")}</p>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="mt-4">
        <Card>
          <CardHeader title={t("market.sellerOrdersTitle")} subtitle={t("market.demoOrderNote")} />
          <CardBody>
            {orders.length === 0 ? (
              <p className="text-2xs text-fg-subtle">{t("market.noOrdersBody")}</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {orders.map((order) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="numeric text-fg-subtle">{order.id.slice(-6)}</span>
                    <span className="text-fg">{format.dateTime(order.createdAt)}</span>
                    <span className="numeric text-fg">{formatMoney(order.subtotal, tag)}</span>
                    <Badge tone="primary">{t(`market.orderStatus.${order.status}` as TranslationKey)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
