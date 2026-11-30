import { describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { makeApi, renderWithProviders, setActiveApi, setActiveRole } from "./harness";
import { MrvModule } from "../../../src/sections/science/MrvModule";

const INDICATOR = {
  id: "mrvi-1",
  code: "TOC-001",
  name: "Soil organic carbon",
  unit: "t_per_ha",
  method: "field sampling + lab analysis",
  source: "measurement",
  measurementPeriod: "annual",
  limits: null,
  status: "defined",
  createdAt: "2026-11-30T00:00:00Z",
  updatedAt: "2026-11-30T00:00:00Z",
};

const REPORT_DRAFT = {
  id: "mrvr-1",
  projectId: null,
  title: "Season report",
  periodStart: "2026-10-01",
  periodEnd: "2026-10-31",
  summary: null,
  values: [],
  status: "draft",
  issuedAt: null,
  issuedBy: null,
  createdAt: "2026-11-30T00:00:00Z",
  updatedAt: "2026-11-30T00:00:00Z",
};

const BASELINE = {
  id: "mrvb-1",
  projectId: null,
  territoryId: null,
  title: "Pre-project baseline",
  asOf: "2026-11-30",
  items: [] as Array<{ topic: string; value: number; unit: string; source: string; method: string | null; quality: string | null }>,
  notes: null,
  status: "registered",
  createdAt: "2026-11-30T00:00:00Z",
  updatedAt: "2026-11-30T00:00:00Z",
};

describe("MrvModule — MRV chain (/v1/mrv/*)", () => {
  it("opens on the indicators tab, shows the honesty note and lists indicators", async () => {
    const api = makeApi();
    api.mrv.listIndicators.mockResolvedValue({ items: [INDICATOR], total: 1 });
    api.mrv.listBaselines.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listPlans.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listEvidence.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listReports.mockResolvedValue({ items: [], total: 0 });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<MrvModule />);

    expect(await screen.findByText("Soil organic carbon")).toBeInTheDocument();
    expect(screen.getByText("TOC-001")).toBeInTheDocument();
    // The honesty note: no tradeable carbon claims, nothing validated.
    expect(screen.getByText(/اعتبار کربن قابل معامله|tradeable carbon/i)).toBeInTheDocument();
    expect(screen.getByText(/اعتبارسنجی علمی|scientifically validated/i)).toBeInTheDocument();
  });

  it("creates an indicator with the §21.2 required fields", async () => {
    const api = makeApi();
    api.mrv.listIndicators.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listBaselines.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listPlans.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listEvidence.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listReports.mockResolvedValue({ items: [], total: 0 });
    api.mrv.createIndicator.mockResolvedValue({ ...INDICATOR, id: "mrvi-2", code: "ETC-001" });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<MrvModule />);

    fireEvent.click(await screen.findByRole("button", { name: /افزودن|add/i }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText(/کد یکتا|unique code/i), { target: { value: "ETC-001" } });
    fireEvent.change(dialog.getByLabelText(/^نام|name/i), { target: { value: "Tree cover" } });
    fireEvent.change(dialog.getByLabelText(/واحد|unit/i), { target: { value: "percent" } });
    fireEvent.change(dialog.getByLabelText(/روش|method/i), { target: { value: " Sentinel-2 NDVI" } });
    fireEvent.change(dialog.getByLabelText(/دوره اندازه‌گیری|measurement period/i), { target: { value: "annual" } });
    fireEvent.click(dialog.getByRole("button", { name: /ذخیره|save/i }));

    await waitFor(() =>
      expect(api.mrv.createIndicator).toHaveBeenCalledWith(
        expect.objectContaining({ code: "ETC-001", name: "Tree cover", unit: "percent", source: "measurement" }),
      ),
    );
    expect(await screen.findAllByText(/ثبت شد|recorded/i).then((rows) => rows.length)).toBeGreaterThan(0);
  });

  it("creates a baseline with structured items through the items editor", async () => {
    const api = makeApi();
    api.mrv.listIndicators.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listBaselines.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listPlans.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listEvidence.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listReports.mockResolvedValue({ items: [], total: 0 });
    api.mrv.createBaseline.mockResolvedValue({ ...BASELINE, items: [{ topic: "Water table depth", value: 42.5, unit: "m", source: "user_entry", method: "manual dip", quality: "high" }] });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<MrvModule />);

    fireEvent.click(await screen.findByRole("tab", { name: /مبناهای اولیه|baselines/i }));
    fireEvent.click(await screen.findByRole("button", { name: /افزودن|add/i }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText(/عنوان|title/i), { target: { value: "Pre-project baseline" } });
    fireEvent.change(dialog.getByLabelText(/تاریخ مبنای اولیه|as-of date/i), { target: { value: "2026-11-30" } });
    fireEvent.click(dialog.getByRole("button", { name: /افزودن مورد|add item/i }));
    fireEvent.change(dialog.getByLabelText(/موضوع 1|topic 1/i), { target: { value: "Water table depth" } });
    fireEvent.change(dialog.getByLabelText(/مقدار 1|value 1/i), { target: { value: "42.5" } });
    fireEvent.change(dialog.getByLabelText(/واحد 1|unit 1/i), { target: { value: "m" } });
    fireEvent.change(dialog.getByLabelText(/روش \(اختیاری\) 1|method \(optional\) 1/i), { target: { value: "manual dip" } });
    fireEvent.change(dialog.getByLabelText(/کیفیت \(اختیاری\) 1|quality \(optional\) 1/i), { target: { value: "high" } });
    fireEvent.click(dialog.getByRole("button", { name: /ذخیره|save/i }));

    await waitFor(() =>
      expect(api.mrv.createBaseline).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Pre-project baseline",
          asOf: "2026-11-30",
          items: [{ topic: "Water table depth", value: 42.5, unit: "m", source: "user_entry", method: "manual dip", quality: "high" }],
        }),
      ),
    );
  });

  it("blocks an incomplete baseline item client-side (mirrors the §21.1 gate)", async () => {
    const api = makeApi();
    api.mrv.listIndicators.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listBaselines.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listPlans.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listEvidence.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listReports.mockResolvedValue({ items: [], total: 0 });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<MrvModule />);

    fireEvent.click(await screen.findByRole("tab", { name: /مبناهای اولیه|baselines/i }));
    fireEvent.click(await screen.findByRole("button", { name: /افزودن|add/i }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText(/عنوان|title/i), { target: { value: "Broken item baseline" } });
    fireEvent.change(dialog.getByLabelText(/تاریخ مبنای اولیه|as-of date/i), { target: { value: "2026-11-30" } });
    fireEvent.click(dialog.getByRole("button", { name: /افزودن مورد|add item/i }));
    fireEvent.change(dialog.getByLabelText(/موضوع 1|topic 1/i), { target: { value: "Missing value" } });
    fireEvent.click(dialog.getByRole("button", { name: /ذخیره|save/i }));

    expect(await screen.findByText(/هر مورد باید موضوع|every item needs/i)).toBeInTheDocument();
    expect(api.mrv.createBaseline).not.toHaveBeenCalled();
  });

  it("drops fully empty item rows and submits items as an empty array", async () => {
    const api = makeApi();
    api.mrv.listIndicators.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listBaselines.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listPlans.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listEvidence.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listReports.mockResolvedValue({ items: [], total: 0 });
    api.mrv.createBaseline.mockResolvedValue(BASELINE);
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<MrvModule />);

    fireEvent.click(await screen.findByRole("tab", { name: /مبناهای اولیه|baselines/i }));
    fireEvent.click(await screen.findByRole("button", { name: /افزودن|add/i }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText(/عنوان|title/i), { target: { value: "Empty rows baseline" } });
    fireEvent.change(dialog.getByLabelText(/تاریخ مبنای اولیه|as-of date/i), { target: { value: "2026-11-30" } });
    fireEvent.click(dialog.getByRole("button", { name: /افزودن مورد|add item/i }));
    fireEvent.click(dialog.getByRole("button", { name: /ذخیره|save/i }));

    await waitFor(() =>
      expect(api.mrv.createBaseline).toHaveBeenCalledWith(expect.objectContaining({ items: [] })),
    );
  });

  it("switches to the reports tab and issues a draft report through the gate", async () => {
    const api = makeApi();
    api.mrv.listIndicators.mockResolvedValue({ items: [INDICATOR], total: 1 });
    api.mrv.listBaselines.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listPlans.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listEvidence.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listReports.mockResolvedValue({ items: [REPORT_DRAFT], total: 1 });
    api.mrv.issueReport.mockResolvedValue({ ...REPORT_DRAFT, status: "issued" });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<MrvModule />);

    fireEvent.click(await screen.findByRole("tab", { name: /گزارش‌ها|reports/i }));
    expect(await screen.findByText("Season report")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /صدور|issue/i }));
    await waitFor(() => expect(api.mrv.issueReport).toHaveBeenCalledWith("mrvr-1"));
    expect(await screen.findByText(/صادر شد|issued/i)).toBeInTheDocument();
  });

  it("adds an evidence-cited value to a draft report (values dialog)", async () => {
    const api = makeApi();
    api.mrv.listIndicators.mockResolvedValue({ items: [INDICATOR], total: 1 });
    api.mrv.listBaselines.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listPlans.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listEvidence.mockResolvedValue({
      items: [{ id: "mrve-1", indicatorId: "mrvi-1", planId: null, kind: "measurement", sourceRef: "SP-1", collectedAt: "2026-10-12", location: null, quality: null, provenance: {}, createdAt: "2026-11-30T00:00:00Z" }],
      total: 1,
    });
    api.mrv.listReports.mockResolvedValue({ items: [REPORT_DRAFT], total: 1 });
    api.mrv.updateReport.mockResolvedValue(REPORT_DRAFT);
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<MrvModule />);

    fireEvent.click(await screen.findByRole("tab", { name: /گزارش‌ها|reports/i }));
    fireEvent.click(await screen.findByRole("button", { name: /مقادیر|values/i }));

    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.change(dialog.getByLabelText(/شاخص|indicator/i), { target: { value: "mrvi-1" } });
    fireEvent.change(dialog.getByLabelText(/مقدار|value/i), { target: { value: "42.5" } });
    fireEvent.click(dialog.getByRole("checkbox"));
    fireEvent.click(dialog.getByRole("button", { name: /ذخیره|save/i }));

    await waitFor(() =>
      expect(api.mrv.updateReport).toHaveBeenCalledWith("mrvr-1", {
        values: [{ indicatorId: "mrvi-1", value: 42.5, unit: "t_per_ha", evidenceIds: ["mrve-1"] }],
      }),
    );
  });

  it("records an independent verification on an issued report", async () => {
    const api = makeApi();
    api.mrv.listIndicators.mockResolvedValue({ items: [INDICATOR], total: 1 });
    api.mrv.listBaselines.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listPlans.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listEvidence.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listReports.mockResolvedValue({ items: [{ ...REPORT_DRAFT, status: "issued" }], total: 1 });
    api.mrv.verifyReport.mockResolvedValue({ verificationId: "mrvv-1", reportId: "mrvr-1", verdict: "verified", status: "verified" });
    api.mrv.reportVerifications.mockResolvedValue({ items: [], total: 0 });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<MrvModule />);

    fireEvent.click(await screen.findByRole("tab", { name: /گزارش‌ها|reports/i }));
    fireEvent.click(await screen.findByRole("button", { name: /راستی‌آزمایی|verify/i }));
    // The independence disclosure is visible in the open dialog (closed
    // dialogs stay in the DOM but are display:none, so scope to role=dialog).
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/مستقل|independent/i)).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: /تأیید|confirm/i }));
    await waitFor(() =>
      expect(api.mrv.verifyReport).toHaveBeenCalledWith("mrvr-1", { verdict: "verified", notes: null }),
    );
  });

  it("hides write actions for a viewer across the tabs", async () => {
    const api = makeApi();
    api.mrv.listIndicators.mockResolvedValue({ items: [INDICATOR], total: 1 });
    api.mrv.listBaselines.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listPlans.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listEvidence.mockResolvedValue({ items: [], total: 0 });
    api.mrv.listReports.mockResolvedValue({ items: [], total: 0 });
    setActiveRole("viewer");
    setActiveApi(api);
    renderWithProviders(<MrvModule />);

    expect(await screen.findByText(/نقش write|write role/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /افزودن|add/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /گزارش‌ها|reports/i }));
    expect(await screen.findByText(/نقش write|write role/i)).toBeInTheDocument();
  });
});
