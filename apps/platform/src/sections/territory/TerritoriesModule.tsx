import { useMemo, useState } from "react";
import { useI18n } from "@eco-nojin/i18n";
import { useRealSession } from "@eco-nojin/auth-client";
import type { Territory } from "@eco-nojin/api-client";
import { Badge, Button, Card, CardBody, Dialog, FormAlert, FormRow, Input, useToast } from "@eco-nojin/ui";
import { ApiBoundary, ApiEmpty } from "../../components/ApiState";
import { useCreateTerritory, useTerritories, useUpdateTerritory } from "../../services/hooks";
import { t as tl } from "../../content/ui";

type Loc = { fa: string; en: string; ar: string };

const L = {
  eyebrow: { fa: "ثبت‌نام رسمی سرزمین از API واقعی", en: "Live Territory Registry from the API", ar: "سجل الأقاليم الحي من الـ API" },
  title: { fa: "قلمروها و منظرها", en: "Territories & Landscape", ar: "الأقاليم والمنظر" },
  add: { fa: "افزودن قلمرو", en: "Add territory", ar: "إضافة إقليم" },
  search: { fa: "جست‌وجو", en: "Search", ar: "بحث" },
  name: { fa: "نام", en: "Name", ar: "الاسم" },
  code: { fa: "کد یکتا", en: "Unique code", ar: "الرمز الفريد" },
  codeHint: { fa: "حروف، رقم، نقطه، خط تیره یا زیرخط (۲ تا ۴۰ نویسه)", en: "Letters, digits, dot, dash or underscore (2–40 chars)", ar: "حروف وأرقام ونقطة وشرطة (٢–٤٠ حرفًا)" },
  type: { fa: "نوع", en: "Type", ar: "النوع" },
  parent: { fa: "قلمرو والد", en: "Parent territory", ar: "الإقليم الأصل" },
  status: { fa: "وضعیت", en: "Status", ar: "الحالة" },
  geom: { fa: "هندسه GeoJSON (اختیاری)", en: "GeoJSON geometry (optional)", ar: "الهندسة الجغرافية (اختياري)" },
  coords: { fa: "مختصات", en: "Coordinates", ar: "الإحداثيات" },
  coordsUserProvided: { fa: "ثبت‌شده توسط کاربر", en: "User-provided", ar: "أدخلها المستخدم" },
  coordsAwaiting: { fa: "در انتظار دادهٔ کاربر", en: "Awaiting user data", ar: "بانتظار بيانات المستخدم" },
  coordsNote: {
    fa: "قاعدهٔ مالک پلتفرم: شرکت نارون فقط مالک/بهره‌بردار پلتفرم است و هرگز مختصات ثبت نمی‌کند. هر مختصات واقعی باید توسط کاربر همان سازمان ارائه و در ثبت‌نامه درج شود؛ منبع هر هندسه (کاربر ارائه‌دهنده و زمان درج) در کنار رکورد نگهداری و پایش می‌شود.",
    en: "Platform-owner rule: Naroon only owns/operates the platform and never enters coordinates. Every real coordinate must be provided and submitted by a user of the organization; the provenance of every geometry (providing user and time) is stored and audited alongside the record.",
    ar: "قاعدة مالك المنصة: شركة نارون تملك المنصة وتشغّلها فقط ولا تُدخل الإحداثيات. يجب أن يقدم كل إحداثي حقيقي مستخدم تابع للمنظمة ويُدرج في السجل؛ ويُحفظ مصدر كل هندسة (المستخدم المُدخل ووقت الإدراج) بجانب السجل.",
  },
  actions: { fa: "عملیات", en: "Actions", ar: "الإجراءات" },
  edit: { fa: "ویرایش", en: "Edit", ar: "تعديل" },
  archive: { fa: "آرشیو", en: "Archive", ar: "أرشفة" },
  restore: { fa: "بازگردانی", en: "Restore", ar: "استعادة" },
  createTitle: { fa: "افزودن قلمرو", en: "Add territory", ar: "إضافة إقليم" },
  editTitle: { fa: "ویرایش قلمرو", en: "Edit territory", ar: "تعديل الإقليم" },
  cancel: { fa: "انصراف", en: "Cancel", ar: "إلغاء" },
  save: { fa: "ذخیره", en: "Save", ar: "حفظ" },
  nameRequired: { fa: "نام باید حداقل ۲ حرف باشد.", en: "Name must be at least 2 characters.", ar: "يجب أن يكون الاسم حرفين على الأقل." },
  codeRequired: { fa: "کد باید با حرف یا رقم شروع شود و ۲ تا ۴۰ نویسه باشد (حرف، رقم، نقطه، زیرخط یا خط تیره).", en: "The code must start with a letter or digit, 2–40 chars (letters, digits, dot, underscore, dash).", ar: "يجب أن يبدأ الرمز بحرف أو رقم ويزيد عن حرفين (٢–٤٠)." },
  typeRequired: { fa: "یک نوع برای قلمرو انتخاب کنید.", en: "Choose a territory type.", ar: "اختر نوع الإقليم." },
  geomInvalid: { fa: "هندسه باید یک GeoJSON معتبر با نوع Point، Polygon یا MultiPolygon باشد.", en: "Geometry must be valid GeoJSON of type Point, Polygon or MultiPolygon.", ar: "يجب أن تكون الهندسة GeoJSON صالحة من نوع Point أو Polygon أو MultiPolygon." },
  created: { fa: "قلمرو در ثبت‌نام رسمی ثبت شد.", en: "Territory registered.", ar: "تم تسجيل الإقليم." },
  updated: { fa: "قلمرو به‌روزرسانی شد.", en: "Territory updated.", ar: "تم تحديث الإقليم." },
  readOnly: { fa: "برای افزودن یا ویرایش به نقش write نیاز دارید.", en: "A write role is required to add or edit.", ar: "يلزم دور كتابة للإضافة أو التعديل." },
  errorTitle: { fa: "خطا", en: "Error", ar: "خطأ" },
  registryNote: {
    fa: "این فهرست، ثبت‌نام موجودیت‌محور قلمرو (ADR-0014) است: نوع‌دار، سلسله‌مراتبی و کدآدرس‌پذیر. تحلیل مکانی کامل GIS هنوز پیاده نشده است و هیچ ادعای GISی نمی‌شود.",
    en: "This is the entity-based Territory Registry (ADR-0014): typed, hierarchical, code-addressable. Full GIS spatial analysis is not implemented and no GIS capability is claimed.",
    ar: "هذا سجل الأقاليم المعتمد على الكيانات: مُنوَّع وهرمي وقابل للعنونة. التحليل المكاني الكامل غير منفذ ولا يُدَّعى.",
  },
};

const TERRITORY_TYPES = [
  { value: "farm", fa: "مزرعه", en: "Farm", ar: "مزرعة" },
  { value: "pasture", fa: "مرتع", en: "Pasture", ar: "مرعى" },
  { value: "watershed", fa: "حوزه آبخیز", en: "Watershed", ar: "حوض مائي" },
  { value: "village_area", fa: "حریم روستا", en: "Village area", ar: "منطقة قرية" },
  { value: "protected_area", fa: "منطقه حفاظت‌شده", en: "Protected area", ar: "منطقة محمية" },
  { value: "restoration_area", fa: "سطح احیا", en: "Restoration area", ar: "منطقة إعادة التأهيل" },
  { value: "community", fa: "جامعه محلی", en: "Community", ar: "مجتمع محلي" },
  { value: "other", fa: "سایر", en: "Other", ar: "أخرى" },
] as const;

const WRITE_ROLES = new Set(["owner", "admin", "manager"]);

type TerritoryForm = {
  code: string;
  name: string;
  type: string;
  parentId: string;
  geom: string;
};
const EMPTY: TerritoryForm = { code: "", name: "", type: "", parentId: "", geom: "" };

function toForm(record: Territory): TerritoryForm {
  return {
    code: record.code,
    name: record.name,
    type: record.type,
    parentId: record.parentId ?? "",
    geom: record.geom ? JSON.stringify(record.geom) : "",
  };
}

/**
 * M01 Territories & Landscape — the entity-based Territory Registry UI
 * (blueprint §8, ADR-0014). UI → api-client → /v1/territories → SQLite.
 * Typed, hierarchical, code-addressable records with optional GeoJSON
 * geometry; no GIS capability is simulated beyond the registry contract.
 */
export function TerritoriesModule() {
  const { locale } = useI18n();
  const l = (value: Loc) => tl(value, locale);
  const { role } = useRealSession();
  const canWrite = WRITE_ROLES.has(role ?? "");
  const toast = useToast();

  const query = useTerritories();
  const create = useCreateTerritory();
  const update = useUpdateTerritory();

  const [editing, setEditing] = useState<Territory | "new" | null>(null);
  const [form, setForm] = useState<TerritoryForm>(EMPTY);
  const [errors, setErrors] = useState<{ name?: string; code?: string; type?: string; geom?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const rows = useMemo(() => query.data?.items ?? [], [query.data]);
  const parentOptions = useMemo(
    () => rows.filter((row) => (editing === "new" || (editing && row.id !== editing.id))),
    [rows, editing],
  );

  const openCreate = () => {
    setForm(EMPTY);
    setErrors({});
    setServerError(null);
    setEditing("new");
  };
  const openEdit = (record: Territory) => {
    setForm(toForm(record));
    setErrors({});
    setServerError(null);
    setEditing(record);
  };

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (form.name.trim().length < 2) next.name = l(L.nameRequired);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/u.test(form.code.trim())) next.code = l(L.codeRequired);
    if (!form.type) next.type = l(L.typeRequired);
    if (form.geom.trim() !== "") {
      try {
        const parsed = JSON.parse(form.geom) as { type?: string; coordinates?: unknown };
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || !["Point", "Polygon", "MultiPolygon"].includes(parsed.type ?? "") || parsed.coordinates == null) {
          next.geom = l(L.geomInvalid);
        }
      } catch {
        next.geom = l(L.geomInvalid);
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    setServerError(null);
    const geom = form.geom.trim() === "" ? null : (JSON.parse(form.geom) as Record<string, unknown>);
    const patch = { name: form.name.trim(), parentId: form.parentId || null, geom };
    try {
      if (editing === "new") {
        await create.mutateAsync({ code: form.code.trim(), type: form.type, ...patch });
        toast.push({ title: l(L.created), tone: "success" });
      } else if (editing) {
        await update.mutateAsync({ id: editing.id, patch });
        toast.push({ title: l(L.updated), tone: "success" });
      }
      setEditing(null);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : l(L.errorTitle));
    }
  };

  const toggleArchive = async (record: Territory) => {
    const to = record.status === "active" ? "archived" : "active";
    try {
      await update.mutateAsync({ id: record.id, patch: { status: to } });
      toast.push({ title: l(L.updated), tone: "success" });
    } catch (error) {
      toast.push({ title: error instanceof Error ? error.message : l(L.errorTitle), tone: "danger" });
    }
  };

  const typeLabel = (value: string) => {
    const found = TERRITORY_TYPES.find((entry) => entry.value === value);
    return found ? tl({ fa: found.fa, en: found.en, ar: found.ar }, locale) : value;
  };

  const coordsLabel = (record: Territory) => {
    if (record.geomProvenance?.source === "user_provided") return l(L.coordsUserProvided);
    return l(L.coordsAwaiting);
  };

  const busy = create.isPending || update.isPending;

  return (
    <div className="pl-stack">
      <header className="pl-pageHead">
        <div>
          <p className="pl-eyebrow">{l(L.eyebrow)}</p>
          <h1>{l(L.title)}</h1>
        </div>
        {canWrite ? (
          <div className="pl-pageActions">
            <Button onClick={openCreate}>{l(L.add)}</Button>
          </div>
        ) : (
          <Badge tone="neutral">{l(L.readOnly)}</Badge>
        )}
      </header>

      <ApiBoundary state={query}>
        {rows.length === 0 ? (
          <ApiEmpty />
        ) : (
          <Card>
            <CardBody className="!p-0">
              <div className="pl-tableWrap">
                <table className="pl-table">
                  <thead>
                    <tr>
                      <th>{l(L.code)}</th>
                      <th>{l(L.name)}</th>
                      <th>{l(L.type)}</th>
                      <th>{l(L.parent)}</th>
                      <th>{l(L.coords)}</th>
                      <th>{l(L.status)}</th>
                      {canWrite ? <th><span className="sr-only">{l(L.actions)}</span></th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((record) => (
                      <tr key={record.id}>
                        <td><code>{record.code}</code></td>
                        <td><span className="pl-rowTitle">{record.name}</span></td>
                        <td>{typeLabel(record.type)}</td>
                        <td>{record.parentId ? rows.find((r) => r.id === record.parentId)?.name ?? record.parentId : "—"}</td>
                        <td>
                          <Badge tone={record.geomProvenance?.source === "user_provided" ? "success" : "neutral"}>{coordsLabel(record)}</Badge>
                        </td>
                        <td><Badge tone={record.status === "active" ? "success" : "neutral"}>{record.status}</Badge></td>
                        {canWrite ? (
                          <td className="pl-actionsCell">
                            <Button variant="ghost" size="sm" onClick={() => openEdit(record)}>{l(L.edit)}</Button>
                            <Button variant="ghost" size="sm" onClick={() => void toggleArchive(record)}>
                              {record.status === "active" ? l(L.archive) : l(L.restore)}
                            </Button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>
        )}
      </ApiBoundary>

      <p className="pl-note">{l(L.registryNote)}</p>

      <p className="pl-note">{l(L.coordsNote)}</p>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? l(L.createTitle) : l(L.editTitle)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>{l(L.cancel)}</Button>
            <Button onClick={() => void submit()} disabled={busy}>{l(L.save)}</Button>
          </>
        }
      >
        <div className="pl-stack">
          {serverError ? <FormAlert title={l(L.errorTitle)}>{serverError}</FormAlert> : null}
          <FormRow label={l(L.code)} field="territory-code" required error={errors.code} hint={l(L.codeHint)}>
            {(props) => (
              <Input
                {...props}
                value={form.code}
                disabled={editing !== "new"}
                placeholder="DASHT-OMID-01"
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              />
            )}
          </FormRow>
          <FormRow label={l(L.name)} field="territory-name" required error={errors.name}>
            {(props) => <Input {...props} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.type)} field="territory-type" required error={errors.type}>
            {(props) => (
              <select
                {...props}
                value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              >
                <option value="">—</option>
                {TERRITORY_TYPES.map((entry) => (
                  <option key={entry.value} value={entry.value}>{tl({ fa: entry.fa, en: entry.en, ar: entry.ar }, locale)}</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={l(L.parent)} field="territory-parent">
            {(props) => (
              <select
                {...props}
                value={form.parentId}
                onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))}
              >
                <option value="">—</option>
                {parentOptions.map((row) => (
                  <option key={row.id} value={row.id}>{row.name} ({row.code})</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={l(L.geom)} field="territory-geom" error={errors.geom}>
            {(props) => (
              <textarea
                {...props}
                rows={3}
                value={form.geom}
                placeholder='{"type": "Polygon", "coordinates": [[[51.0, 35.7], …]]}'
                onChange={(e) => setForm((f) => ({ ...f, geom: e.target.value }))}
              />
            )}
          </FormRow>
        </div>
      </Dialog>
    </div>
  );
}
