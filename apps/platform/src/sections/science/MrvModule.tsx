import { useMemo, useState } from "react";
import { useI18n } from "@eco-nojin/i18n";
import { useRealSession } from "@eco-nojin/auth-client";
import { Badge, Button, Card, CardBody, Dialog, FormAlert, FormRow, Input, Tabs, useToast } from "@eco-nojin/ui";
import { ApiBoundary, ApiEmpty } from "../../components/ApiState";
import {
  useCreateMrvBaseline,
  useCreateMrvEvidence,
  useCreateMrvIndicator,
  useCreateMrvPlan,
  useCreateMrvReport,
  useIssueMrvReport,
  useMrvBaselines,
  useMrvEvidence,
  useMrvIndicators,
  useMrvPlans,
  useMrvReports,
  useMrvVerifications,
  useTransitionMrvPlan,
  useUpdateMrvIndicator,
  useUpdateMrvReport,
  useVerifyMrvReport,
} from "../../services/hooks";
import { t as tl } from "../../content/ui";

type Loc = { fa: string; en: string; ar: string };

const L = {
  eyebrow: { fa: "زنجیره پایش، گزارش و راستی‌آزمایی از API واقعی", en: "Monitoring, Reporting & Verification chain from the live API", ar: "سلسلة الرصد وإعداد التقارير والتحقق من الـ API الحقيقي" },
  title: { fa: "پایش و راستی‌آزمایی (MRV)", en: "MRV Workspace", ar: "مساحة عمل الرصد والتحقق" },
  note: {
    fa: "زنجیره MRV در کد اجرا می‌شود: هر مقدار گزارش باید به شواهدِ همان شاخص با واحد منطبق استناد کند و راستی‌آزمایی باید مستقل از نویسنده و صادرکننده باشد. خروجی این زیرسیستم اعتبار کربن قابل معامله نیست و هیچ مدل علمی اعتبارسنجی علمی‌شده وجود ندارد.",
    en: "The MRV chain is enforced in code: every reported value must cite evidence of its own indicator with a matching unit, and verification must be independent of the author and issuer. This subsystem produces no tradeable carbon credit and no scientifically validated model exists.",
    ar: "تُنفَّذ سلسلة MRV في الشيفرة: يجب أن يستند كل قيمة مُبلَّغة إلى أدلة المؤشر نفسه بوحدة مطابقة، ويجب أن يكون التحقق مستقلاً. لا تنتج هذه المنظومة اعتماد كربون قابل للتداول.",
  },
  add: { fa: "افزودن", en: "Add", ar: "إضافة" },
  issue: { fa: "صدور", en: "Issue", ar: "إصدار" },
  verify: { fa: "راستی‌آزمایی", en: "Verify", ar: "تحقق" },
  values: { fa: "مقادیر", en: "Values", ar: "القيم" },
  activate: { fa: "فعال‌سازی", en: "Activate", ar: "تنشيط" },
  close: { fa: "بستن", en: "Close", ar: "إغلاق" },
  archive: { fa: "آرشیو", en: "Archive", ar: "أرشفة" },
  cancel: { fa: "انصراف", en: "Cancel", ar: "إلغاء" },
  save: { fa: "ذخیره", en: "Save", ar: "حفظ" },
  confirm: { fa: "تأیید", en: "Confirm", ar: "تأكيد" },
  errorTitle: { fa: "خطا", en: "Error", ar: "خطأ" },
  readOnly: { fa: "برای ثبت یا تغییر به نقش write نیاز دارید.", en: "A write role is required to create or change records.", ar: "يلزم دور كتابة لإنشاء السجلات أو تغييرها." },
  status: { fa: "وضعیت", en: "Status", ar: "الحالة" },
  actions: { fa: "عملیات", en: "Actions", ar: "الإجراءات" },
  created: { fa: "ثبت شد.", en: "Recorded.", ar: "تم التسجيل." },
  updated: { fa: "به‌روزرسانی شد.", en: "Updated.", ar: "تم التحديث." },
  issued: { fa: "گزارش صادر شد؛ برای راستی‌آزمایی مستقل آماده است.", en: "Report issued; ready for independent verification.", ar: "تم إصدار التقرير؛ جاهز للتحقق المستقل." },
  verified: { fa: "راستی‌آزمایی ثبت شد.", en: "Verification recorded.", ar: "تم تسجيل التحقق." },
  tabIndicators: { fa: "شاخص‌ها", en: "Indicators", ar: "المؤشرات" },
  tabBaselines: { fa: "مبناهای اولیه", en: "Baselines", ar: "خطوط الأساس" },
  tabPlans: { fa: "برنامه‌های پایش", en: "Monitoring plans", ar: "خطط المراقبة" },
  tabEvidence: { fa: "شواهد", en: "Evidence", ar: "الأدلة" },
  tabReports: { fa: "گزارش‌ها", en: "Reports", ar: "التقارير" },
  /* indicator fields */
  code: { fa: "کد یکتا", en: "Unique code", ar: "الرمز الفريد" },
  codeHint: { fa: "حروف، رقم، نقطه، خط تیره یا زیرخط (۲ تا ۴۰ نویسه)", en: "Letters, digits, dot, dash or underscore (2–40 chars)", ar: "حروف وأرقام ونقطة وشرطة (٢–٤٠ حرفًا)" },
  name: { fa: "نام", en: "Name", ar: "الاسم" },
  unit: { fa: "واحد", en: "Unit", ar: "الوحدة" },
  unitHint: { fa: "واحد شاخص پس از ثبت تغییرناپذیر است؛ تغییر آن همه مقادیر گزارش‌شده را بی‌اعتبار می‌کند.", en: "The indicator unit is immutable after creation; changing it would invalidate every value already reported.", ar: "وحدة المؤشر غير قابلة للتغيير بعد الإنشاء." },
  method: { fa: "روش اندازه‌گیری", en: "Measurement method", ar: "طريقة القياس" },
  source: { fa: "منبع داده", en: "Data source", ar: "مصدر البيانات" },
  period: { fa: "دوره اندازه‌گیری", en: "Measurement period", ar: "فترة القياس" },
  limits: { fa: "محدودیت‌ها (اختیاری)", en: "Limits (optional)", ar: "الحدود (اختياري)" },
  /* baseline fields */
  formTitle: { fa: "عنوان", en: "Title", ar: "العنوان" },
  asOf: { fa: "تاریخ مبنای اولیه", en: "As-of date", ar: "تاريخ الأساس" },
  territory: { fa: "قلمرو", en: "Territory", ar: "الإقليم" },
  notes: { fa: "یادداشت‌ها", en: "Notes", ar: "الملاحظات" },
  itemsCount: { fa: "موارد", en: "Items", ar: "البنود" },
  itemsSection: { fa: "موارد پایه (اختیاری)", en: "Baseline items (optional)", ar: "بنود الأساس (اختياري)" },
  itemsHint: {
    fa: "حداکثر ۱۰۰ مورد؛ هر مورد نیازمند موضوع، مقدار عددی و واحد است. سطرهای کاملاً خالی هنگام ذخیره نادیده گرفته می‌شوند.",
    en: "Up to 100 items; each needs a topic, a numeric value and a unit. Completely empty rows are dropped on save.",
    ar: "حتى ١٠٠ بند؛ كل بند يحتاج موضوعًا وقيمة رقمية ووحدة. الصفوف الفارغة تمامًا تُهمل عند الحفظ.",
  },
  itemsInvalid: { fa: "هر مورد باید موضوع، مقدار عددی و واحد داشته باشد.", en: "Every item needs a topic, a numeric value and a unit.", ar: "كل بند يحتاج إلى موضوع وقيمة رقمية ووحدة." },
  addItem: { fa: "افزودن مورد", en: "Add item", ar: "إضافة بند" },
  removeItem: { fa: "حذف مورد", en: "Remove item", ar: "إزالة البند" },
  itemTopic: { fa: "موضوع", en: "Topic", ar: "الموضوع" },
  itemValue: { fa: "مقدار", en: "Value", ar: "القيمة" },
  itemUnit: { fa: "واحد", en: "Unit", ar: "الوحدة" },
  itemSource: { fa: "منبع", en: "Source", ar: "المصدر" },
  itemMethod: { fa: "روش (اختیاری)", en: "Method (optional)", ar: "الطريقة (اختياري)" },
  itemQuality: { fa: "کیفیت (اختیاری)", en: "Quality (optional)", ar: "الجودة (اختياري)" },
  /* plan fields */
  indicator: { fa: "شاخص", en: "Indicator", ar: "المؤشر" },
  frequency: { fa: "تواتر پایش", en: "Frequency", ar: "التكرار" },
  startDate: { fa: "تاریخ شروع", en: "Start date", ar: "تاريخ البدء" },
  endDate: { fa: "تاریخ پایان (اختیاری)", en: "End date (optional)", ar: "تاريخ الانتهاء (اختياري)" },
  /* evidence fields */
  kind: { fa: "نوع شاهد", en: "Evidence kind", ar: "نوع الدليل" },
  plan: { fa: "برنامه پایش (اختیاری)", en: "Monitoring plan (optional)", ar: "خطة المراقبة (اختياري)" },
  collectedAt: { fa: "تاریخ گردآوری", en: "Collected at", ar: "تاريخ الجمع" },
  sourceRef: { fa: "ارجاع منبع", en: "Source reference", ar: "مرجع المصدر" },
  location: { fa: "موقعیت", en: "Location", ar: "الموقع" },
  quality: { fa: "کیفیت", en: "Quality", ar: "الجودة" },
  /* report fields */
  periodStart: { fa: "شروع دوره گزارش", en: "Period start", ar: "بداية الفترة" },
  periodEnd: { fa: "پایان دوره گزارش", en: "Period end", ar: "نهاية الفترة" },
  summary: { fa: "خلاصه", en: "Summary", ar: "الملخص" },
  value: { fa: "مقدار", en: "Value", ar: "القيمة" },
  evidence: { fa: "شواهد پشتیبان", en: "Supporting evidence", ar: "الأدلة الداعمة" },
  evidenceHint: { fa: "هر مقدار باید به شواهدِ همان شاخص استناد کند؛ بدون شاهد، صدور گزارش رد می‌شود.", en: "Every value must cite evidence of the same indicator; issuing without evidence is rejected by the gate.", ar: "يجب أن يستند كل قيمة إلى أدلة المؤشر نفسه." },
  verdict: { fa: "نتیجه", en: "Verdict", ar: "النتيجة" },
  verifyNote: { fa: "یادداشت بازبین", en: "Reviewer notes", ar: "ملاحظات المراجع" },
  independenceHint: {
    fa: "راستی‌آزمایی باید مستقل باشد: بازبین نباید نویسنده یا صادرکننده گزارش باشد.",
    en: "Verification must be independent: the reviewer cannot be the report author or issuer.",
    ar: "يجب أن يكون التحقق مستقلاً: لا يمكن للمراجع أن يكون مؤلف التقرير أو مصدره.",
  },
};

const INDICATOR_SOURCES = [
  { value: "measurement", fa: "اندازه‌گیری", en: "Measurement", ar: "قياس" },
  { value: "estimate", fa: "برآورد", en: "Estimate", ar: "تقدير" },
  { value: "model", fa: "مدل", en: "Model", ar: "نموذج" },
  { value: "satellite", fa: "ماهواره", en: "Satellite", ar: "قمر صناعي" },
  { value: "sensor", fa: "سنسور", en: "Sensor", ar: "مستشعر" },
  { value: "user_entry", fa: "ورود کاربر", en: "User entry", ar: "إدخال المستخدم" },
] as const;

const EVIDENCE_KINDS = [
  { value: "measurement", fa: "اندازه‌گیری", en: "Measurement", ar: "قياس" },
  { value: "photo", fa: "عکس", en: "Photo", ar: "صورة" },
  { value: "document", fa: "سند", en: "Document", ar: "مستند" },
  { value: "report", fa: "گزارش", en: "Report", ar: "تقرير" },
  { value: "satellite_data", fa: "داده ماهواره‌ای", en: "Satellite data", ar: "بيانات الأقمار" },
  { value: "sensor_data", fa: "داده سنسور", en: "Sensor data", ar: "بيانات المستشعرات" },
  { value: "field_observation", fa: "مشاهده میدانی", en: "Field observation", ar: "ملاحظة ميدانية" },
  { value: "scientific_run", fa: "اجرای علمی", en: "Scientific run", ar: "تشغيل علمي" },
  { value: "operations_log", fa: "سجل عملیات", en: "Operations log", ar: "سجل العمليات" },
] as const;

const VERDICTS = [
  { value: "verified", fa: "راستی‌آزمایی‌شده", en: "Verified", ar: "مُتحقق" },
  { value: "rejected", fa: "رد‌شده", en: "Rejected", ar: "مرفوض" },
  { value: "needs_more_evidence", fa: "نیازمند شواهد بیشتر", en: "Needs more evidence", ar: "يحتاج مزيداً من الأدلة" },
] as const;

const WRITE_ROLES = new Set(["owner", "admin", "manager"]);

const isoDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/u.test(value) && !Number.isNaN(Date.parse(value));
const codeOk = (value: string) => /^[A-Za-z0-9][A-Za-z0-9._-]{1,39}$/u.test(value);

/** Draft row of the baseline items editor — `value` stays a string until submit (§21.1 item shape). */
type BaselineItemDraft = { topic: string; value: string; unit: string; source: string; method: string; quality: string };

const emptyBaselineItem = (): BaselineItemDraft => ({ topic: "", value: "", unit: "", source: "user_entry", method: "", quality: "" });

function selectLabel(items: ReadonlyArray<{ value: string; fa: string; en: string; ar: string }>, locale: string, value: string): string {
  const found = items.find((entry) => entry.value === value);
  return found ? tl({ fa: found.fa, en: found.en, ar: found.ar }, locale) : value;
}

/**
 * MRV Workspace — the Monitoring → Reporting → Verification chain UI
 * (blueprint §20–21, Vertical Slice 6, ADR-0014). UI → api-client →
 * /v1/mrv/* → SQLite. The gates live in the backend (evidence-cited values,
 * unit match, independent verification); this page surfaces them honestly and
 * never presents an MRV report as a tradeable carbon claim.
 */
export function MrvModule() {
  const { locale } = useI18n();
  const l = (value: Loc) => tl(value, locale);
  const { role } = useRealSession();
  const canWrite = WRITE_ROLES.has(role ?? "");
  const toast = useToast();

  const indicators = useMrvIndicators();
  const baselines = useMrvBaselines();
  const plans = useMrvPlans();
  const evidence = useMrvEvidence();
  const reports = useMrvReports();

  const createIndicator = useCreateMrvIndicator();
  const updateIndicator = useUpdateMrvIndicator();
  const createBaseline = useCreateMrvBaseline();
  const createPlan = useCreateMrvPlan();
  const transitionPlan = useTransitionMrvPlan();
  const createEvidence = useCreateMrvEvidence();
  const createReport = useCreateMrvReport();
  const updateReport = useUpdateMrvReport();
  const issueReport = useIssueMrvReport();
  const verifyReport = useVerifyMrvReport();

  const indicatorRows = indicators.data?.items ?? [];
  const planRows = plans.data?.items ?? [];
  const evidenceRows = evidence.data?.items ?? [];

  const indicatorById = useMemo(() => new Map(indicatorRows.map((row) => [row.id, row])), [indicatorRows]);

  /* ------------------------------ dialogs ------------------------------ */
  const [dialog, setDialog] = useState<"indicator" | "baseline" | "plan" | "evidence" | "report" | "values" | "verify" | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [activeReportId, setActiveReportId] = useState<string | null>(null);

  const [indicatorForm, setIndicatorForm] = useState({ code: "", name: "", unit: "", method: "", source: "measurement", measurementPeriod: "", limits: "" });
  const [indicatorErrors, setIndicatorErrors] = useState<{ code?: string; name?: string; unit?: string; method?: string; measurementPeriod?: string }>({});

  const [baselineForm, setBaselineForm] = useState<{ title: string; asOf: string; territoryId: string; notes: string; items: BaselineItemDraft[] }>({ title: "", asOf: "", territoryId: "", notes: "", items: [] });
  const [baselineErrors, setBaselineErrors] = useState<{ title?: string; asOf?: string; items?: string }>({});

  const [planForm, setPlanForm] = useState({ indicatorId: "", frequency: "", startDate: "", endDate: "" });
  const [planErrors, setPlanErrors] = useState<{ indicatorId?: string; frequency?: string; startDate?: string }>({});

  const [evidenceForm, setEvidenceForm] = useState({ indicatorId: "", planId: "", kind: "measurement", collectedAt: "", sourceRef: "", location: "", quality: "" });
  const [evidenceErrors, setEvidenceErrors] = useState<{ indicatorId?: string; collectedAt?: string }>({});

  const [reportForm, setReportForm] = useState({ title: "", periodStart: "", periodEnd: "", summary: "" });
  const [reportErrors, setReportErrors] = useState<{ title?: string; period?: string }>({});

  const [valueForm, setValueForm] = useState({ indicatorId: "", value: "" });
  const [valueErrors, setValueErrors] = useState<{ indicatorId?: string; value?: string; evidence?: string }>({});
  const [selectedEvidence, setSelectedEvidence] = useState<string[]>([]);

  const [verifyForm, setVerifyForm] = useState<{ verdict: "verified" | "rejected" | "needs_more_evidence"; notes: string }>({ verdict: "verified", notes: "" });

  const closeDialog = () => {
    setDialog(null);
    setServerError(null);
  };

  const fail = (error: unknown) => {
    setServerError(error instanceof Error ? error.message : l(L.errorTitle));
  };

  const openValues = (reportId: string) => {
    setActiveReportId(reportId);
    setValueForm({ indicatorId: "", value: "" });
    setSelectedEvidence([]);
    setValueErrors({});
    setDialog("values");
  };
  const openVerify = (reportId: string) => {
    setActiveReportId(reportId);
    setVerifyForm({ verdict: "verified", notes: "" });
    setDialog("verify");
  };

  /* ------------------------------ submits ------------------------------ */
  const submitIndicator = async () => {
    const next: typeof indicatorErrors = {};
    if (!codeOk(indicatorForm.code.trim())) next.code = l(L.codeHint);
    if (indicatorForm.name.trim().length < 2) next.name = l(L.name);
    if (!indicatorForm.unit.trim()) next.unit = l(L.unit);
    if (!indicatorForm.method.trim()) next.method = l(L.method);
    if (!indicatorForm.measurementPeriod.trim()) next.measurementPeriod = l(L.period);
    setIndicatorErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await createIndicator.mutateAsync({
        code: indicatorForm.code.trim(),
        name: indicatorForm.name.trim(),
        unit: indicatorForm.unit.trim(),
        method: indicatorForm.method.trim(),
        source: indicatorForm.source,
        measurementPeriod: indicatorForm.measurementPeriod.trim(),
        limits: indicatorForm.limits.trim() || null,
      });
      toast.push({ title: l(L.created), tone: "success" });
      setIndicatorForm({ code: "", name: "", unit: "", method: "", source: "measurement", measurementPeriod: "", limits: "" });
      closeDialog();
    } catch (error) {
      fail(error);
    }
  };

  const submitBaseline = async () => {
    const next: typeof baselineErrors = {};
    if (baselineForm.title.trim().length < 2) next.title = l(L.formTitle);
    if (!isoDate(baselineForm.asOf)) next.asOf = l(L.asOf);
    // Baseline items mirror the backend validation (§21.1): a row is either
    // fully empty (dropped on save) or complete — topic (≤80), a finite
    // numeric value and a unit (≤20); method/quality are optional (≤120).
    // At most 100 items reach the API; the editor cannot add beyond that.
    const items = baselineForm.items
      .map((item) => ({ topic: item.topic.trim(), value: item.value.trim(), unit: item.unit.trim(), source: item.source, method: item.method.trim(), quality: item.quality.trim() }))
      .filter((item) => item.topic !== "" || item.value !== "" || item.unit !== "" || item.method !== "" || item.quality !== "");
    for (const item of items) {
      const value = Number(item.value);
      if (!item.topic || item.topic.length > 80 || item.value === "" || !Number.isFinite(value) || !item.unit || item.unit.length > 20 || item.method.length > 120 || item.quality.length > 120) {
        next.items = l(L.itemsInvalid);
        break;
      }
    }
    setBaselineErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await createBaseline.mutateAsync({
        title: baselineForm.title.trim(),
        asOf: baselineForm.asOf,
        territoryId: baselineForm.territoryId || null,
        notes: baselineForm.notes.trim() || null,
        items: items.map((item) => ({ topic: item.topic, value: Number(item.value), unit: item.unit, source: item.source, method: item.method || null, quality: item.quality || null })),
      });
      toast.push({ title: l(L.created), tone: "success" });
      setBaselineForm({ title: "", asOf: "", territoryId: "", notes: "", items: [] });
      closeDialog();
    } catch (error) {
      fail(error);
    }
  };

  const submitPlan = async () => {
    const next: typeof planErrors = {};
    if (!planForm.indicatorId) next.indicatorId = l(L.indicator);
    if (!planForm.frequency.trim()) next.frequency = l(L.frequency);
    if (!isoDate(planForm.startDate)) next.startDate = l(L.startDate);
    setPlanErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await createPlan.mutateAsync({
        indicatorId: planForm.indicatorId,
        frequency: planForm.frequency.trim(),
        startDate: planForm.startDate,
        endDate: planForm.endDate || null,
      });
      toast.push({ title: l(L.created), tone: "success" });
      setPlanForm({ indicatorId: "", frequency: "", startDate: "", endDate: "" });
      closeDialog();
    } catch (error) {
      fail(error);
    }
  };

  const submitEvidence = async () => {
    const next: typeof evidenceErrors = {};
    if (!evidenceForm.indicatorId) next.indicatorId = l(L.indicator);
    if (!isoDate(evidenceForm.collectedAt)) next.collectedAt = l(L.collectedAt);
    setEvidenceErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await createEvidence.mutateAsync({
        indicatorId: evidenceForm.indicatorId,
        planId: evidenceForm.planId || null,
        kind: evidenceForm.kind,
        collectedAt: evidenceForm.collectedAt,
        sourceRef: evidenceForm.sourceRef.trim() || null,
        location: evidenceForm.location.trim() || null,
        quality: evidenceForm.quality.trim() || null,
      });
      toast.push({ title: l(L.created), tone: "success" });
      setEvidenceForm({ indicatorId: "", planId: "", kind: "measurement", collectedAt: "", sourceRef: "", location: "", quality: "" });
      closeDialog();
    } catch (error) {
      fail(error);
    }
  };

  const submitReport = async () => {
    const next: typeof reportErrors = {};
    if (reportForm.title.trim().length < 2) next.title = l(L.formTitle);
    if (!isoDate(reportForm.periodStart) || !isoDate(reportForm.periodEnd) || reportForm.periodEnd < reportForm.periodStart) {
      next.period = `${l(L.periodStart)} / ${l(L.periodEnd)}`;
    }
    setReportErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await createReport.mutateAsync({
        title: reportForm.title.trim(),
        periodStart: reportForm.periodStart,
        periodEnd: reportForm.periodEnd,
        summary: reportForm.summary.trim() || null,
      });
      toast.push({ title: l(L.created), tone: "success" });
      setReportForm({ title: "", periodStart: "", periodEnd: "", summary: "" });
      closeDialog();
    } catch (error) {
      fail(error);
    }
  };

  const submitValue = async () => {
    const active = reports.data?.items.find((r) => r.id === activeReportId);
    if (!active) return;
    const next: typeof valueErrors = {};
    const indicator = indicatorById.get(valueForm.indicatorId);
    const value = Number(valueForm.value);
    if (!indicator) next.indicatorId = l(L.indicator);
    if (!Number.isFinite(value) || value < 0) next.value = l(L.value);
    if (selectedEvidence.length === 0) next.evidence = l(L.evidence);
    setValueErrors(next);
    if (Object.keys(next).length > 0) return;
    try {
      await updateReport.mutateAsync({
        id: active.id,
        patch: {
          values: [
            ...active.values,
            { indicatorId: valueForm.indicatorId, value, unit: indicator?.unit ?? "", evidenceIds: selectedEvidence },
          ],
        },
      });
      toast.push({ title: l(L.updated), tone: "success" });
      closeDialog();
    } catch (error) {
      fail(error);
    }
  };

  const doIssue = async (reportId: string) => {
    setServerError(null);
    try {
      await issueReport.mutateAsync(reportId);
      toast.push({ title: l(L.issued), tone: "success" });
    } catch (error) {
      toast.push({ title: error instanceof Error ? error.message : l(L.errorTitle), tone: "danger" });
    }
  };

  const submitVerify = async () => {
    const reportId = activeReportId;
    if (!reportId) return;
    try {
      await verifyReport.mutateAsync({ id: reportId, verdict: verifyForm.verdict, notes: verifyForm.notes.trim() || null });
      toast.push({ title: l(L.verified), tone: "success" });
      closeDialog();
    } catch (error) {
      fail(error);
    }
  };

  const doTransitionPlan = async (planId: string, to: "active" | "closed") => {
    try {
      await transitionPlan.mutateAsync({ id: planId, to });
      toast.push({ title: l(L.updated), tone: "success" });
    } catch (error) {
      toast.push({ title: error instanceof Error ? error.message : l(L.errorTitle), tone: "danger" });
    }
  };

  const doArchiveIndicator = async (indicatorId: string) => {
    try {
      await updateIndicator.mutateAsync({ id: indicatorId, patch: { status: "archived" } });
      toast.push({ title: l(L.updated), tone: "success" });
    } catch (error) {
      toast.push({ title: error instanceof Error ? error.message : l(L.errorTitle), tone: "danger" });
    }
  };

  const busy = createIndicator.isPending || createBaseline.isPending || createPlan.isPending || createEvidence.isPending || createReport.isPending || updateReport.isPending || issueReport.isPending || verifyReport.isPending;
  const evidenceForActiveIndicator = evidenceRows.filter((row) => row.indicatorId === valueForm.indicatorId);
  const activeReport = reports.data?.items.find((r) => r.id === activeReportId) ?? null;
  // The verification trail of the report under review — surfaced in the verify
  // dialog so the independent-review history stays visible (blueprint §21.4).
  const verifications = useMrvVerifications(activeReportId ?? "");

  /* ------------------------------- tabs -------------------------------- */
  const tabs = [
    {
      id: "indicators",
      label: l(L.tabIndicators),
      content: (
        <div className="pl-stack">
          <div className="pl-pageActions">
            {canWrite ? <Button onClick={() => { setServerError(null); setDialog("indicator"); }}>{l(L.add)}</Button> : <Badge tone="neutral">{l(L.readOnly)}</Badge>}
          </div>
          <ApiBoundary state={indicators}>
            {indicatorRows.length === 0 ? (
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
                          <th>{l(L.unit)}</th>
                          <th>{l(L.source)}</th>
                          <th>{l(L.period)}</th>
                          <th>{l(L.status)}</th>
                          {canWrite ? <th aria-label={l(L.archive)} /> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {indicatorRows.map((row) => (
                          <tr key={row.id}>
                            <td><code>{row.code}</code></td>
                            <td><span className="pl-rowTitle">{row.name}</span></td>
                            <td>{row.unit}</td>
                            <td>{selectLabel(INDICATOR_SOURCES, locale, row.source)}</td>
                            <td>{row.measurementPeriod}</td>
                            <td><Badge tone={row.status === "defined" ? "success" : "neutral"}>{row.status}</Badge></td>
                            {canWrite ? (
                              <td className="pl-actionsCell">
                                {row.status === "defined" ? (
                                  <Button variant="ghost" size="sm" onClick={() => void doArchiveIndicator(row.id)}>{l(L.archive)}</Button>
                                ) : null}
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
        </div>
      ),
    },
    {
      id: "baselines",
      label: l(L.tabBaselines),
      content: (
        <div className="pl-stack">
          <div className="pl-pageActions">
            {canWrite ? <Button onClick={() => { setServerError(null); setDialog("baseline"); }}>{l(L.add)}</Button> : <Badge tone="neutral">{l(L.readOnly)}</Badge>}
          </div>
          <ApiBoundary state={baselines}>
            {(baselines.data?.items ?? []).length === 0 ? (
              <ApiEmpty />
            ) : (
              <Card>
                <CardBody className="!p-0">
                  <div className="pl-tableWrap">
                    <table className="pl-table">
                      <thead>
                        <tr>
                          <th>{l(L.formTitle)}</th>
                          <th>{l(L.asOf)}</th>
                          <th>{l(L.territory)}</th>
                          <th>{l(L.itemsCount)}</th>
                          <th>{l(L.status)}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(baselines.data?.items ?? []).map((row) => (
                          <tr key={row.id}>
                            <td><span className="pl-rowTitle">{row.title}</span></td>
                            <td>{row.asOf}</td>
                            <td>{row.territoryId ?? "—"}</td>
                            <td title={row.items.map((item) => `${item.topic} = ${item.value} ${item.unit}`).join(" · ")}>{row.items.length}</td>
                            <td><Badge tone="neutral">{row.status}</Badge></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardBody>
              </Card>
            )}
          </ApiBoundary>
        </div>
      ),
    },
    {
      id: "plans",
      label: l(L.tabPlans),
      content: (
        <div className="pl-stack">
          <div className="pl-pageActions">
            {canWrite ? <Button onClick={() => { setServerError(null); setDialog("plan"); }}>{l(L.add)}</Button> : <Badge tone="neutral">{l(L.readOnly)}</Badge>}
          </div>
          <ApiBoundary state={plans}>
            {planRows.length === 0 ? (
              <ApiEmpty />
            ) : (
              <Card>
                <CardBody className="!p-0">
                  <div className="pl-tableWrap">
                    <table className="pl-table">
                      <thead>
                        <tr>
                          <th>{l(L.indicator)}</th>
                          <th>{l(L.frequency)}</th>
                          <th>{l(L.startDate)}</th>
                          <th>{l(L.endDate)}</th>
                          <th>{l(L.status)}</th>
                          {canWrite ? <th aria-label={l(L.status)} /> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {planRows.map((row) => (
                          <tr key={row.id}>
                            <td>{indicatorById.get(row.indicatorId)?.name ?? row.indicatorId}</td>
                            <td>{row.frequency}</td>
                            <td>{row.startDate}</td>
                            <td>{row.endDate ?? "—"}</td>
                            <td><Badge tone={row.status === "active" ? "success" : row.status === "closed" ? "neutral" : "info"}>{row.status}</Badge></td>
                            {canWrite ? (
                              <td className="pl-actionsCell">
                                {row.status === "draft" ? <Button variant="ghost" size="sm" onClick={() => void doTransitionPlan(row.id, "active")}>{l(L.activate)}</Button> : null}
                                {row.status === "active" ? <Button variant="ghost" size="sm" onClick={() => void doTransitionPlan(row.id, "closed")}>{l(L.close)}</Button> : null}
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
        </div>
      ),
    },
    {
      id: "evidence",
      label: l(L.tabEvidence),
      content: (
        <div className="pl-stack">
          <div className="pl-pageActions">
            {canWrite ? <Button onClick={() => { setServerError(null); setDialog("evidence"); }}>{l(L.add)}</Button> : <Badge tone="neutral">{l(L.readOnly)}</Badge>}
          </div>
          <ApiBoundary state={evidence}>
            {evidenceRows.length === 0 ? (
              <ApiEmpty />
            ) : (
              <Card>
                <CardBody className="!p-0">
                  <div className="pl-tableWrap">
                    <table className="pl-table">
                      <thead>
                        <tr>
                          <th>{l(L.indicator)}</th>
                          <th>{l(L.kind)}</th>
                          <th>{l(L.collectedAt)}</th>
                          <th>{l(L.sourceRef)}</th>
                          <th>{l(L.location)}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {evidenceRows.map((row) => (
                          <tr key={row.id}>
                            <td>{indicatorById.get(row.indicatorId)?.name ?? row.indicatorId}</td>
                            <td>{selectLabel(EVIDENCE_KINDS, locale, row.kind)}</td>
                            <td>{row.collectedAt}</td>
                            <td>{row.sourceRef ?? "—"}</td>
                            <td>{row.location ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardBody>
              </Card>
            )}
          </ApiBoundary>
        </div>
      ),
    },
    {
      id: "reports",
      label: l(L.tabReports),
      content: (
        <div className="pl-stack">
          <div className="pl-pageActions">
            {canWrite ? <Button onClick={() => { setServerError(null); setDialog("report"); }}>{l(L.add)}</Button> : <Badge tone="neutral">{l(L.readOnly)}</Badge>}
          </div>
          <ApiBoundary state={reports}>
            {(reports.data?.items ?? []).length === 0 ? (
              <ApiEmpty />
            ) : (
              <Card>
                <CardBody className="!p-0">
                  <div className="pl-tableWrap">
                    <table className="pl-table">
                      <thead>
                        <tr>
                          <th>{l(L.formTitle)}</th>
                          <th>{l(L.periodStart)}</th>
                          <th>{l(L.periodEnd)}</th>
                          <th>{l(L.values)}</th>
                          <th>{l(L.status)}</th>
                          {canWrite ? <th aria-label={l(L.actions)} /> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {(reports.data?.items ?? []).map((row) => (
                          <tr key={row.id}>
                            <td><span className="pl-rowTitle">{row.title}</span></td>
                            <td>{row.periodStart}</td>
                            <td>{row.periodEnd}</td>
                            <td>{row.values.length}</td>
                            <td><Badge tone={row.status === "verified" ? "success" : row.status === "rejected" ? "danger" : row.status === "issued" ? "info" : "neutral"}>{row.status}</Badge></td>
                            {canWrite ? (
                              <td className="pl-actionsCell">
                                {row.status === "draft" ? (
                                  <>
                                    <Button variant="ghost" size="sm" onClick={() => openValues(row.id)}>{l(L.values)}</Button>
                                    <Button variant="ghost" size="sm" onClick={() => void doIssue(row.id)}>{l(L.issue)}</Button>
                                  </>
                                ) : null}
                                {row.status === "issued" ? (
                                  <Button variant="ghost" size="sm" onClick={() => openVerify(row.id)}>{l(L.verify)}</Button>
                                ) : null}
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
        </div>
      ),
    },
  ];

  return (
    <div className="pl-stack">
      <header className="pl-pageHead">
        <div>
          <p className="pl-eyebrow">{l(L.eyebrow)}</p>
          <h1>{l(L.title)}</h1>
        </div>
      </header>

      <p className="pl-note">{l(L.note)}</p>

      <Tabs items={tabs} label={l(L.title)} />

      {/* ------------------------- indicator dialog ------------------------- */}
      <Dialog
        open={dialog === "indicator"}
        onClose={closeDialog}
        title={l(L.tabIndicators)}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>{l(L.cancel)}</Button>
            <Button onClick={() => void submitIndicator()} disabled={busy}>{l(L.save)}</Button>
          </>
        }
      >
        <div className="pl-stack">
          {serverError ? <FormAlert title={l(L.errorTitle)}>{serverError}</FormAlert> : null}
          <FormRow label={l(L.code)} field="mrv-indicator-code" required error={indicatorErrors.code} hint={l(L.codeHint)}>
            {(props) => <Input {...props} value={indicatorForm.code} onChange={(e) => setIndicatorForm((f) => ({ ...f, code: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.name)} field="mrv-indicator-name" required error={indicatorErrors.name}>
            {(props) => <Input {...props} value={indicatorForm.name} onChange={(e) => setIndicatorForm((f) => ({ ...f, name: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.unit)} field="mrv-indicator-unit" required error={indicatorErrors.unit} hint={l(L.unitHint)}>
            {(props) => <Input {...props} value={indicatorForm.unit} onChange={(e) => setIndicatorForm((f) => ({ ...f, unit: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.method)} field="mrv-indicator-method" required error={indicatorErrors.method}>
            {(props) => <Input {...props} value={indicatorForm.method} onChange={(e) => setIndicatorForm((f) => ({ ...f, method: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.source)} field="mrv-indicator-source" required>
            {(props) => (
              <select {...props} value={indicatorForm.source} onChange={(e) => setIndicatorForm((f) => ({ ...f, source: e.target.value }))}>
                {INDICATOR_SOURCES.map((entry) => (
                  <option key={entry.value} value={entry.value}>{tl({ fa: entry.fa, en: entry.en, ar: entry.ar }, locale)}</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={l(L.period)} field="mrv-indicator-period" required error={indicatorErrors.measurementPeriod}>
            {(props) => <Input {...props} value={indicatorForm.measurementPeriod} onChange={(e) => setIndicatorForm((f) => ({ ...f, measurementPeriod: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.limits)} field="mrv-indicator-limits">
            {(props) => <Input {...props} value={indicatorForm.limits} onChange={(e) => setIndicatorForm((f) => ({ ...f, limits: e.target.value }))} />}
          </FormRow>
        </div>
      </Dialog>

      {/* ------------------------- baseline dialog -------------------------- */}
      <Dialog
        open={dialog === "baseline"}
        onClose={closeDialog}
        title={l(L.tabBaselines)}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>{l(L.cancel)}</Button>
            <Button onClick={() => void submitBaseline()} disabled={busy}>{l(L.save)}</Button>
          </>
        }
      >
        <div className="pl-stack">
          {serverError ? <FormAlert title={l(L.errorTitle)}>{serverError}</FormAlert> : null}
          <FormRow label={l(L.formTitle)} field="mrv-baseline-title" required error={baselineErrors.title}>
            {(props) => <Input {...props} value={baselineForm.title} onChange={(e) => setBaselineForm((f) => ({ ...f, title: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.asOf)} field="mrv-baseline-asof" required error={baselineErrors.asOf}>
            {(props) => <input {...props} type="date" value={baselineForm.asOf} onChange={(e) => setBaselineForm((f) => ({ ...f, asOf: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.territory)} field="mrv-baseline-territory">
            {(props) => (
              <input
                {...props}
                value={baselineForm.territoryId}
                placeholder="ter-…"
                onChange={(e) => setBaselineForm((f) => ({ ...f, territoryId: e.target.value }))}
              />
            )}
          </FormRow>
          <FormRow label={l(L.notes)} field="mrv-baseline-notes">
            {(props) => <textarea {...props} rows={3} value={baselineForm.notes} onChange={(e) => setBaselineForm((f) => ({ ...f, notes: e.target.value }))} />}
          </FormRow>
          <fieldset>
            <legend className="text-sm font-medium">{l(L.itemsSection)}</legend>
            <p className="pl-note">{l(L.itemsHint)}</p>
            {baselineErrors.items ? <p role="alert" className="text-2xs font-medium text-danger">{baselineErrors.items}</p> : null}
            <div className="pl-stack">
              {baselineForm.items.map((item, index) => (
                <div key={index} className="grid grid-cols-2 gap-2 rounded-lg border p-3 sm:grid-cols-3">
                  <FormRow label={`${l(L.itemTopic)} ${index + 1}`} field={`mrv-baseline-item-topic-${index}`} required>
                    {(props) => <Input {...props} value={item.topic} maxLength={80} onChange={(e) => setBaselineForm((f) => ({ ...f, items: f.items.map((row, i) => (i === index ? { ...row, topic: e.target.value } : row)) }))} />}
                  </FormRow>
                  <FormRow label={`${l(L.itemValue)} ${index + 1}`} field={`mrv-baseline-item-value-${index}`} required>
                    {(props) => <Input {...props} inputMode="decimal" value={item.value} onChange={(e) => setBaselineForm((f) => ({ ...f, items: f.items.map((row, i) => (i === index ? { ...row, value: e.target.value } : row)) }))} />}
                  </FormRow>
                  <FormRow label={`${l(L.itemUnit)} ${index + 1}`} field={`mrv-baseline-item-unit-${index}`} required>
                    {(props) => <Input {...props} value={item.unit} maxLength={20} onChange={(e) => setBaselineForm((f) => ({ ...f, items: f.items.map((row, i) => (i === index ? { ...row, unit: e.target.value } : row)) }))} />}
                  </FormRow>
                  <FormRow label={`${l(L.itemSource)} ${index + 1}`} field={`mrv-baseline-item-source-${index}`}>
                    {(props) => (
                      <select {...props} value={item.source} onChange={(e) => setBaselineForm((f) => ({ ...f, items: f.items.map((row, i) => (i === index ? { ...row, source: e.target.value } : row)) }))}>
                        {INDICATOR_SOURCES.map((entry) => (
                          <option key={entry.value} value={entry.value}>{selectLabel(INDICATOR_SOURCES, locale, entry.value)}</option>
                        ))}
                      </select>
                    )}
                  </FormRow>
                  <FormRow label={`${l(L.itemMethod)} ${index + 1}`} field={`mrv-baseline-item-method-${index}`}>
                    {(props) => <Input {...props} value={item.method} maxLength={120} onChange={(e) => setBaselineForm((f) => ({ ...f, items: f.items.map((row, i) => (i === index ? { ...row, method: e.target.value } : row)) }))} />}
                  </FormRow>
                  <FormRow label={`${l(L.itemQuality)} ${index + 1}`} field={`mrv-baseline-item-quality-${index}`}>
                    {(props) => <Input {...props} value={item.quality} maxLength={120} onChange={(e) => setBaselineForm((f) => ({ ...f, items: f.items.map((row, i) => (i === index ? { ...row, quality: e.target.value } : row)) }))} />}
                  </FormRow>
                  <div className="col-span-2 sm:col-span-3">
                    <Button variant="ghost" size="sm" onClick={() => setBaselineForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== index) }))}>{l(L.removeItem)}</Button>
                  </div>
                </div>
              ))}
              {baselineForm.items.length < 100 ? (
                <Button variant="secondary" size="sm" onClick={() => setBaselineForm((f) => ({ ...f, items: [...f.items, emptyBaselineItem()] }))}>{l(L.addItem)}</Button>
              ) : null}
            </div>
          </fieldset>
        </div>
      </Dialog>

      {/* ---------------------------- plan dialog --------------------------- */}
      <Dialog
        open={dialog === "plan"}
        onClose={closeDialog}
        title={l(L.tabPlans)}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>{l(L.cancel)}</Button>
            <Button onClick={() => void submitPlan()} disabled={busy}>{l(L.save)}</Button>
          </>
        }
      >
        <div className="pl-stack">
          {serverError ? <FormAlert title={l(L.errorTitle)}>{serverError}</FormAlert> : null}
          <FormRow label={l(L.indicator)} field="mrv-plan-indicator" required error={planErrors.indicatorId}>
            {(props) => (
              <select {...props} value={planForm.indicatorId} onChange={(e) => setPlanForm((f) => ({ ...f, indicatorId: e.target.value }))}>
                <option value="">—</option>
                {indicatorRows.filter((row) => row.status === "defined").map((row) => (
                  <option key={row.id} value={row.id}>{row.name} ({row.unit})</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={l(L.frequency)} field="mrv-plan-frequency" required error={planErrors.frequency}>
            {(props) => <Input {...props} value={planForm.frequency} placeholder="monthly / weekly / seasonal" onChange={(e) => setPlanForm((f) => ({ ...f, frequency: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.startDate)} field="mrv-plan-start" required error={planErrors.startDate}>
            {(props) => <input {...props} type="date" value={planForm.startDate} onChange={(e) => setPlanForm((f) => ({ ...f, startDate: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.endDate)} field="mrv-plan-end">
            {(props) => <input {...props} type="date" value={planForm.endDate} onChange={(e) => setPlanForm((f) => ({ ...f, endDate: e.target.value }))} />}
          </FormRow>
        </div>
      </Dialog>

      {/* --------------------------- evidence dialog ------------------------ */}
      <Dialog
        open={dialog === "evidence"}
        onClose={closeDialog}
        title={l(L.tabEvidence)}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>{l(L.cancel)}</Button>
            <Button onClick={() => void submitEvidence()} disabled={busy}>{l(L.save)}</Button>
          </>
        }
      >
        <div className="pl-stack">
          {serverError ? <FormAlert title={l(L.errorTitle)}>{serverError}</FormAlert> : null}
          <FormRow label={l(L.indicator)} field="mrv-evidence-indicator" required error={evidenceErrors.indicatorId}>
            {(props) => (
              <select {...props} value={evidenceForm.indicatorId} onChange={(e) => setEvidenceForm((f) => ({ ...f, indicatorId: e.target.value }))}>
                <option value="">—</option>
                {indicatorRows.map((row) => (
                  <option key={row.id} value={row.id}>{row.name} ({row.unit})</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={l(L.kind)} field="mrv-evidence-kind" required>
            {(props) => (
              <select {...props} value={evidenceForm.kind} onChange={(e) => setEvidenceForm((f) => ({ ...f, kind: e.target.value }))}>
                {EVIDENCE_KINDS.map((entry) => (
                  <option key={entry.value} value={entry.value}>{tl({ fa: entry.fa, en: entry.en, ar: entry.ar }, locale)}</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={l(L.plan)} field="mrv-evidence-plan">
            {(props) => (
              <select {...props} value={evidenceForm.planId} onChange={(e) => setEvidenceForm((f) => ({ ...f, planId: e.target.value }))}>
                <option value="">—</option>
                {planRows.map((row) => (
                  <option key={row.id} value={row.id}>{indicatorById.get(row.indicatorId)?.name ?? row.indicatorId} — {row.startDate}</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={l(L.collectedAt)} field="mrv-evidence-collected" required error={evidenceErrors.collectedAt}>
            {(props) => <input {...props} type="date" value={evidenceForm.collectedAt} onChange={(e) => setEvidenceForm((f) => ({ ...f, collectedAt: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.sourceRef)} field="mrv-evidence-sourceref">
            {(props) => <Input {...props} value={evidenceForm.sourceRef} onChange={(e) => setEvidenceForm((f) => ({ ...f, sourceRef: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.location)} field="mrv-evidence-location">
            {(props) => <Input {...props} value={evidenceForm.location} onChange={(e) => setEvidenceForm((f) => ({ ...f, location: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.quality)} field="mrv-evidence-quality">
            {(props) => <Input {...props} value={evidenceForm.quality} onChange={(e) => setEvidenceForm((f) => ({ ...f, quality: e.target.value }))} />}
          </FormRow>
        </div>
      </Dialog>

      {/* ---------------------------- report dialog ------------------------- */}
      <Dialog
        open={dialog === "report"}
        onClose={closeDialog}
        title={l(L.tabReports)}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>{l(L.cancel)}</Button>
            <Button onClick={() => void submitReport()} disabled={busy}>{l(L.save)}</Button>
          </>
        }
      >
        <div className="pl-stack">
          {serverError ? <FormAlert title={l(L.errorTitle)}>{serverError}</FormAlert> : null}
          <FormRow label={l(L.formTitle)} field="mrv-report-title" required error={reportErrors.title}>
            {(props) => <Input {...props} value={reportForm.title} onChange={(e) => setReportForm((f) => ({ ...f, title: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.periodStart)} field="mrv-report-start" required error={reportErrors.period}>
            {(props) => <input {...props} type="date" value={reportForm.periodStart} onChange={(e) => setReportForm((f) => ({ ...f, periodStart: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.periodEnd)} field="mrv-report-end" required>
            {(props) => <input {...props} type="date" value={reportForm.periodEnd} onChange={(e) => setReportForm((f) => ({ ...f, periodEnd: e.target.value }))} />}
          </FormRow>
          <FormRow label={l(L.summary)} field="mrv-report-summary">
            {(props) => <textarea {...props} rows={3} value={reportForm.summary} onChange={(e) => setReportForm((f) => ({ ...f, summary: e.target.value }))} />}
          </FormRow>
        </div>
      </Dialog>

      {/* ------------------------- add-report-value ------------------------- */}
      <Dialog
        open={dialog === "values"}
        onClose={closeDialog}
        title={`${l(L.values)} — ${activeReport?.title ?? ""}`}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>{l(L.cancel)}</Button>
            <Button onClick={() => void submitValue()} disabled={busy}>{l(L.save)}</Button>
          </>
        }
      >
        <div className="pl-stack">
          {serverError ? <FormAlert title={l(L.errorTitle)}>{serverError}</FormAlert> : null}
          <FormRow label={l(L.indicator)} field="mrv-value-indicator" required error={valueErrors.indicatorId}>
            {(props) => (
              <select {...props} value={valueForm.indicatorId} onChange={(e) => { setValueForm((f) => ({ ...f, indicatorId: e.target.value })); setSelectedEvidence([]); }}>
                <option value="">—</option>
                {indicatorRows.map((row) => (
                  <option key={row.id} value={row.id}>{row.name} ({row.unit})</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={`${l(L.value)} — ${indicatorById.get(valueForm.indicatorId)?.unit ?? ""}`} field="mrv-value-amount" required error={valueErrors.value}>
            {(props) => <Input {...props} inputMode="decimal" value={valueForm.value} onChange={(e) => setValueForm((f) => ({ ...f, value: e.target.value }))} />}
          </FormRow>
          <fieldset>
            <legend className="text-sm font-medium">{l(L.evidence)}</legend>
            <p className="pl-note">{l(L.evidenceHint)}</p>
            {valueErrors.evidence ? <p role="alert" className="text-2xs font-medium text-danger">{valueErrors.evidence}</p> : null}
            <div className="pl-stack">
              {evidenceForActiveIndicator.map((row) => (
                <label key={row.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedEvidence.includes(row.id)}
                    onChange={(e) =>
                      setSelectedEvidence((current) => (e.target.checked ? [...current, row.id] : current.filter((id) => id !== row.id)))
                    }
                  />
                  {selectLabel(EVIDENCE_KINDS, locale, row.kind)} — {row.collectedAt} {row.sourceRef ? ` · ${row.sourceRef}` : ""}
                </label>
              ))}
              {valueForm.indicatorId !== "" && evidenceForActiveIndicator.length === 0 ? <p className="pl-muted">{l(L.evidenceHint)}</p> : null}
            </div>
          </fieldset>
        </div>
      </Dialog>

      {/* --------------------------- verify dialog -------------------------- */}
      <Dialog
        open={dialog === "verify"}
        onClose={closeDialog}
        title={`${l(L.verify)} — ${activeReport?.title ?? ""}`}
        footer={
          <>
            <Button variant="secondary" onClick={closeDialog}>{l(L.cancel)}</Button>
            <Button onClick={() => void submitVerify()} disabled={busy}>{l(L.confirm)}</Button>
          </>
        }
      >
        <div className="pl-stack">
          {serverError ? <FormAlert title={l(L.errorTitle)}>{serverError}</FormAlert> : null}
          <p className="pl-note">{l(L.independenceHint)}</p>
          <FormRow label={l(L.verdict)} field="mrv-verify-verdict" required>
            {(props) => (
              <select {...props} value={verifyForm.verdict} onChange={(e) => setVerifyForm((f) => ({ ...f, verdict: e.target.value as typeof verifyForm.verdict }))}>
                {VERDICTS.map((entry) => (
                  <option key={entry.value} value={entry.value}>{tl({ fa: entry.fa, en: entry.en, ar: entry.ar }, locale)}</option>
                ))}
              </select>
            )}
          </FormRow>
          <FormRow label={l(L.verifyNote)} field="mrv-verify-notes">
            {(props) => <textarea {...props} rows={3} value={verifyForm.notes} onChange={(e) => setVerifyForm((f) => ({ ...f, notes: e.target.value }))} />}
          </FormRow>
          {(verifications.data?.items ?? []).length > 0 ? (
            <div className="pl-stack">
              <p className="pl-muted">{verifications.data?.total}</p>
              {(verifications.data?.items ?? []).map((entry) => (
                <p key={entry.id} className="pl-muted">{entry.verdict} — {entry.createdAt}{entry.notes ? ` · ${entry.notes}` : ""}</p>
              ))}
            </div>
          ) : null}
        </div>
      </Dialog>
    </div>
  );
}
