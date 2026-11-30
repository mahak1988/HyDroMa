# ماتریس وضعیت اهداف کلان (G01–G16)

**Status:** ACTIVE — نسخه هفتم، بروزرسانی‌شده پس از موج ادیتور آیتم‌های مبنا ۲۰۲۶-۱۲-۰۱ (ادیتور ساختاریافته آیتم‌های baseline در فضای کاری MRV طبق گزارش `docs/reports/2026-12-01-baseline-items-editor-wave-report.md`؛ نسخه ششم پس از موج اتصال پلتفرم ۲۰۲۶-۱۱-۳۰)
**تاریخ:** 2026-12-01
**مرجع:** `ECO-NOJIN-MASTER-BLUEPRINT-v1.0.md` بخش سوم (اهداف) و بخش بیست‌وپنجم (وضعیت واقعی)
**مقیاس وضعیت:** `VISION` / `DESIGNED` / `IMPLEMENTED` / `VERIFIED` (تعریف در README همین پوشه)

> این ماتریس بر اساس مطالعه ساختار مخزن نوشته شده است؛ نسخه اول با شاخه main در کامیت a310306
> هماهنگ بود، نسخه دوم موج پیاده‌سازی ۲۰۲۶-۱۱-۲۸ (کامیت 01782c1f: بخش‌های کشاورزی، جوامع،
> سرزمین، پروژه‌ها و پاداش در پلتفرم؛ EngineGateway و اجرای موتور در services/api؛ ~۳۰ ماژول
> جدید در موتور HyDroMA؛ سرویس EDI؛ زیرساخت آزمون lab/)، نسخه سوم موج توسعه
> موتورها ۲۰۲۶-۱۱-۲۹ (پیاده‌سازی و آزمون لایه حکمرانی ai-workforce طبق ADR-0013)، نسخه چهارم
> موج MRV/سرزمین (ADR-0014)، نسخه پنجم موج شاهد سرتاسری ۲۰۲۶-۱۱-۲۹ (آزمون شاهد Slice ۱ با اجرای
> واقعی موتور و MRV تا verification مستقل؛ هم‌ترازی exec-worker با رجیستری مدل؛ گیت R3 برای
> ai-workforce) و نسخه ششم موج اتصال پلتفرم ۲۰۲۶-۱۱-۳۰ را نیز اضافه می‌کند. ادعای هر وضعیت باید با ستون «شاهد» قابل بازرسی باشد. هیچ مدل علمی در این
> مخزن اعتبارسنجی علمی‌شده نیست؛ وضعیت علمی همه مدل‌ها `NOT_VALIDATED` است و با وضعیت
> نرم‌افزاری قابلیت‌ها اشتباه گرفته نمی‌شود. هیچ عامل هوشمندی در این مرحله به ابزار یا
> ارائه‌دهنده LLM متصل نیست؛ صفحه اجرای ai-workforce `NOT_ACTIVE` است و هیچ گزارش MRV صادرشده‌ای اعتبار کربن قابل معامله تولید نمی‌کند.

| کد | هدف | وضعیت | شاهد در مخزن | یادداشت |
|---|---|---|---|---|
| G01 | شناخت سرزمین | IMPLEMENTED (بخشی) | بخش `territory` در `apps/platform` (`TerritoriesModule.tsx`)، آزمون‌های `tests/territories.spec.ts`، `packages/spatial/adapters/map-adapter.ts`، قرارداد `contracts/map-adapter.md` و `stac-search-port.md`، `packages/api-client/adapters/stac-search-port.ts`؛ Territory Registry در backend (`territories` جدول + `/v1/territories` با نوع‌های تعریف‌شده، کد یکتای سازمانی، سلسله‌مراتبی با گارد چرخه، هندسه GeoJSON ساختاریافته، payload هویت §۸.۲) + آزمون `services/api/tests/territories.test.mjs` (ADR-0014)؛ **جدید (موج اتصال ۲۰۲۶-۱۱-۳۰):** ماژول قلمرو پلتفرم (`TerritoriesModule`) اکنون از `/v1/territories` می‌خواند/می‌نویسد — نوع‌دار، سلسله‌مراتبی، کد یکتای تغییرناپذیر، آرشیو/بازگردانی، هندسه GeoJSON اختیاری؛ آزمون e2e و واحد بازنویسی‌شده | Registry موجودیت‌محور اکنون از ثبت‌نام تا UI کامل است؛ GIS دوبعدی است و تحلیل مکانی واقعی هنوز پیاده نشده و ادعا نمی‌شود |
| G02 | مدیریت منابع طبیعی | IMPLEMENTED (بخشی) | ماژول‌های موتور: `soil_water`، `groundwater`، `groundwater_spatial`، `surface_hydrology`، `watershed`، `soil_physics`، `rosetta`، `drought`/`drought_composite`/`drought_wmo`، `remote_sensing` + آزمون‌های هر ماژول در `engines/hydroma/tests/` | همه Implemented/Tested نرم‌افزاری؛ از نظر علمی `NOT_VALIDATED` |
| G03 | احیای اکوسیستم | IMPLEMENTED (بخشی — گیت‌های Workflow بدون داده واقعی) | گیت‌های Vertical Slice ۳ در چرخه پروژه `services/api`: `kind="restoration"` با الزام پیوند به سرزمین، گیت baseline قبل از `planned→active` (`baseline_required`) و گیت گزارش صادرشده MRV قبل از `active→completed` (`evaluation_report_required`) + آزمون‌های گیت در `services/api/tests/territories.test.mjs`؛ ADR-0014 | Workflow قابل اجراست اما هیچ پروژه احیایی واقعی مالک ثبت نشده؛ داده و شاخص واقعی نیازمند تصمیم مالک است |
| G04 | توسعه کشاورزی | IMPLEMENTED (بخشی) | بخش `agriculture` در پلتفرم: `FarmsModule`، `CropCyclesModule`، `TasksModule`/`TaskSchedule`/`TaskDetail`، `FieldObservationsModule`، `IntelligenceModule`، `ReadinessModule`، `OverviewModule`؛ آزمون‌های API: `agri-tasks`، `soil-versioning`، `soil-context`؛ e2e: `farms`، `farm-detail`، `farm-hub`، `farm-project`، `tasks` | عملیات مزرعه/کشت/خاک اکنون در پلتفرم یکپارچه است؛ پیوند کامل با موتور علمی از مسیر EngineGateway در حال تکمیل |
| G05 | مدیریت هوشمند آب | IMPLEMENTED (بخشی) | دو روش ET0 در موتور (`fao56_et0` + `hargreaves_et0`)، `IrrigationModule` در پلتفرم + آزمون `integration/irrigation.test.ts`، `IrrigationModel`، `Crop Water(+Chain)`، `water_footprint`، `water_productivity`، EngineGateway و `engine-execution` در `services/api` با آزمون‌های `engine-gateway`، `engine-execution`، `engine-real` | اعتبارسنجی علمی برای کاربرد مشخص انجام نشده؛ صدور برنامه آبیاری قطعی ممنوع (اصل سند مادر §۱۱) |
| G06 | تقویت جوامع محلی | IMPLEMENTED (بخشی) | بخش `communities` در پلتفرم (`VillagesModule`، `CommunityWorkspace`)، آزمون‌های `community-activities`، e2e: `communities`، `villages`، `village-project`، آزمون واحد `relationship-village` | Village/Community Registry حداقلی وجود دارد؛ پویایی مشارکت واقعی نیازمند داده و کاربر واقعی |
| G07 | توسعه اقتصاد محلی | IMPLEMENTED (نمایشی) | صفحه `MarketplacePage` در `sections/api-pages`، بخش `market` با تفکیک lazy، بودجه bundle | داده نمایشی؛ سفارش/انبار/FEFO واقعی و پرداخت وجود ندارد و در این مرحله ممنوع است (AGENTS.md) |
| G08 | توسعه گردشگری پایدار | IMPLEMENTED (نمایشی) | بخش `tourism` در پلتفرم با محتوای عمومی ۱۵ زبانه | مدیریت ظرفیت اکولوژیکی و رزرو واقعی پیاده‌سازی نشده |
| G09 | توسعه دانش | IMPLEMENTED (بخشی) | بخش `/science` + `HydromaWorkspace` و `DatasetBuilderModule`، `Model Registry` و بلوغ در موتور، `science.mjs` و `runs` با آزمون‌های `runs`/`runs-hardening`/`runs-integrity`، dataset→run binding (`dataset_assembly`، `dataset-api`)، زیرساخت معیار علمی `lab/` (شامل گزارش بازبینی مستقل) | برنامه اعتبارسنجی علمی آغاز شده (lab/) اما تا اعلام مالک، وضعیت علمی همه مدل‌ها `NOT_VALIDATED` باقی می‌ماند |
| G10 | پایش و ارزیابی | IMPLEMENTED (زیرسیستم MRV کامل — بدون داده واقعی) | لایه شفافیت و یکپارچگی: `transparency.mjs` + آزمون `transparency` + گزارش `stage-3-cryptographic-transparency`، `execution_manifest` و `exec_worker` با آزمون امنیتی `exec-worker-security`، Audit Log در services/api؛ **جدید:** زیرسیستم MRV طبق §۲۰–۲۱ و Vertical Slice ۶ (`/v1/mrv/indicators|baselines|plans|evidence|reports` + `issue` + `verification` مستقل با گارد استقلال بازبین، واحدهای اجباری و ممنوعیت گزارش بی‌شاهد) + آزمون‌های `services/api/tests/mrv.test.mjs`؛ ADR-0014؛ **جدید (موج اتصال ۲۰۲۶-۱۱-۳۰):** فضای کاری MRV پلتفرم (`MrvModule`) پنج‌تب به کل `/v1/mrv/*` متصل است — شاخص، مبنا، برنامه پایش با گذارها، شواهد و گزارش با صدور و راستی‌آزمایی مستقل؛ خطاهای گیت صدور و رد راستی‌آزمایی غیرمستقل عیناً نمایش داده می‌شوند؛ آزمون e2e زنجیره کامل گزارش سبز است؛ **جدید (موج ادیتور آیتم‌ها ۲۰۲۶-۱۲-۰۱):** فرم ثبت مبنا دارای ادیتور ساختاریافته آیتم‌ها (topic/value/unit/source/method/quality) است؛ اعتبارسنجی سمت کلاینت عیناً آینه گیت §21.1 است (حداکثر ۱۰۰ مورد، حذف سطر کاملاً خالی، مسدودسازی سطر ناقص) و آزمون e2e ثبت مبنا با آیتم روی API واقعی سبز است | زنجیره MRV از UI تا backend اجرا می‌شود اما تا ثبت شاخص/شاهد واقعی توسط مالک، هیچ گزارش واقعی وجود ندارد؛ خروجی MRV اعتبار کربن قابل معامله نیست (§۲۱.۵) و وضعیت علمی همه مدل‌ها `NOT_VALIDATED` باقی می‌ماند |
| G11 | توسعه هوش مصنوعی | IMPLEMENTED (لایه حکمرانی) — اجرای عامل NOT_ACTIVE | بسته `engines/ai-workforce/ai_workforce` (registry نسخه‌دار با نسخه‌های تغییرناپذیر، جدول دسترسی ۶ نقش fail-closed، audit زنجیره‌هاش‌دار SHA-256 با راستی‌آزمایی دستکاری، policy حدود اقدام + ممنوعیت دائمی ابزار مالی، gateway قرارداد redaction/حساب‌بندی توکن/رد کلید ارائه‌دهنده، runtime اتصال همه تصمیم‌ها به زنجیره audit) + ۹۹ آزمون pytest در `engines/ai-workforce/tests/` (شامل `test_boundaries.py`: فقط-کتابخانه-استاندارد و رد الگوهای ابزار مالی)؛ ADR-0013 | صفحه اجرا `NOT_ACTIVE` است: هیچ عامل به ابزار یا LLM متصل نیست و `execute_tool` به‌صورت ساختاریافته رد می‌شود (`AGENT_EXECUTION_NOT_ACTIVE`)؛ اتصال AI به ابزار مالی ممنوع (AGENTS.md)؛ فعال‌سازی صفحه اجرا نیازمند تصمیم مالک و ADR جدید؛ `IntelligenceModule` پلتفرم همچنان هوش عملیاتی قاعده‌محور است |
| G12 | ایجاد اقتصاد مشارکتی | IMPLEMENTED (کنترل‌شده، غیرمالی) | بخش `rewards` در پلتفرم (`RewardsModule`، `ChallengesModule`)، دفتر EcoCoin با آزمون‌های `ecocoin-ledger` (یکپارچگی + کنترل تأیید) و e2e `challenge-workflow`، گزارش‌های `phase-3.64/65/66/67` | همه امتیازها نمایشی و غیرقابل تبدیل به دارایی مالی هستند؛ HIC همچنان `INACTIVE`؛ هر عملیات مالی نیازمند تصمیم و مجوز مستقل مالک |
| G13 | ایجاد شبکه بین‌المللی | VISION | سند مادر §۶۸ | هیچ زیرساخت شبکه چندسرزمینی وجود ندارد |
| G14 | توسعه فناوری باز | VERIFIED (ویژگی بنیادی) | `package.json` (pnpm workspace، Node 22+، TypeScript، React 19، Vite، Tailwind)، Python خالص در `engines/hydroma` با `dependencies = []` و بسته اختیاری `connect` (ADR-0011)، Python خالص در `engines/ai-workforce` با `dependencies = []` (ADR-0013)، استانداردهای FAO-56/Hargreaves/STAC، بدون وابستگی اجباری به سرویس تجاری | ویژگی قابل بازرسی از ساختار مخزن؛ هیچ فناوری انحصاری الزامی وجود ندارد |
| G15 | کاهش هزینه عملیاتی | IMPLEMENTED (بخشی) | SQLite (node:sqlite) بدون سرویس مستقل، تک‌پورت 5180، Modular Monolith، فلسفه Free Tier، connect‌های رایگان (CHIRPS/ERA5/Sentinel-2 در `free_sources`) | PostgreSQL/PostGIS فقط پس از شواهد واقعی (سند مادر §۳۴) |
| G16 | ایجاد ارزش پایدار | VISION | سند مادر (Manifesto، §۶۴–۶۸) | هدف تجمیعی؛ به‌تدریج از طریق G01–G10 محقق می‌شود |

## قابلیت‌های VERIFIED در سطح مهندسی (نه علمی)

| قابلیت | شاهد قابل تکرار |
|---|---|
| گیت‌های CI: typecheck، oxlint، مرزهای معماری، توکن‌های طراحی، سازگاری apps.json، تست‌های واحد، تست‌های API (اکنون کل پوشه شامل امنیت، rate-limit، tenant-isolation، cookie، cors)، build همه اپ‌ها | `.github/workflows/verify.yml` روی هر push به main و هر PR |
| مجموعه رگرسیون Python موتور HyDroMA (شامل آزمون‌های `connect` با transport جعلی آفلاین و مرزهای هسته) | job دوم verify.yml: `pip install -e "engines/hydroma[api,test]"` + `pytest engines/hydroma/tests`؛ **جدید (این موج):** آزمون قرارداد exec-worker (`test_exec_worker.py`: نسخه‌ها از ماژول مدل، پذیرش id نقطه‌دار رجیستری، بنر NOT_VALIDATED) |
| مجموعه آزمون لایه حکمرانی ai-workforce (۹۹ آزمون pytest) | `pip install -e engines/ai-workforce` + `pytest engines/ai-workforce/tests` — اجرای محلی ۲۰۲۶-۱۱-۲۹: ۹۹/۹۹؛ افزودن job اختصاصی CI در پیشنهاد `docs/workflows/verify.yml.proposed` تحویل شده است (ادغام در CI نیازمند مجوز `workflows` — اقدام مالک؛ تلاش ۲۰۲۶-۱۲-۰۱ با یکپارچه‌سازی مالک نیز ۴۰۳ شد — رکورد در گزارش موج ۲۰۲۶-۱۲-۰۱) |
| دسترس‌پذیری (a11y) با axe و پوشش e2e بخش‌های جدید | گیت a11y و مجموعه e2e پلتفرم در CI/محلی |
| گیت‌های معماری و توکن در زنجیره verify (شامل `check:arch` و `test:arch`) | `package.json` → `pnpm run verify` (محلی، سبز)؛ گیت‌های معمارانه در CI نیازمند مجوز `workflows` هستند — نسخه پیشنهادی verify.yml در `docs/workflows/verify.yml.proposed` تحویل شده و انتقال آن به `.github/workflows/verify.yml` اقدام مالک است |
| مجموعه آزمون MRV و Territory Registry (۱۱ آزمون node:test شامل گیت‌های احیایی، استقلال بازبین و جداسازی مستأجر) | `node --test services/api/tests/mrv.test.mjs services/api/tests/territories.test.mjs`؛ اجرای محلی ۲۰۲۶-۱۱-۲۹ + کل مجموعه API: ۱۶۵ پاس / ۰ خطا |
| آزمون شاهد سرتاسری Vertical Slice ۱ (زنجیره کامل با اجرای واقعی موتور تا verification مستقل MRV) | `node --test services/api/tests/slice1-witness.test.mjs` — اجرای محلی ۲۰۲۶-۱۱-۲۹: سبز (۴۶۵ms)؛ کل مجموعه API پس از این موج: ۱۶۶ پاس / ۰ خطا؛ جزئیات و یافته‌ها در `docs/reports/2026-11-29-slice1-witness-and-guardrails-report.md` |

## قابلیت‌هایی که VERIFIED نیستند و نباید VERIFIED معرفی شوند

- هیچ مدل علمی HyDroMA: همه `NOT_VALIDATED` — برنامه معیار علمی در `lab/` آغاز شده است اما ارتقای نردبان علمی فقط با تصمیم مالک و از مسیر `docs/scientific-governance/` انجام می‌شود.
- هیچ عامل هوشمند عملیاتی: لایه حکمرانی ai-workforce پیاده‌سازی و آزمون شده اما صفحه اجرا `NOT_ACTIVE` است و هیچ عامل به ابزار یا LLM متصل نیست؛ فعال‌سازی نیازمند تصمیم مالک و ADR جدید است.
- عملیات مالی واقعی: پاداش/EcoCoin لایه نمایشی با دفتر کنترل‌شده است؛ پرداخت، کیف پول، توکن قابل معامله و فعال‌سازی HIC وجود ندارد و ممنوع است.
- هیچ اعتبار کربن قابل معامله: زیرسیستم MRV فقط پایش/گزارش/راستی‌آزمایی سازمانی را پیاده می‌کند (ADR-0014 non-goals)؛ هیچ روش‌شناسی کربن معتبری اجرا نشده است.
- هیچ پروژه احیایی واقعی: گیت‌های Workflow پیاده شده‌اند اما تا ثبت سرزمین/شاخص/شاهد واقعی توسط مالک، فقط با داده آزمون اجرا شده‌اند.
- مقیاس‌پذیری و ۱۰هزار کاربر: هیچ آزمون بار واقعی انجام نشده (فقط آزمون‌های rate-limit واحد).
- ممیزی امنیتی کامل مستقل: آزمون‌های امنیتی و tenant-isolation وجود دارند اما ممیزی کامل انجام نشده است.

## قواعد تغییر وضعیت

- فقط مالک پروژه وضعیت را از IMPLEMENTED به VERIFIED ارتقا می‌دهد، پس از بررسی شاهد قابل تکرار.
- ارتقای علمی مدل‌ها فقط از مسیر `docs/scientific-governance/` و نردبان STUB→…→PRODUCTION_APPROVED انجام می‌شود، نه از این ماتریس.
- هر تغییر وضعیت باید با کامیت مستند و ارجاع به شاهد جدید همراه باشد.
