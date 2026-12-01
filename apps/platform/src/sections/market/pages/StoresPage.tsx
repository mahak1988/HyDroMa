import { useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@eco-nojin/i18n";
import { useRealSession } from "@eco-nojin/auth-client";
import { Badge, Button, Card, CardBody, CardHeader, Dialog, FormAlert, FormRow, Input, useToast } from "@eco-nojin/ui";
import { PRODUCTS, SELLERS } from "../data/catalog";
import { useRegisterSeller } from "../hooks/api/catalog";
import { marketPath } from "../lib/paths";

const COPY = {
  title: { fa: "فروشگاه‌ها و تولیدکنندگان", en: "Stores and producers", ar: "المتاجر والمنتجون" },
  subtitle: {
    fa: "هر فروشنده یک پروندهٔ مستقل دارد و به منظر یا جامعهٔ محلی خود ارجاع می‌دهد.",
    en: "Each seller has its own record and references its landscape or community.",
    ar: "لكل بائع سجل مستقل يشير إلى منظره أو مجتمعه المحلي.",
  },
  products: { fa: "محصول", en: "products", ar: "منتج" },
  verified: { fa: "تأییدشده", en: "Verified", ar: "موثّق" },
  pending: { fa: "در انتظار تأیید", en: "Pending", ar: "قيد التحقق" },
  open: { fa: "مشاهدهٔ فروشگاه", en: "Open store", ar: "فتح المتجر" },
  region: { fa: "منطقه", en: "Region", ar: "المنطقة" },
  register: { fa: "ثبت فروشگاه شما", en: "Register your store", ar: "سجّل متجرك" },
  registerTitle: { fa: "ثبت فروشنده در بازارگاه", en: "Register a marketplace seller", ar: "تسجيل بائع في السوق" },
  registerNote: {
    fa: "فروشنده‌ها توسط کاربران ثبت می‌شوند؛ پلتفرم (شرکت نارون) فقط مالک پلتفرم است و فروشنده یا محصولی ثبت نمی‌کند. فروشندهٔ تازه با وضعیت «در انتظار تأیید» ثبت می‌شود؛ تأیید یک گام حاکمیتی جداگانه است.",
    en: "Sellers are registered by users; the platform (Naroon) is only the platform owner and never registers sellers or products. A new seller starts as 'pending'; verification is a separate governance step.",
    ar: "يُسجِّل المستخدمون البائعين؛ المنصة (شركة نارون) مالك المنصة فقط ولا تسجّل بائعين أو منتجات. يبدأ البائع الجديد بحالة «قيد التحقق»؛ والتحقق خطوة حوكمة منفصلة.",
  },
  nameLabel: { fa: "نام فروشنده", en: "Seller name", ar: "اسم البائع" },
  kindLabel: { fa: "نوع", en: "Kind", ar: "النوع" },
  countryLabel: { fa: "کشور", en: "Country", ar: "الدولة" },
  regionLabel: { fa: "منطقه", en: "Region", ar: "المنطقة" },
  summaryLabel: { fa: "خلاصه", en: "Summary", ar: "ملخص" },
  cancel: { fa: "انصراف", en: "Cancel", ar: "إلغاء" },
  save: { fa: "ثبت", en: "Register", ar: "تسجيل" },
  nameRequired: { fa: "نام باید حداقل ۲ حرف باشد.", en: "Name must be at least 2 characters.", ar: "يجب أن يكون الاسم حرفين على الأقل." },
  registered: { fa: "فروشنده ثبت شد (در انتظار تأیید).", en: "Seller registered (pending verification).", ar: "تم تسجيل البائع (قيد التحقق)." },
  errorTitle: { fa: "خطا", en: "Error", ar: "خطأ" },
  signedOut: { fa: "برای ثبت فروشنده ابتدا وارد شوید.", en: "Sign in to register a seller.", ar: "سجّل الدخول لتسجيل بائع." },
} as const;

const pick = (locale: string, value: { fa: string; en: string; ar: string }): string =>
  locale === "fa" ? value.fa : locale === "ar" ? value.ar : value.en;

const KIND: Record<string, { fa: string; en: string; ar: string }> = {
  "rural-producer": { fa: "تولیدکنندهٔ روستایی", en: "Rural producer", ar: "منتج ريفي" },
  "nomadic-community": { fa: "جامعهٔ عشایری", en: "Nomadic community", ar: "مجتمع رعوي" },
  cooperative: { fa: "تعاونی", en: "Cooperative", ar: "تعاونية" },
  farm: { fa: "مزرعه", en: "Farm", ar: "مزرعة" },
  workshop: { fa: "کارگاه", en: "Workshop", ar: "ورشة" },
  service: { fa: "خدمات", en: "Service provider", ar: "مقدم خدمة" },
  "local-business": { fa: "کسب‌وکار محلی", en: "Local business", ar: "عمل محلي" },
  "equipment-supplier": { fa: "تأمین تجهیزات", en: "Equipment supplier", ar: "مورد معدات" },
  "service-provider": { fa: "ارائه‌دهندهٔ خدمات", en: "Service provider", ar: "مقدم خدمات" },
  "tourism-operator": { fa: "گردشگری", en: "Tourism operator", ar: "مشغل سياحي" },
  other: { fa: "سایر", en: "Other", ar: "أخرى" },
};

/** Marketplace page #5: the seller directory. */
export function StoresPage() {
  const { locale, format } = useI18n();
  const { status } = useRealSession();
  const register = useRegisterSeller();
  const toast = useToast();

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", kind: "rural-producer", country: "IR", region: "", summary: "" });
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (form.name.trim().length < 2) {
      setError(pick(locale, COPY.nameRequired));
      return;
    }
    setError(null);
    try {
      await register.mutateAsync({
        name: form.name.trim(),
        kind: form.kind,
        country: form.country.trim() || "IR",
        region: form.region.trim(),
        summary: form.summary.trim(),
      });
      toast.push({ title: pick(locale, COPY.registered), tone: "success" });
      setOpen(false);
      setForm({ name: "", kind: "rural-producer", country: "IR", region: "", summary: "" });
    } catch (err) {
      setError(err instanceof Error ? err.message : pick(locale, COPY.errorTitle));
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-fg">{pick(locale, COPY.title)}</h1>
          <p className="mt-1 max-w-2xl text-sm text-fg-muted">{pick(locale, COPY.subtitle)}</p>
        </div>
        {status === "authenticated" ? (
          <Button onClick={() => setOpen(true)}>{pick(locale, COPY.register)}</Button>
        ) : (
          <Badge tone="neutral">{pick(locale, COPY.signedOut)}</Badge>
        )}
      </header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {SELLERS.map((seller) => {
          const count = PRODUCTS.filter((product) => product.sellerId === seller.id).length;
          const kind = KIND[seller.kind] ?? { fa: seller.kind, en: seller.kind, ar: seller.kind };
          const summary = pick(locale, {
            fa: seller.summaryI18n?.fa ?? seller.summary,
            en: seller.summary,
            ar: seller.summaryI18n?.ar ?? seller.summary,
          });
          return (
            <Card key={seller.id}>
              <CardHeader
                title={seller.name}
                subtitle={`${pick(locale, kind)} · ${pick(locale, COPY.region)}: ${seller.region}`}
                action={
                  <Badge tone={seller.verification === "verified" ? "success" : "warning"} dot>
                    {seller.verification === "verified" ? pick(locale, COPY.verified) : pick(locale, COPY.pending)}
                  </Badge>
                }
              />
              <CardBody className="space-y-3">
                <p className="text-xs leading-relaxed text-fg-muted">{summary}</p>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="neutral">
                    {format.number(count)} {pick(locale, COPY.products)}
                  </Badge>
                  <Link to={marketPath(`/s/${seller.slug}`)} className="text-2xs font-semibold text-primary hover:underline">
                    {pick(locale, COPY.open)} ←
                  </Link>
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={pick(locale, COPY.registerTitle)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>{pick(locale, COPY.cancel)}</Button>
            <Button onClick={() => void submit()} disabled={register.isPending}>{pick(locale, COPY.save)}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-2xs text-fg-subtle">{pick(locale, COPY.registerNote)}</p>
          {error ? <FormAlert title={pick(locale, COPY.errorTitle)}>{error}</FormAlert> : null}
          <FormRow label={pick(locale, COPY.nameLabel)} field="seller-name" required>
            {(props) => (
              <Input {...props} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            )}
          </FormRow>
          <FormRow label={pick(locale, COPY.kindLabel)} field="seller-kind">
            {(props) => (
              <select {...props} value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
                {Object.entries(KIND).map(([value, label]) => (
                  <option key={value} value={value}>{pick(locale, label)}</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={pick(locale, COPY.countryLabel)} field="seller-country">
            {(props) => (
              <Input {...props} value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} />
            )}
          </FormRow>
          <FormRow label={pick(locale, COPY.regionLabel)} field="seller-region">
            {(props) => (
              <Input {...props} value={form.region} onChange={(e) => setForm((f) => ({ ...f, region: e.target.value }))} />
            )}
          </FormRow>
          <FormRow label={pick(locale, COPY.summaryLabel)} field="seller-summary">
            {(props) => (
              <textarea
                {...props}
                rows={3}
                value={form.summary}
                onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
              />
            )}
          </FormRow>
        </div>
      </Dialog>
    </div>
  );
}
