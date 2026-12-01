import { useI18n } from "@eco-nojin/i18n";
import { useRealSession } from "@eco-nojin/auth-client";
import { Badge, Button, Card, CardBody, CardHeader, FormAlert, FormRow, Input, useToast } from "@eco-nojin/ui";
import { useState } from "react";
import { useDecideCapabilityRequest, useHicStatus, useRequestCapabilityActivation } from "../../services/hooks";
import { t as tl } from "../../content/ui";

type Loc = { fa: string; en: string; ar: string };

const L = {
  eyebrow: { fa: "واجهة HIC", en: "HIC — controlled foundation", ar: "واجهة HIC" },
  title: { fa: "حالة HIC", en: "HIC status", ar: "حالة HIC" },
  subtitle: { fa: "مفهوم منفصل وغير مالي — غير مفعّل", en: "Separate, non-financial concept — inactive", ar: "مفهوم منفصل وغير مالي — غير مفعّل" },
  inactiveNotice: {
    fa: "HIC غير مفعّل. الإصدار والنقل والتحويل والعمليات المالية غير مرخصة.",
    en: "HIC IS INACTIVE. ISSUANCE, TRANSFER, CONVERSION AND FINANCIAL OPERATIONS ARE NOT AUTHORIZED.",
    ar: "HIC غير مفعّل. الإصدار والنقل والتحويل والعمليات المالية غير مرخصة.",
  },
  definition: { fa: "التعريف", en: "Definition", ar: "التعريف" },
  definitionText: {
    fa: "HIC مفهوم ecosytem متحكم به ومُرتبط بـ Eco Nojin و HyDroMA. هو أداة منفصلة عن EcoCoin وليس له قيمة نقدية ولا تمثيل بلوكشين ولا تحويل خارجي ولا قابلية للاسترداد.",
    en: "HIC is a controlled, non-financial ecosystem concept associated with Eco Nojin and HyDroMA. It is a separate instrument from EcoCoin and has no monetary value, no blockchain representation, no external transfer, and no redeemability.",
    ar: "HIC مفهوم ecosytem متحكم به ومُرتبط بـ Eco Nojin و HyDroMA. هو أداة منفصلة عن EcoCoin وليس له قيمة نقدية ولا تمثيل بلوكشين ولا تحويل خارجي ولا قابلية للاسترداد.",
  },
  status: { fa: "الحالة", en: "Status", ar: "الحالة" },
  inactive: { fa: "غير مفعّل", en: "INACTIVE", ar: "غير مفعّل" },
  notIssuable: { fa: "غير قابل للإصدار", en: "NOT ISSUABLE", ar: "غير قابل للإصدار" },
  notTransferable: { fa: "غير قابل للنقل", en: "NOT TRANSFERABLE", ar: "غير قابل للنقل" },
  notConvertible: { fa: "غير قابل للتحويل", en: "NOT CONVERTIBLE", ar: "غير قابل للتحويل" },
  notFinancial: { fa: "ليست مالية", en: "NOT FINANCIAL", ar: "ليست مالية" },
  governance: { fa: "الحكم", en: "Governance", ar: "الحكم" },
  governanceValue: { fa: "يحتاج قرار المالك", en: "OWNER DECISION REQUIRED", ar: "يحتاج قرار المالك" },
  relatedEntities: { fa: "الكيانات ذات الصلة", en: "Related entities", ar: "الكيانات ذات الصلة" },
  futureRequirements: { fa: "متطلبات التفعيل المستقبلية", en: "Future activation requirements", ar: "متطلبات التفعيل المستقبلية" },
  auditNote: { fa: "ملاحظة التدقيق", en: "Audit note", ar: "ملاحظة التدقيق" },
  readAt: { fa: "وقت القراءة", en: "Read at", ar: "وقت القراءة" },
  version: { fa: "الإصدار", en: "Version", ar: "الإصدار" },
  orgId: { fa: "الم组织", en: "Organization", ar: "الم组织" },
  gateTitle: { fa: "دروازهٔ تأیید مالک برای فعال‌سازی", en: "Owner-approval activation gate", ar: "بوابة موافقة المالك للتفعيل" },
  gateLocked: { fa: "قفل‌شده — هیچ درخواست فعال‌سازی ثبت نشده است", en: "Locked — no activation request recorded", ar: "مقفل — لا يوجد طلب تفعيل" },
  gateRequested: { fa: "درخواست ثبت‌شده — در انتظار تصمیم مالک پلتفرم", en: "Requested — awaiting the platform owner's decision", ar: "مطلوب — بانتظار قرار مالك المنصة" },
  gateApproved: { fa: "تأیید مالک ثبت‌شده — فعال‌سازی نهایی هنوز مشروط به بقیهٔ الزامات است", en: "Owner approval recorded — activation still gated by the remaining requirements", ar: "تم تسجيل موافقة المالك — التفعيل ما زال مشروطًا بالمتطلبات المتبقية" },
  gateRejected: { fa: "درخواست رد شد — می‌توان درخواست جدید ثبت کرد", en: "Request rejected — a new request may be opened", ar: "تم رفض الطلب — يمكن فتح طلب جديد" },
  requestActivation: { fa: "ثبت درخواست فعال‌سازی HIC", en: "Request HIC activation", ar: "طلب تفعيل HIC" },
  approve: { fa: "تأیید", en: "Approve", ar: "موافقة" },
  reject: { fa: "رد", en: "Reject", ar: "رفض" },
  requestNote: { fa: "یادداشت درخواست", en: "Request note", ar: "ملاحظة الطلب" },
  onlyPlatformOwner: { fa: "تصمیم فقط با مالک پلتفرم است (شرکت نارون).", en: "Only the platform owner (Naroon) can decide.", ar: "القرار لمالك المنصة فقط (شركة نارون)." },
  requested: { fa: "درخواست فعال‌سازی برای تصمیم مالک ثبت شد.", en: "Activation request recorded for the owner's decision.", ar: "تم تسجيل طلب التفعيل لقرار المالك." },
  decided: { fa: "تصمیم مالک پلتفرم ثبت شد.", en: "Platform-owner decision recorded.", ar: "تم تسجيل قرار مالك المنصة." },
  actionFailed: { fa: "خطا", en: "Error", ar: "خطأ" },
  runtimeInactive: { fa: "حالت اجرایی همچنان غیرفعال است؛ تأیید مالک فقط الزام حکمرانی را پوشش می‌دهد.", en: "The runtime stays INACTIVE; an owner approval covers only the governance requirement.", ar: "يبقى وقت التشغيل غير مفعّل؛ موافقة المالك تغطي متطلب الحكم فقط." },
};

export function HICModule() {
  const { locale } = useI18n();
  const l = (v: Loc) => tl(v, locale);
  const { role } = useRealSession();
  const canWrite = ["owner", "admin", "manager"].includes(role ?? "");
  const toast = useToast();
  const q = useHicStatus();
  const requestActivation = useRequestCapabilityActivation();
  const decide = useDecideCapabilityRequest();
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const gate = q.data?.activationGate;
  const gateStatus = gate?.gateStatus ?? "locked";
  const gateLabel = gateStatus === "approved" ? l(L.gateApproved)
    : gateStatus === "requested" ? l(L.gateRequested)
    : gateStatus === "rejected" ? l(L.gateRejected)
    : l(L.gateLocked);
  const gateTone = gateStatus === "approved" ? "success" : gateStatus === "requested" ? "info" : gateStatus === "rejected" ? "danger" : "neutral";
  const requirements = (gate?.remainingActivationRequirements?.length ? gate.remainingActivationRequirements : q.data?.futureActivationRequirements) ?? [];

  const submitRequest = async () => {
    setActionError(null);
    try {
      await requestActivation.mutateAsync({ capability: "hic", note: note.trim() || undefined });
      toast.push({ title: l(L.requested), tone: "success" });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : l(L.actionFailed));
    }
  };

  const submitDecision = async (decision: "approve" | "reject") => {
    const requestId = gate?.request?.id;
    if (!requestId) return;
    setActionError(null);
    try {
      await decide.mutateAsync({ id: requestId, decision, note: note.trim() || undefined });
      toast.push({ title: l(L.decided), tone: "success" });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : l(L.actionFailed));
    }
  };

  return (
    <div className="pl-stack">
      <header className="pl-pageHead">
        <div>
          <p className="pl-eyebrow">{l(L.eyebrow)}</p>
          <h1>{l(L.title)}</h1>
          <p className="pl-muted">{l(L.subtitle)}</p>
        </div>
      </header>

      <Card>
        <CardHeader title={l(L.gateTitle)} />
        <CardBody className="p-4">
          <div className="pl-callout pl-callout-warning" role="status">
            <Badge tone={gateTone}>{gateLabel}</Badge>
            <p className="pl-body">{l(L.runtimeInactive)}</p>
            {gate?.request ? (
              <p className="pl-muted pl-small">
                {String(gate.request.requestedAt ?? "—")}
                {gate.request.decidedAt ? ` → ${String(gate.request.decidedAt)}` : ""}
                {gate.request.decisionNote ? ` · ${gate.request.decisionNote}` : ""}
              </p>
            ) : null}
            {actionError ? <FormAlert title={l(L.actionFailed)}>{actionError}</FormAlert> : null}
            <FormRow label={l(L.requestNote)} field="hic-gate-note">
              {(props) => (
                <Input
                  {...props}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              )}
            </FormRow>
            <div className="pl-actionsCell">
              {canWrite && gateStatus !== "requested" && gateStatus !== "approved" ? (
                <Button size="sm" variant="secondary" onClick={() => void submitRequest()} disabled={requestActivation.isPending}>
                  {l(L.requestActivation)}
                </Button>
              ) : null}
              {gateStatus === "requested" ? (
                <>
                  <Button size="sm" onClick={() => void submitDecision("approve")} disabled={decide.isPending}>{l(L.approve)}</Button>
                  <Button size="sm" variant="danger" onClick={() => void submitDecision("reject")} disabled={decide.isPending}>{l(L.reject)}</Button>
                  <span className="pl-muted pl-small">{l(L.onlyPlatformOwner)}</span>
                </>
              ) : null}
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="p-4">
          <div className="pl-callout pl-callout-danger" role="alert" aria-live="polite">
            <Badge tone="danger">{l(L.inactive)}</Badge>
            <p className="pl-body">{l(L.inactiveNotice)}</p>
          </div>

          <Card>
            <CardHeader title={l(L.definition)} />
            <CardBody className="pt-0">
              <p className="pl-body">{l(L.definitionText)}</p>
            </CardBody>
          </Card>

          <div className="mt-4">
            <h3 className="pl-sectionTitle">{l(L.status)}</h3>
            <div className="pl-grid pl-grid-cols-2 md:pl-grid-cols-4 gap-2">
              <div className="pl-statusCard">
                <span className="pl-label">{l(L.status)}</span>
                <Badge tone="danger">{l(L.inactive)}</Badge>
              </div>
              <div className="pl-statusCard">
                <span className="pl-label">{l(L.notIssuable)}</span>
                <Badge tone="neutral">{String(q.data?.issuable ?? false)}</Badge>
              </div>
              <div className="pl-statusCard">
                <span className="pl-label">{l(L.notTransferable)}</span>
                <Badge tone="neutral">{String(q.data?.transferable ?? false)}</Badge>
              </div>
              <div className="pl-statusCard">
                <span className="pl-label">{l(L.notConvertible)}</span>
                <Badge tone="neutral">{String(q.data?.convertible ?? false)}</Badge>
              </div>
              <div className="pl-statusCard">
                <span className="pl-label">{l(L.notFinancial)}</span>
                <Badge tone="neutral">{String(q.data?.financial ?? false)}</Badge>
              </div>
              <div className="pl-statusCard">
                <span className="pl-label">{l(L.governance)}</span>
                <Badge tone={q.data?.governanceStatus === "OWNER_APPROVAL_RECORDED" ? "success" : "neutral"}>
                  {q.data?.governanceStatus === "OWNER_APPROVAL_RECORDED" ? "OWNER APPROVAL RECORDED" : l(L.governanceValue)}
                </Badge>
              </div>
            </div>
          </div>

          <div className="mt-4">
            <h3 className="pl-sectionTitle">{l(L.relatedEntities)}</h3>
            <p className="pl-muted">{String(q.data?.relatedEntities?.join(", ") ?? "eco-nojin · hydroma")}</p>
          </div>

          <div className="mt-4">
            <h3 className="pl-sectionTitle">{l(L.futureRequirements)}</h3>
            <ul className="pl-list">
              {requirements.map((req) => (
                <li key={req} className="pl-listItem">{req}</li>
              ))}
            </ul>
          </div>

          <div className="mt-4">
            <h3 className="pl-sectionTitle">{l(L.auditNote)}</h3>
            <p className="pl-muted pl-small">{String(q.data?.auditNote ?? "HIC remains inactive. No issuance, transfer, conversion or financial operation has occurred or is possible through this endpoint.")}</p>
          </div>

          <div className="mt-4 pl-meta">
            <dl className="pl-defs">
              <div><dt>{l(L.version)}</dt><dd>{String(q.data?.version ?? "0.1.0")}</dd></div>
              <div><dt>{l(L.orgId)}</dt><dd>{String(q.data?.organizationId ?? "—")}</dd></div>
              <div><dt>{l(L.readAt)}</dt><dd>{String(q.data?.readAt ?? "—")}</dd></div>
            </dl>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
