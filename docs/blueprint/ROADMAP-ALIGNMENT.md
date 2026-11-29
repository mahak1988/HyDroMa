# نگاشت نقشه راه اکو نوژین به وضعیت واقعی مخزن

**Status:** ACTIVE — نسخه چهارم، بروزرسانی‌شده پس از موج شاهد سرتاسری ۲۰۲۶-۱۱-۲۹ (آزمون شاهد Slice ۱ با اجرای واقعی موتور، هم‌ترازی exec-worker با رجیستری مدل، گیت نگهبان معماری برای ai-workforce؛ نسخه سوم پس از موج MRV/سرزمین ADR-0014؛ نسخه دوم پس از موج پیاده‌سازی ۲۰۲۶-۱۱-۲۸ روی کامیت 01782c1f)
**تاریخ:** 2026-11-29
**مرجع:** `ECO-NOJIN-MASTER-BLUEPRINT-v1.0.md` (بخش‌های ۲۴، ۲۹، ۳۰) و وضعیت مخزن روی main

این سند، ۱۴ مرحله نقشه راه کلان سند مادر، اولویت‌های راهبردی ۱–۱۰ و شش Vertical Slice را
به اجزای واقعی موجود در مخزن نگاشت می‌کند. وضعیت‌ها: `DONE` / `PARTIAL` / `DESIGNED` /
`NOT STARTED` — با شاهد. این جدول ادعای عملکرد نیست؛ فهرست واقعیت‌هاست.

## ۰. بروزرسانی مهم ۲۰۲۶-۱۱-۲۸

موج پیاده‌سازی ۲۰۲۶-۱۱-۲۸ (کامیت 01782c1f روی main توسط عامل توسعه) بخش عمده‌ای از
مراحل ۲ تا ۷ را جلو برد: ماژول‌های بخش‌های کشاورزی/جوامع/سرزمین/پروژه‌ها/پاداش در پلتفرم،
EngineGateway و اجرای واقعی موتور در services/api، حدود ۳۰ ماژول علمی جدید + بسته `connect`
(ADR-0011) در موتور HyDroMA، سرویس مستقل `services/edi` با قرارداد Canonical v1،
زیرساخت معیار علمی `lab/` با بازبینی مستقل، سه قرارداد پورت در `contracts/`، مجموعه کامل
اسناد معماری در `docs/architecture/` و حدود ۵۰ گزارش فاز در `docs/reports/`. جداول زیر
بر اساس این وضعیت بروزرسانی شده‌اند.

## ۱. نقشه راه ۱۴ مرحله‌ای

| مرحله | وضعیت | شاهد و یادداشت |
|---|---|---|
| ۰ — بنیان و شناخت | DONE | فلسفه/معماری/اصول در سند مادر و `docs/architecture/`، `AGENTS.md`، ADR-0001..0012، ساختار مخزن، Design System (`brand/`، `packages/ui`، گیت توکن‌ها) |
| ۱ — Frontend Foundation | DONE | Unified platform SPA (ADR-0010): هسته عمومی `/` + workspace `/platform` + بخش‌های lazy، RTL واقعی، ۱۵ زبان با محتوای کامل، گیت a11y و بودجه bundle؛ PWA پایه (manifest، sw) |
| ۲ — Scientific Foundation | DONE (سطح موتور) | `engines/hydroma` (Python، هسته بدون وابستگی): ET0 با دو روش (FAO-56، Hargreaves)، آب خاک، تراز آب، آب محصول(+زنجیره)، آبیاری، GDD، رشد محصول، خشکسالی×۳، آب زیرزمینی، هیدرولوژی سطحی، حوزه آبخیز، فیزیک خاک، کربن، شاخص‌های SDG و …؛ Model Registry و بلوغ؛ Dataset Assembly و Execution Manifest؛ TS parity در `packages/scientific`. اعتبارسنجی علمی انجام نشده (`NOT_VALIDATED`) |
| ۳ — Backend & Operational Foundation | PARTIAL | `services/api`: auth (scrypt + session + توکن دعوت)، RBAC ۵ نقشه، Audit Log، چندمستأجری با آزمون اختصاصی `tenant-isolation`، rate-limit، resources، runs، hic-status؛ `node:sqlite` با `db.mjs` گسترش‌یافته؛ ماژول‌های `engine-gateway`، `engine-execution`، `science`، `stac`، `transparency`. **جدید (این موج):** بازآرایی Modular Monolith انجام شد — ۱۶ ماژول Domain در `services/api/src/domains/*` با context مشترک؛ `server.mjs` اکنون هسته باریک است (ترتیب ثبت مسیرها عیناً حفظ شده؛ ۱۵۹ آزمون پایه بدون تغییر سبز) |
| ۴ — Vertical Integration | PARTIAL (پیشرفت بزرگ) | بخش‌های پلتفرم به API واقعی وصل‌اند (آزمون‌های `integration/live-api`، `relationship*`، e2e هر بخش)؛ EngineGateway واقعی با اجرای موتور (آزمون `engine-real`)؛ provenance و manifest قطعی در اجرا؛ `CapabilityBoundary` و `capabilities.ts` مرز قابلیت‌ها را در UI اعمال می‌کنند؛ **جدید (این موج):** آزمون شاهد سرتاسری `slice1-witness.test.mjs` زنجیره کامل Slice ۱ را با اجرای واقعی موتور (worker استاندارد-کتابخانه‌ای) تکرارپذیر اثبات می‌کند |
| ۵ — Data & Environmental Integration (EDI) | PARTIAL (پیشرفت بزرگ) | سرویس مستقل `services/edi` (قرارداد Canonical v1 با schema JSON، provenance، کیفیت، storage: sqlite/parquet/atomic/manifest/recovery، سیاست امنیتی، آزمون‌ها)؛ بسته `connect` موتور با سه connector مرجع (CHIRPS، ERA5، Sentinel-2)، cache با SHA-256، acquisition با محافظت SSRF، STAC discovery؛ اجرای زنده منابع واقعی opt-in است |
| ۶ — Agricultural Operations | PARTIAL (پیشرفت بزرگ) | مزرعه، چرخه کشت، وظایف با زمان‌بندی/اجرا، آبیاری، مشاهده میدانی، هوش عملیاتی، آمادگی — در پلتفرم و API با آزمون‌های e2e/واحد/یکپارچگی؛ بانک اطلاعاتی خاک با نسخه‌بندی (`soil-versioning`) |
| ۷ — Territories & Communities | PARTIAL (پیشرفت بزرگ) | ماژول‌های `TerritoriesModule`، `VillagesModule`، `CommunityWorkspace`، `ProjectsModule` + روابط village↔project، farm↔project با آزمون‌های رابطه؛ **جدید (ADR-0014):** Territory Registry backend (`territories` + `/v1/territories` با هویت دیجیتال §۸.۲، سلسله‌مراتب، GeoJSON) + آزمون `territories.test.mjs`؛ ماژول پلتفرم هنوز به registry جدید وصل نیست و پویایی مشارکت واقعی باقی است |
| ۸ — Marketplace | PARTIAL (نمایشی) | صفحه `MarketplacePage` در بخش‌های API-محور؛ سفارش/انبار/FEFO واقعی ندارند؛ پرداخت ممنوع در این مرحله |
| ۹ — Tourism | PARTIAL (نمایشی) | بخش `tourism` با محتوای عمومی ۱۵ زبانه؛ رزرو و مدیریت ظرفیت واقعی ندارد |
| ۱۰ — MRV | PARTIAL (پیشرفت بزرگ — زیرسیستم کامل، بدون داده واقعی) | لایه شفافیت رمزنگارانه و یکپارچگی اجرا (`transparency.mjs`، `execution_manifest`)؛ **(ADR-0014):** زنجیره کامل §۲۰–۲۱ در `services/api`: Baseline، Indicator (واحد/روش/منبع/دوره)، Monitoring Plan، Evidence با provenance، Report با گیت صدور مبتنی بر شاهد و Verification مستقل؛ آزمون `mrv.test.mjs`؛ **جدید (این موج):** اتصال Evidence به اجرای واقعی موتور (`kind=scientific_run`، `sourceRef=run_id` + manifest fingerprint) در آزمون شاهد تکرارپذیر شد؛ Carbon فقط مفهوم و شاخص/شاهد واقعی مالک ثبت نشده |
| ۱۱ — AI & Automation | DESIGNED (لایه حکمرانی پیاده و آزمون‌شده) | `engines/ai-workforce`: لایه حکمرانی پیاده‌سازی و آزمون شده (registry نسخه‌دار، دسترسی fail-closed، audit زنجیره‌هاش‌دار، policy ممنوعیت ابزار مالی، gateway قرارداد — ADR-0013، ۹۹ آزمون pytest) اما صفحه اجرا `NOT_ACTIVE` است؛ **جدید (این موج):** نگهبان معماری `check:arch` اکنون استقلال درخت Python این موتور را نیز می‌سنجد (R3)؛ `IntelligenceModule` پلتفرم قاعده‌محور است نه عامل AI؛ هیچ اتصال ابزار یا LLM وجود ندارد |
| ۱۲ — Internationalization | DONE (پیش از برنامه) | ۱۵ زبان با محتوای کامل منتشر شده؛ کاتالوگ‌ها در موج جدید بروزرسانی شدند؛ پاریتی مستمر است |
| ۱۳ — Scaling | NOT STARTED | بسته به بار واقعی؛ rate-limit پایه پیاده شده اما هیچ آزمون ظرفیت انجام نشده |
| ۱۴ — Ecosystem Network | NOT STARTED | چشم‌انداز بلندمدت |

## ۲. اولویت‌های راهبردی سند مادر → اقدام مشخص در مخزن

| اولویت | اقدام مشخص بعدی در مخزن |
|---|---|
| ۱ — تثبیت معماری | ✅ انجام‌شده در همین موج: بازآرایی `services/api/src/server.mjs` به ۱۶ ماژول Domain (`services/api/src/domains/*`) بدون تغییر رفتار — ۱۵۹ آزمون پایه و همه گیت‌ها سبز؛ گیت‌های `check:arch`/`test:arch` به‌صورت پیشنهادی در `docs/workflows/verify.yml.proposed` تحویل شده‌اند (ادغام در CI نیازمند مجوز `workflows` — اقدام مالک). باقی‌مانده: تثبیت قراردادها در `contracts/` |
| ۲ — Vertical Slice واقعی | ✅ انجام‌شده در همین موج: `services/api/tests/slice1-witness.test.mjs` مسیر کامل Organization→Territory(§۸)→Farm→CropCycle→Observations→Dataset→Run(متصل به dataset)→اجرای واقعی موتور→MRV(evidence→report→verification مستقل) را با provenance کامل و بنرهای صداقت (`NOT_VALIDATED`، گیت تکمیل gateway-owned، استقلال بازبین) تکرارپذیر می‌کند — `node --test services/api/tests/slice1-witness.test.mjs` (سبز، شامل worker واقعی Python)؛ باقی‌مانده: اجرای شاهد با داده واقعی مالک |
| ۳ — EDI | فعال‌سازی opt-in یک منبع واقعی (CHIRPS یا ERA5) از طریق `connect` با ثبت provenance و آزمون یکپارچگی با داده واقعی؛ اتصال خروجی EDI به Dataset Builder |
| ۴ — عملیات کشاورزی | تثبیت و عمق‌دادن ماژول‌های موجود (موج ۲۰۲۶-۱۱-۲۸)؛ حذف داده نمایشی از مسیرهای عملیاتی |
| ۵ — Projects & Territories | اتصال ماژول پلتفرم به registry جدید `/v1/territories` (موج registrations از resources به registry)؛ تعمیق payload هویت §۸.۲ (منابع، اقلیم، اقتصاد) در UI |
| ۶ — MRV | تعریف اولین شاخص واقعی و ثبت داده واقعی برای یک پروژه مالک (کشت و صنعت دشت امید نارون) روی زیرسیستم جدید `/v1/mrv/*`؛ اتصال Evidence به اجراهای موتور و منابع EDI؛ اتصال ماژول پلتفرم به MRV API |
| ۷ — Marketplace | پس از تثبیت ۱–۶؛ فعلاً فقط بهبودهای نمایشی و i18n |
| ۸ — Tourism | پس از تثبیت ظرفیت واقعی سرزمین؛ فعلاً ثابت |
| ۹ — AI | هیچ اقدامی بدون تصمیم مالک؛ آماده‌سازی فقط مستنداتی |
| ۱۰ — مقیاس‌پذیری | پس از استقرار و بار واقعی |

## ۳. شش Vertical Slice سند مادر → اجزای موجود و حلقه‌های گمشده

| Slice | اجزای موجود در مخزن | حلقه‌های گمشده (کار آینده) |
|---|---|---|
| ۱. Scientific Agriculture | Organization/Territory/Farm/Observation (پلتفرم+API)، DatasetBuilder، EngineGateway واقعی، `/v1/runs`، بخش science، آزمون‌های یکپارچگی live-api و relationship؛ **جدید (این موج):** آزمون شاهد سرتاسری `slice1-witness.test.mjs` (کل زنجیره با اجرای واقعی موتور + MRV تا verification مستقل) | داده واقعی مالک؛ اتصال ماژول پلتفرم به زنجیره؛ گزارش سرتاسری منتشرشده با داده واقعی |
| ۲. Agricultural Operations | بخش field + ماژول‌های Farms/CropCycles/Tasks/Irrigation/FieldObservations با آزمون‌ها | همگام‌سازی کامل با داده واقعی مالک؛ گزارش‌های عملیات |
| ۳. Restoration Project | `ProjectsModule` + روابط farm↔project، village↔project؛ **جدید (ADR-0014):** گیت‌های workflow (`kind=restoration`، baseline قبل از اجرا، گزارش MRV قبل از تکمیل) با آزمون | ثبت اولین پروژه احیایی واقعی مالک با سرزمین و شاخص واقعی؛ اتصال ماژول پلتفرم به گیت‌ها |
| ۴. Local Economy | صفحه `MarketplacePage` و بخش market | Producer/Product/Inventory/Order واقعی (پس از مجوز مالی مالک) |
| ۵. Sustainable Tourism | بخش tourism | Destination/Booking واقعی و مدیریت ظرفیت |
| ۶. MRV | لایه شفافیت + Audit Log؛ **(ADR-0014):** زیرسیستم کامل `/v1/mrv/*` (Baseline/Indicator/Plan/Evidence/Report/Verification مستقل) با آزمون؛ **جدید (این موج):** اتصال Evidence به run موتور (`scientific_run` + fingerprint) در شاهد تکرارپذیر | داده واقعی مالک؛ ماژول پلتفرم برای MRV |

## ۴. برنامه اجرایی ثبت‌شده (Execution Tracks)

مسیرهای اجرایی ماده‌ای که از این نگاشت نتیجه می‌شوند، به‌صورت Issue در همین مخزن ثبت شده‌اند
و هر Issue به هدف‌های G01–G16 و اولویت‌های بالا ارجاع می‌دهد. فهرست Issueها با برچسب
`blueprint-track` قابل پیگیری است. هر تغییر وضعیت در جداول بالا باید با شاهد قابل تکرار و
با مجوز مالک انجام شود.
