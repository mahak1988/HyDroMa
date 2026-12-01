import { useMemo, useState } from "react";
import { useI18n } from "@eco-nojin/i18n";
import { useRealSession } from "@eco-nojin/auth-client";
import { Badge, Button, Card, CardBody, CardHeader, Dialog, FormAlert, FormRow, Input, useToast } from "@eco-nojin/ui";
import { ApiBoundary, ApiEmpty } from "../../components/ApiState";
import { useCategories, useProducts, useSellers, useVerifySeller, type CatalogSeller } from "../../services/hooks";
import { t as tl } from "../../content/ui";

type Loc = { fa: string; en: string; ar: string };

const L = {
  eyebrow: { fa: "دادهٔ واقعی از API", en: "Live data from the API", ar: "بيانات حية من الـ API" },
  title: { fa: "بازارگاه", en: "Marketplace", ar: "السوق" },
  products: { fa: "محصولات", en: "Products", ar: "المنتجات" },
  sellers: { fa: "فروشندگان", en: "Sellers", ar: "البائعون" },
  categories: { fa: "دسته‌بندی‌ها", en: "Categories", ar: "الفئات" },
  price: { fa: "قیمت", en: "Price", ar: "السعر" },
  stock: { fa: "موجودی", en: "Stock", ar: "المخزون" },
  unit: { fa: "واحد", en: "Unit", ar: "الوحدة" },
  verification: { fa: "وضعیت تأیید", en: "Verification", ar: "التحقق" },
  verificationTitle: { fa: "گردش‌کار تأیید فروشندگان", en: "Seller approval workflow", ar: "سير عمل التحقق من البائعين" },
  verificationNote: {
    fa: "ثبت فروشنده توسط کاربران انجام می‌شود و همیشه با وضعیت «در انتظار تأیید» آغاز می‌گردد. تأیید یا رد فقط توسط مالک/مدیر سازمان و با ثبت یادداشت (سند/مرجع) انجام می‌شود؛ ثبت‌کنندهٔ فروشنده نمی‌تواند همان رکورد را خودش تأیید کند.",
    en: "Sellers are registered by users and always start 'pending'. Only the organization owner/admin can approve or reject, with a document/reference note; the registrant can never verify their own record.",
    ar: "تسجيل البائع من المستخدمين ويبدأ دائمًا بحالة «قيد التحقق». الموافقة أو الرفض من مالك/مسؤول المنظمة فقط مع ملاحظة مرجعية؛ ولا يمكن للمسجل التحقق من سجله بنفسه.",
  },
  approve: { fa: "تأیید فروشنده", en: "Approve seller", ar: "الموافقة على البائع" },
  reject: { fa: "رد فروشنده", en: "Reject seller", ar: "رفض البائع" },
  noteLabel: { fa: "یادداشت (سند/مرجع)", en: "Note (document/reference)", ar: "ملاحظة (مستند/مرجع)" },
  noteRequired: { fa: "برای تأیید فروشنده، یادداشت سند/مرجع لازم است.", en: "A document/reference note is required to approve a seller.", ar: "ملاحظة مستند/مرجع مطلوبة للموافقة." },
  cancel: { fa: "انصراف", en: "Cancel", ar: "إلغاء" },
  confirm: { fa: "ثبت تصمیم", en: "Record decision", ar: "تسجيل القرار" },
  verified: { fa: "تأییدشده", en: "verified", ar: "تم التحقق" },
  pending: { fa: "در انتظار تأیید", en: "pending", ar: "قيد التحقق" },
  rejected: { fa: "ردشده", en: "rejected", ar: "مرفوض" },
  decided: { fa: "تصمیم تأیید فروشنده ثبت شد.", en: "Seller verification decision recorded.", ar: "تم تسجيل قرار التحقق من البائع." },
  errorTitle: { fa: "خطا", en: "Error", ar: "خطأ" },
  boundary: {
    fa: "این صفحه کاتالوگ واقعی را نشان می‌دهد. سفارش، پرداخت و تسویه هنوز سرویس ندارند و نمایش داده نمی‌شوند.",
    en: "This page shows the real catalog. Orders, payments and settlement have no service yet and are not shown.",
    ar: "تعرض هذه الصفحة الكتالوج الحقيقي. لا توجد بعد خدمة للطلبات أو الدفع أو التسوية ولا تُعرض.",
  },
};

const DECIDER_ROLES = new Set(["owner", "admin"]);

function verificationTone(verification: string): "success" | "neutral" | "danger" {
  if (verification === "verified") return "success";
  if (verification === "rejected") return "danger";
  return "neutral";
}

function formatMinor(amountMinor: number, currency: string, locale: string): string {
  const major = amountMinor / 100;
  try {
    return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : locale === "ar" ? "ar" : "en", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return `${major} ${currency}`;
  }
}

/** Real marketplace catalog: products, sellers and categories from the API. */
export function MarketplacePage() {
  const { locale } = useI18n();
  const l = (value: Loc) => tl(value, locale);
  const { role } = useRealSession();
  const canDecide = DECIDER_ROLES.has(role ?? "");
  const toast = useToast();
  const products = useProducts();
  const sellers = useSellers();
  const categories = useCategories();
  const verify = useVerifySeller();

  const [deciding, setDeciding] = useState<{ seller: CatalogSeller; decision: "approve" | "reject" } | null>(null);
  const [note, setNote] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);

  const sellerName = useMemo(() => {
    const map = new Map<string, string>();
    for (const seller of sellers.data?.items ?? []) map.set(seller.id, seller.name);
    return map;
  }, [sellers.data]);

  const openDecision = (seller: CatalogSeller, decision: "approve" | "reject") => {
    setDeciding({ seller, decision });
    setNote("");
    setDialogError(null);
  };

  const submitDecision = async () => {
    if (!deciding) return;
    if (deciding.decision === "approve" && note.trim().length < 2) {
      setDialogError(l(L.noteRequired));
      return;
    }
    try {
      await verify.mutateAsync({ id: deciding.seller.id, decision: deciding.decision, note: note.trim() || undefined });
      toast.push({ title: l(L.decided), tone: "success" });
      setDeciding(null);
    } catch (error) {
      setDialogError(error instanceof Error ? error.message : l(L.errorTitle));
    }
  };

  return (
    <div className="pl-stack">
      <header className="pl-pageHead">
        <div>
          <p className="pl-eyebrow">{l(L.eyebrow)}</p>
          <h1>{l(L.title)}</h1>
        </div>
      </header>

      <Card>
        <CardHeader title={l(L.products)} subtitle={products.data ? `${products.data.total}` : undefined} />
        <CardBody className="!p-0">
          <ApiBoundary state={products}>
            {(products.data?.items.length ?? 0) === 0 ? (
              <div className="p-4">
                <ApiEmpty />
              </div>
            ) : (
              <div className="pl-tableWrap">
                <table className="pl-table">
                  <thead>
                    <tr>
                      <th>{l(L.products)}</th>
                      <th>{l(L.price)}</th>
                      <th>{l(L.stock)}</th>
                      <th>{l(L.unit)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.data!.items.map((product) => (
                      <tr key={product.id}>
                        <td>
                          <span className="pl-rowTitle">{product.name}</span>
                          {product.sellerId && sellerName.get(product.sellerId) ? (
                            <span className="pl-rowSub">{sellerName.get(product.sellerId)}</span>
                          ) : null}
                        </td>
                        <td>{formatMinor(product.price.amountMinor, product.price.currency, locale)}</td>
                        <td>{product.stock}</td>
                        <td>{product.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ApiBoundary>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={l(L.sellers)} subtitle={sellers.data ? `${sellers.data.total}` : undefined} />
        <CardBody>
          <p className="pl-note">{l(L.verificationNote)}</p>
          <ApiBoundary state={sellers}>
            {(sellers.data?.items.length ?? 0) === 0 ? (
              <p className="pl-muted">—</p>
            ) : (
              <ul className="pl-list">
                {sellers.data!.items.map((seller) => (
                  <li key={seller.id}>
                    <div>
                      <span className="pl-listTitle">{seller.name}</span>
                      <span className="pl-listMeta">{seller.kind}</span>
                      {seller.verifiedAt ? <span className="pl-rowSub">{seller.verifiedAt}</span> : null}
                      {seller.verificationNote ? <span className="pl-rowSub">{seller.verificationNote}</span> : null}
                    </div>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, marginInlineStart: "auto" }}>
                      <Badge tone={verificationTone(seller.verification)}>
                        {seller.verification === "verified" ? l(L.verified) : seller.verification === "rejected" ? l(L.rejected) : l(L.pending)}
                      </Badge>
                      {canDecide && (seller.verification === "pending" || seller.verification === "rejected") ? (
                        <>
                          <Button variant="ghost" size="sm" onClick={() => openDecision(seller, "approve")}>{l(L.approve)}</Button>
                          {seller.verification === "pending" ? (
                            <Button variant="ghost" size="sm" onClick={() => openDecision(seller, "reject")}>{l(L.reject)}</Button>
                          ) : null}
                        </>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </ApiBoundary>
        </CardBody>
      </Card>

      <div className="pl-twoCol">
        <Card>
          <CardHeader title={l(L.categories)} subtitle={categories.data ? `${categories.data.total}` : undefined} />
          <CardBody>
            <ApiBoundary state={categories}>
              {(categories.data?.items.length ?? 0) === 0 ? (
                <p className="pl-muted">—</p>
              ) : (
                <ul className="pl-chips">
                  {categories.data!.items.map((category) => (
                    <li key={category.id} className="pl-chip">
                      {category.labelKey}
                    </li>
                  ))}
                </ul>
              )}
            </ApiBoundary>
          </CardBody>
        </Card>
      </div>

      <p className="pl-note">{l(L.boundary)}</p>

      <Dialog
        open={deciding !== null}
        onClose={() => setDeciding(null)}
        title={deciding?.decision === "approve" ? l(L.approve) : l(L.reject)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeciding(null)}>{l(L.cancel)}</Button>
            <Button variant={deciding?.decision === "approve" ? "primary" : "danger"} onClick={() => void submitDecision()} disabled={verify.isPending}>
              {l(L.confirm)}
            </Button>
          </>
        }
      >
        <div className="pl-stack">
          {dialogError ? <FormAlert title={l(L.errorTitle)}>{dialogError}</FormAlert> : null}
          <p className="pl-muted">{l(L.verificationNote)}</p>
          <FormRow label={l(L.noteLabel)} field="seller-verification-note" required error={undefined} hint={deciding?.decision === "reject" ? undefined : l(L.noteRequired)}>
            {(props) => (
              <Input {...props} value={note} onChange={(e) => setNote(e.target.value)} />
            )}
          </FormRow>
        </div>
      </Dialog>
    </div>
  );
}
