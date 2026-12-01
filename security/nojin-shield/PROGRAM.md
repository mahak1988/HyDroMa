# NOJIN SHIELD — Eco Nojin Cybersecurity, AI Security & Cyber Resilience Program

**نسخهٔ پیشنهادی معماری 1.0 — بازنویسی ساختاریافته (Structured Rendition)؛ تاریخ پذیرش در مخزن: 2026-12-02**

> **یادداشت وفاداری به متن:** این سند بازنویسیِ ساختاریافتهٔ برنامهٔ جامع NOJIN SHIELD است
> که مالک پروژه در 2026-12-02 ارائه کرد. تمام شناسه‌های هنجاری (NS-OBJ-*، NS-P*، GOV-*،
> T*، IR-*، S*، AC-*، A0–A4، D0–D3، SEV-*، L01–L13) و جدول‌های سیاستی عیناً از متن
> مالک بازتولید شده‌اند؛ توضیح‌های طولانی به‌صورت فشرده اما بدون تغییر معنا نگه داشته
> شده‌اند. متن اصلی فارسی مالک، مرجع اقتدار است.

**هدف:** طراحی، ساخت، آزمون، اعتبارسنجی و استقرار تدریجی یک معماری امنیتی چندلایه برای حفاظت از تمام اجزای Eco Nojin در برابر تهدیدهای انسانی، خودکار، AI-assisted و Agentic.

**دامنه:** کل اکوسیستم Eco Nojin — Frontend، Backend، HyDroMA، بازارگاه، حساب‌های کاربری، داده‌ها، APIها، سرویس‌ها، زیرساخت، Agentها، ابزارهای توسعه، زنجیره تأمین نرم‌افزار و عملیات.

**اصل بنیادین:** هیچ جزء، کاربر، سرویس، Agent، شبکه یا دستگاهی صرفاً به دلیل حضور در اکوسیستم، قابل اعتماد تلقی نمی‌شود.

---

## ۱. مأموریت Nojin Shield

Nojin Shield یک پروژهٔ مستقل امنیتی در Eco Nojin است که یک سیستم دفاعی یکپارچه برای حفاظت از هویت کاربران، حساب‌های مدیریتی، داده‌ها، اپلیکیشن‌ها، APIها، موتور علمی HyDroMA، بازارگاه نوژین، زیرساخت، فایل‌ها، سرویس‌ها، Agentهای هوش مصنوعی، سیستم‌های توسعه و انتشار و عملیات سازمانی طراحی و پیاده‌سازی می‌کند.

این پروژه صرفاً یک مجموعه ابزار امنیتی نیست؛ باید یک **معماری امنیتی، مجموعه سیاست‌ها، ابزارهای دفاعی، سیستم کشف تهدید، سیستم واکنش، سیستم بازیابی و چارچوب اعتبارسنجی** باشد.

## ۲. اهداف کلان

| کد | هدف | معیار کلی |
|---|---|---|
| NS-OBJ-01 | جلوگیری از دسترسی غیرمجاز | کاهش سطح دسترسی و آزمون کنترل‌ها |
| NS-OBJ-02 | حفاظت از هویت | احراز هویت و مدیریت نشست امن |
| NS-OBJ-03 | حفاظت از داده | طبقه‌بندی، کنترل دسترسی و رمزنگاری |
| NS-OBJ-04 | حفاظت از API | جلوگیری از سوءاستفاده و دسترسی غیرمجاز |
| NS-OBJ-05 | مقاوم‌سازی برنامه | کاهش آسیب‌پذیری‌های قابل بهره‌برداری |
| NS-OBJ-06 | حفاظت از HyDroMA | محدودسازی ورودی، اجرا، منابع و دستکاری |
| NS-OBJ-07 | حفاظت از Agentها | کنترل هویت، ابزارها، منابع و رفتار |
| NS-OBJ-08 | کشف تهدید | تشخیص سریع رفتار غیرعادی |
| NS-OBJ-09 | پاسخ به حادثه | مهار سریع و کنترل‌شده |
| NS-OBJ-10 | بازیابی | بازیابی قابل آزمایش و قابل اعتماد |
| NS-OBJ-11 | امنیت توسعه | حفاظت از Repository و زنجیره انتشار |
| NS-OBJ-12 | امنیت پایدار | بهبود مستمر و مدیریت ریسک |

## ۳. اصول غیرقابل‌مذاکره

| کد | اصل |
|---|---|
| NS-P01 | **Zero Trust** — هیچ دسترسی صرفاً بر اساس موقعیت، شبکه، حساب قبلی یا هویت ظاهری معتبر نیست. |
| NS-P02 | **Least Privilege** — هر کاربر، سرویس و Agent فقط به حداقل منابع لازم دسترسی دارد. |
| NS-P03 | **Deny by Default** — دسترسی‌هایی که صریحاً مجاز نشده‌اند، مجاز نیستند. |
| NS-P04 | **Defense in Depth** — هیچ کنترل امنیتی تنها نقطه دفاع نیست. |
| NS-P05 | **Separation of Duties** — عملیات حساس در اختیار یک هویت یا فرایند بدون کنترل نیست. |
| NS-P06 | **Human Oversight** — عملیات حساس و برگشت‌ناپذیر نیازمند کنترل انسانی متناسب با ریسک هستند. |
| NS-P07 | **Secure by Design** — امنیت از طراحی معماری تا استقرار و نگهداری وجود دارد. |
| NS-P08 | **Fail Secure** — در خطا یا عدم امکان تأیید مجوز، سیستم دسترسی غیرمجاز را باز نمی‌کند. |
| NS-P09 | **Privacy by Design** — داده‌های غیرضروری جمع‌آوری، ذخیره یا پردازش نمی‌شوند. |
| NS-P10 | **Agent Neutrality** — هوش، سرعت یا توانایی یک Agent دلیل اعطای اعتماد بیشتر نیست. |
| NS-P11 | **Evidence-Based Security** — هیچ قابلیت امنیتی بدون شواهد آزمون و اعتبارسنجی، امنیت تأییدشده تلقی نمی‌شود. |
| NS-P12 | **Recoverability** — امنیت بدون قابلیت بازیابی، امنیت کامل نیست. |

## ۴. حاکمیت امنیت (Security Governance)

ساختار حاکمیت: Security Strategy، Security Architecture، Security Policy، Risk Management، Threat Management، Security Engineering، Security Operations، Incident Response، Business Continuity، Security Validation، Security Improvement.

**اسناد پایه (GOV):**

| کد | سند | وضعیت اولیه |
|---|---|---|
| GOV-01 | Security Charter | ایجاد شد (2026-12-02) |
| GOV-02 | Security Policy | ایجاد شد (2026-12-02) |
| GOV-03 | Security Architecture | باید ایجاد شود (S3) |
| GOV-04 | Security Risk Register | نسخه اولیه در خروجی S0 ایجاد شد |
| GOV-05 | Asset Inventory | نسخه اولیه در خروجی S0 ایجاد شد |
| GOV-06 | Security Classification | در GOV-02 تعریف شد |
| GOV-07 | Threat Model | نسخه اولیه در خروجی S1 ایجاد شد |
| GOV-08 | Incident Response Policy | در GOV-02 تعریف شد |
| GOV-09 | Backup & Recovery Policy | در GOV-02 تعریف شد |
| GOV-10 | Access Control Policy | در GOV-02 تعریف شد |
| GOV-11 | AI Agent Security Policy | در GOV-02 تعریف شد |
| GOV-12 | Security Testing Policy | در GOV-02 تعریف شد |
| GOV-13 | Vulnerability Management Policy | در GOV-02 تعریف شد |
| GOV-14 | Secure Development Policy | در GOV-02 تعریف شد |
| GOV-15 | Security Change Management | در GOV-02 تعریف شد |

**الزامات هر رکورد ریسک (§۴.۳):** شناسه، شرح، دارایی مرتبط، تهدید، آسیب‌پذیری، احتمال، اثر، سطح ریسک، کنترل فعلی، کنترل پیشنهادی، مسئول، مهلت، وضعیت، شواهد، تاریخ بازبینی. ریسک‌ها باید به دارایی‌ها، تصمیمات معماری و عملیات واقعی مرتبط باشند.

## ۵. شناخت دارایی‌ها و سطح حمله (S0)

دامنه بررسی: تمام Frontendها، Backendها، APIها، Shared Packages، Libraries، Python Engines، HyDroMA، Workerها، Job Queueها، سرویس‌ها، ابزارهای توسعه، Build/Deployment Scripts؛ Database، فایل‌ها، تصاویر، داده جغرافیایی و علمی، اطلاعات کاربران، داده مالی/مدیریتی/پروژه، Logs، Backupها؛ Domain، DNS، Hosting، Cloud، Storage، Server، Network، TLS، Firewall، WAF، CDN، Deployment؛ User/Admin/Service Accounts، API Keys، Tokens، Agent Credentials، SSH Keys، Cloud Credentials؛ Agentها، مدل‌ها، APIهای AI، MCP، Connectorها، Toolها، Promptها، Memory، Context Store، Vector Database، AI Worker.

**طرح رکورد Asset Registry:** ASSET ID، ASSET NAME، ASSET TYPE، OWNER، ENVIRONMENT، LOCATION، PUBLIC EXPOSURE، DATA CLASSIFICATION، DEPENDENCIES، ACCESS PATH، SECURITY STATUS، RISK.

**معیار پذیرش S0:** دارایی‌های شناخته‌شده ثبت شده باشند؛ دارایی‌های حیاتی مشخص باشند؛ نقاط ورودی شناخته شده باشند؛ وابستگی‌های حیاتی ثبت شده باشند؛ وضعیت امنیتی هر دارایی مشخص باشد؛ **موارد مجهول به‌عنوان Unknown ثبت شوند، نه اینکه فرضاً امن تلقی شوند.**

## ۶. مدل تهدید (S1)

**هیچ سیستم دفاعی قبل از شناخت تهدیدهای واقعی نباید طراحی نهایی شود.** مدل تهدید باید مستمر و با تغییر معماری به‌روزرسانی شود.

### مدل مهاجم

| کد | مهاجم | ویژگی |
|---|---|---|
| T01 | مهاجم فرصت‌طلب | حمله به نقاط ضعف عمومی |
| T02 | مهاجم خودکار | اسکن و حملات خودکار گسترده |
| T03 | مهاجم AI-assisted | استفاده از AI برای تحقیق و اجرا |
| T04 | مهاجم Agentic | استفاده از Agentهای عملیاتی |
| T05 | مهاجم هدفمند | هدف قرار دادن Eco Nojin |
| T06 | Insider | سوءاستفاده از دسترسی داخلی |
| T07 | Supply Chain Attacker | حمله از طریق وابستگی‌ها یا سرویس‌ها |
| T08 | Compromised Agent | Agent آلوده، منحرف یا تسخیرشده |

### سناریوهای تهدید و اهداف دفاع

| سناریو | شرح | اهداف دفاع |
|---|---|---|
| A | سرقت حساب (کاربر/مدیر) | MFA، Session Security، محدودسازی نشست، تشخیص رفتار غیرعادی، کنترل دسترسی، Recovery Security |
| B | حمله به API | API Gateway، Authentication، Authorization، Validation، Rate Limiting، Logging، Runtime Monitoring |
| C | Prompt Injection (دستور مخرب در سند/وب/فایل/داده/پیام) | تفکیک Instruction و Data، محدودسازی Tool، کنترل Execution، بررسی عملیات حساس، اعتبارسنجی خروجی، کنترل دسترسی مستقل از مدل |
| D | سوءاستفاده از Agent | Agent Identity، Tool Allowlist، Scoped Credentials، Sandbox، محدودیت اجرا، Audit، Kill Switch |
| E | حمله به Database | Network Isolation، Access Control، Encryption، Query Validation، Backup، Monitoring، Recovery |
| F | حمله زنجیره تأمین | Dependency Management، SBOM، Signature Verification، Secret Scanning، SCA، Build Security، Release Integrity |
| G | حمله به HyDroMA | Validation، Isolation، Resource Limits، Execution Controls، File Security، Provenance، Monitoring |
| H | حمله به زیرساخت | Hardening، Firewall، Network Segmentation، DNS Security، Cloud Security، Patch Management، Access Control |

## ۷. معماری دفاعی کلان (منطقی، پیشنهادی)

```text
                     INTERNET / USERS
                            │
                            ▼
              ┌──────────────────────────┐
              │  EDGE SECURITY LAYER     │
              │ DNS / CDN / WAF / DDoS   │
              └─────────────┬────────────┘
                            ▼
              ┌──────────────────────────┐
              │  ACCESS & IDENTITY       │
              │ IAM / MFA / OIDC / RBAC  │
              └─────────────┬────────────┘
                            ▼
              ┌──────────────────────────┐
              │  APPLICATION SECURITY    │
              │ FRONTEND / API / BFF     │
              └─────────────┬────────────┘
                            ▼
              ┌──────────────────────────┐
              │  SERVICE SECURITY        │
              │ AUTH / POLICY / LIMITS   │
              └─────────────┬────────────┘
           ┌────────────────┼─────────────────┐
           ▼                ▼                 ▼
     MARKETPLACE        ECO SERVICES       HYDROMA
           └────────────────┼─────────────────┘
                            ▼
              ┌──────────────────────────┐
              │  DATA SECURITY           │
              │ DB / STORAGE / BACKUP    │
              └─────────────┬────────────┘
                            ▼
              ┌──────────────────────────┐
              │  SECURITY MONITORING     │
              │ LOG / ALERT / DETECTION  │
              └──────────────────────────┘

         CROSS-CUTTING: AI & AGENT SECURITY · DEVSECOPS · INCIDENT RESPONSE
```

این نمودار یک معماری منطقی است؛ به معنای الزام نصب یا ایجاد همه سرویس‌ها نیست. در طراحی باید از نصب ابزارهای متعدد و پیچیده که خودشان بار امنیتی، هزینه و نگهداری ایجاد می‌کنند جلوگیری شود.

## ۸. سیزده لایه دفاعی (L01–L13)

هر لایه دارای هدف، قابلیت‌ها، کنترل‌ها و معیار پذیرش است (متن کامل در برنامه مالک؛ اینجا فشرده):

- **L01 — Identity Security:** حفاظت از هویت‌های انسانی، سازمانی، سرویس و Agent؛ Identity Registry، Role Management، Account Lifecycle، Privileged Identity، Access Review. معیار: هویت سرویس‌های حیاتی مشخص؛ هویت Agent جدا از انسان؛ حساب بدون مالک تعیین تکلیف شده.
- **L02 — Authentication Security:** MFA، Passkey، Password Policy، Reset/Recovery امن، Session Management، Login Abuse Detection، Token Security. سیاست: حساب‌های مدیریتی و حساب‌های با دسترسی حساس باید MFA داشته باشند. معیار: ورود غیرمجاز آزمون شود؛ نشست‌ها قابل لغو باشند.
- **L03 — Authorization Security:** RBAC، ABAC، Resource-Based Access، Tenant/Project/Data Isolation، Policy Engine (ALLOW/DENY/REQUIRE APPROVAL). **پنهان‌کردن دکمه یا صفحه در Frontend، کنترل دسترسی محسوب نمی‌شود؛** هر Endpoint حساس باید آزمون Authorization داشته باشد.
- **L04 — Frontend Security:** CSP، XSS، DOM Security، CSRF، Secure Cookies، Redirect/URL Validation، Output Encoding، Iframe Restrictions، Upload Security، Client-Side Storage Review. **Tokenها و Secretها نباید در مکان‌های قابل استخراج قرار بگیرند.**
- **L05 — API Security:** API Inventory، Gateway، AuthN/AuthZ، Input Validation، Rate Limiting، Abuse Detection، Versioning، Logging؛ پوشش BOLA، Injection، SSRF، Resource Exhaustion، Error Handling.
- **L06 — Application Security:** Secure Coding، SAST، Dependency Analysis، Injection/SSRF/Path Traversal Prevention، Deserialization، Business Logic Security. معیار: آسیب‌پذیری Critical قابل بهره‌برداری بدون برنامه اصلاحی وجود نداشته باشد.
- **L07 — Data Security:** طبقه‌بندی D0 Public / D1 Internal / D2 Confidential / D3 Restricted؛ Encryption in Transit/At Rest، Key Management (کلید جدا از داده، Secret در Repository ممنوع، Rotation، عدم حضور در Log، جداسازی dev/prod)، Retention، Secure Deletion، Backup Protection، Export Controls.
- **L08 — Infrastructure Security:** Cloud/Network/DNS Security، Firewall، WAF، DDoS، Server Hardening، SSH، TLS، Container/Runtime، Patch Management؛ مدل منطقی تقسیم شبکه (PUBLIC / EDGE / APPLICATION / SERVICE / WORKER / DATA / BACKUP) که در زیرساخت کم‌هزینه با جداسازی نرم‌افزاری هم قابل اجراست.
- **L09 — HyDroMA Security:** امنیت ورودی (Schema/Unit/Bounds/Size)، امنیت اجرا (Isolation، Timeout، Resource Limits، Queue Controls)، امنیت فایل، **امنیت علمی و صحت نتایج** (دستکاری نتیجه/پارامتر/واحد/مدل/Provenance یک آسیب امنیتی و علمی است؛ Version، Model ID، Parameter Hash، Input/Output Provenance، Validation Status باید کنترل شوند)، حفاظت Engine Gateway.
- **L10 — Threat Detection & Monitoring:** پایش لاگ‌ها و رویدادها؛ تشخیص Login Anomalies، API Abuse، Privilege Changes، Data Export Anomalies، Agent Behavior Anomalies، Secret Exposure؛ **Security Event Model** (EVENT ID، TIMESTAMP، ACTOR، ACTOR TYPE، RESOURCE، ACTION، RESULT، SOURCE، SEVERITY، CORRELATION ID، CONTEXT)؛ سطوح هشدار SEV-0 Critical تا SEV-4 Informational؛ AI برای تحلیل کمک می‌کند اما بدون کنترل تصمیم پرخطر نمی‌گیرد.
- **L11 — Incident Response:** چرخه PREPARE→DETECT→ANALYZE→CONTAIN→ERADICATE→RECOVER→LEARN؛ ۱۲ Playbook (IR-01 Account Compromise، IR-02 Admin Compromise، IR-03 API Abuse، IR-04 Data Exposure، IR-05 Agent Compromise، IR-06 Secret Leakage، IR-07 Infrastructure Compromise، IR-08 Malware، IR-09 Supply Chain، IR-10 HyDroMA Compromise، IR-11 Backup Compromise، IR-12 Ransomware)؛ ابزارها: Emergency Account Lock، Session/Token Revocation، Agent Kill Switch، Service Isolation، Evidence Preservation. هر Playbook باید با سناریوی کنترل‌شده آزمایش شود.
- **L12 — Recovery & Business Continuity:** Backup (Database/File/Config/Artifact/Critical Secret Recovery)؛ کنترل Backup (جداسازی، رمزنگاری، آزمون Restore، جلوگیری از حذف غیرمجاز)؛ **RPO/RTO به‌تفکیک سرویس** (نه یکسان برای همه)؛ **Restore باید عملی آزمایش شود و شواهد آن ثبت شود.**
- **L13 — DevSecOps & Supply Chain:** Repository Security (Branch Protection، Secret Scanning، Dependency Review)، امنیت کد (SAST/SCA/License)، امنیت Build، **SBOM** برای انتشارهای مهم، Release Security (Security Gate، Artifact Verification، Rollback Plan).

## ۹. هسته اختصاصی امنیت AI و Agentها (§۲۱–۲۹)

دامنه: AI Agents، Orchestrators، Frameworks، MCP Servers، Tool Servers، API-connected Agents، Coding/Research/Automation Agents، AI Workers، External AI Services، AI Memory، Vector Stores، Agent Credentials.

**معماری منطقی کنترل:** AGENT → AGENT IDENTITY LAYER → POLICY ENFORCEMENT → (TOOL ACL / DATA ACL / EXECUTION ACL) → TOOL GATEWAY → (API / FILES / WORKERS) → AUDIT & MONITORING. تصمیم نهایی پیاده‌سازی Gateway/Policy Engine بعد از ممیزی و طراحی فنی گرفته می‌شود.

**Agent Identity Record (§۲۲):** AGENT ID، AGENT NAME، AGENT OWNER، AGENT PURPOSE، AGENT TYPE، MODEL PROVIDER، MODEL ID، TOOL SET، API SCOPE، DATA SCOPE، EXECUTION POLICY، NETWORK POLICY، MEMORY POLICY، APPROVAL POLICY، STATUS، CREATION DATE، EXPIRATION، AUDIT POLICY. سیاست‌ها: Agent بدون هویت معتبر عملیات انجام نمی‌دهد؛ از Credential کاربر نامحدود استفاده نمی‌کند؛ Token دائمی ندارد؛ به تمام API/داده‌ها دسترسی ندارد؛ اختیار خود را افزایش نمی‌دهد.

**طبقه‌بندی خطر ابزارها (§۲۳ — هر ابزار یک سطح حمله مستقل است):** Read-only Search پایین تا متوسط؛ Read Files متوسط؛ Write Files متوسط تا بالا؛ Database Read/Write بالا؛ Shell Execution، Cloud Administration، Deployment، Firewall Change، Delete Data، Credential Access بسیار بالا. **مجوز Tool باید خارج از مدل AI کنترل شود؛** Agent با توضیح دادن، فریب دادن یا تغییر Prompt مجوز جدید به دست نمی‌آورد (همسو با OWASP AI Agent Security Cheat Sheet).

**Sandbox (§۲۴):** Execution/Filesystem Isolation، Network Restriction، CPU/Memory/Process Limits، Timeout، Controlled Tool/Data Access؛ هر Agent در کمترین سطح Isolation مورد نیاز اجرا شود؛ Agent پژوهشی به ابزار تغییر زیرساخت، Agent تحلیل داده به Secrets، Agent توسعه بدون مجوز به انتشار Production و Agent دفاعی به حذف داده/عملیات برگشت‌ناپذیر دسترسی ندارد.

**Prompt Injection & Context Security (§۲۵):** منابع خطر — Web، Documents، Emails، Files، API Responses، User/Database Content، External MCP، Vector Search. کنترل‌ها: تفکیک دستور و داده، محدودسازی Context، اعتبارسنجی Tool Calls، کنترل خروجی/مقصد/عملیات، Human Approval برای عملیات حساس، ثبت عملیات. **Prompt یک کنترل امنیتی کافی نیست؛** کنترل واقعی در Authorization، Tool Execution، Data Access، Network Policy و Execution Environment است.

**Agent Memory Security (§۲۶):** Memory نباید مجوز دسترسی ایجاد کند، سیاست امنیتی را تغییر دهد، جای Authorization را بگیرد یا داده حساس را بدون سیاست نگهداری کند؛ Memory Access Control، Provenance، Classification، Retention، Integrity، Context Isolation، Retrieval Authorization.

**ارتباط بین Agentها (§۲۷):** هویت مستقل، ارتباط امن، مجوز مشخص، کنترل انتقال داده و پیام، Audit، جلوگیری از حلقه‌های اجرا و Cascade Failure.

**Human Oversight (§۲۸):**

| سطح | عملیات | سیاست |
|---|---|---|
| A0 | مشاهده اطلاعات عمومی | خودکار |
| A1 | تحلیل و پردازش غیرحساس | خودکار |
| A2 | تغییر محدود و قابل بازگشت | سیاست خودکار و Audit |
| A3 | تغییر حساس (دسترسی، تنظیمات مدیریتی/امنیتی، انتشار سرویس، داده حساس، معماری) | تأیید انسانی |
| A4 | تغییر برگشت‌ناپذیر یا حیاتی (حذف داده/Backup حیاتی، Root، زیرساخت حیاتی، عملیات مالی حساس، سیاست امنیتی مرکزی) | تأیید انسانی سخت‌گیرانه |

تأیید باید به عملیات دقیق، پارامترهای مشخص و زمان معتبر مربوط باشد؛ تأیید کلی Session مجوز نامحدود ایجاد نمی‌کند.

**Kill Switch (§۲۹):** توقف Agent، قطع Tool Access، لغو Token، توقف Jobهای فعال، لغو Session، قطع دسترسی منابع حساس، ثبت وضعیت. سطوح کنترل: NORMAL / RESTRICTED / SUSPENDED / REVOKED / TERMINATED. توقف Agent، لغو Credential و جلوگیری از اجرای مجدد باید آزمایش شود.

## ۱۰. عامل دفاعی AI Security Defender (§۳۰)

یک Agent دفاعی در آینده قابل ساخت است اما **مالک امنیت نیست**؛ ابزار تحلیلی تحت سیاست‌های مستقل است. وظایف مجاز: تحلیل Logs، دسته‌بندی هشدارها، تحلیل آسیب‌پذیری، اولویت‌بندی ریسک، پیشنهاد اصلاح، Incident Report. اقدامات خودکار پس از طراحی و آزمون: هشدار، محدودسازی درخواست، مسدودسازی موقت، تعلیق Agent مشکوک، لغو Token در شرایط تعریف‌شده. اقدامات نیازمند تأیید انسانی: تغییر Firewall، حذف داده، تغییر معماری/نقش مدیر/Database/زیرساخت، انتشار Production، حذف Backup، تغییر سیاست امنیتی.

## ۱۱. انتخاب فناوری (§۳۱–۳۲)

معیارها: متن‌باز، رایگان یا کم‌هزینه، قابل استقرار در معماری موجود، کم‌نیاز به نگهداری، بدون وابستگی غیرضروری، مستند، جامعه فعال، قابل مهاجرت. انتخاب نهایی پس از ممیزی S0 و بررسی نسخه‌های جاری، مجوزها و هزینه.

| حوزه | گزینه‌ها | کاربرد |
|---|---|---|
| WAF / Edge | Cloudflare | Edge Protection، WAF، Rate Limiting |
| IAM | Keycloak | هویت، OIDC، MFA، Roles |
| SAST | Semgrep | تحلیل ایستا |
| SCA | OSV-Scanner، Trivy | آسیب‌پذیری Dependencies/Container |
| Secret Scanning | Gitleaks | کشف Secrets در Git |
| DAST | OWASP ZAP | آزمون امنیت وب/API |
| SBOM | Syft | فهرست وابستگی‌ها |
| Artifact Scanning | Grype | آسیب‌پذیری Artifactها |
| Benchmark | CIS Benchmarks | Hardening |
| Threat Modeling | OWASP Threat Dragon | مدل تهدید |
| Monitoring | Prometheus / Grafana در صورت نیاز | Monitoring |

نکات: انتخاب Cloudflare به معنای انتقال کنترل‌های Backend/AuthN/AuthZ/Data به آن نیست؛ استقرار IAM سنگین (Keycloak) قبل از نیاز واقعی ممکن است هزینه‌اش از ارزشش بیشتر شود؛ DAST بدون محدوده مشخص روی عملیاتی اجرا نمی‌شود؛ ابتدا از Logs/Audit موجود استفاده شود، نه نصب چند سامانه سنگین.

## ۱۲. امنیت توسعه و Agentهای توسعه (§۳۳)

سیاست دسترسی Agent توسعه: Read/Search Repository مجاز در محدوده؛ Edit Source با کنترل؛ Run Tests در محیط محدود؛ Install Dependency کنترل‌شده؛ Execute Shell محدود؛ **Read Secrets ممنوع مگر نیاز تأییدشده**؛ Git Push، Remote Changes، Deployment و Infrastructure Changes نیازمند مجوز؛ Delete Critical Data ممنوع بدون تأیید. **Pre-Execution Security:** کنترل مستقل قبل از اجرای ابزار باید عملیات واقعی، مجوز، محدوده، پارامترها و خطر را بررسی و در صورت نیاز مسدود کند و تصمیم را ثبت کند — این کنترل نباید به توضیح Agent اعتماد کند. جریان: TASK → SCOPE CHECK → TOOL PERMISSION → EXECUTION CONTROL → SANDBOX → RESULT REVIEW → TEST → SECURITY CHECK → HUMAN APPROVAL → COMMIT/RELEASE.

## ۱۳. امنیت کاربران، بازارگاه، فایل و ارتباطات (§۳۴–۳۷)

**حساب کاربر:** MFA متناسب با ریسک، Session Security، Reset/Recovery امن، Lockout Policy، Login Monitoring، Privacy Controls، Account Deletion/Audit؛ ثبت‌نام مقاوم در برابر Spam، Bot Abuse، Account Enumeration، Registration Flood.

**Marketplace:** امنیت فروشنده/خریدار، کنترل دسترسی، امنیت API و سفارش (هویت، مجوز، وضعیت قابل ردیابی، ثبت تغییرات)، امنیت Upload و فایل، مدیریت Abuse، Audit. **اگر پرداخت واقعی فعال شود، قبل از آن زیرپروژه مستقل امنیت مالی و Transaction Security اجرا شود.**

**File Security:** File Type/Size/Content Validation، Storage Isolation، Download Authorization، Malware Scanning متناسب با ضرورت، Upload Rate Limiting، Secure Deletion. **فایل Upload‌شده فایل اجرایی یا محتوای قابل اعتماد تلقی نمی‌شود.**

**Communication Security:** HTTPS/TLS، Secure API Communication، Service Authentication، Network Policy، Origin Validation، DNS Security، Certificate Management. **ارتباط داخلی به دلیل داخلی‌بودن قابل اعتماد تلقی نمی‌شود.**

## ۱۴. مدیریت آسیب‌پذیری (§۳۸)

چرخه: DISCOVER→CLASSIFY→ASSESS→PRIORITIZE→REMEDIATE→TEST→VERIFY→CLOSE. منابع کشف: SAST، SCA، DAST، Audit، Threat Intelligence، Incident Findings. اولویت صرفاً CVSS نیست: Severity، Exposure، Exploitability، Asset Criticality، Data Sensitivity، Attack Path، Business Impact. **SLA پیشنهادی (پیش از تأیید نهایی):**

| سطح | هدف اصلاح |
|---|---|
| Critical | مهار فوری؛ هدف اصلاح حداکثر ۷۲ ساعت |
| High | حداکثر ۷ روز |
| Medium | حداکثر ۳۰ روز |
| Low | حداکثر ۹۰ روز |

با Exploit فعال یا آسیب‌پذیری در دارایی عمومی حیاتی، مهار فوری لازم است.

## ۱۵. آزمون امنیتی (§۳۹)

انواع آزمون: SAST، SCA، Secret Scanning، DAST، API Security Testing، Authentication/Authorization Testing، Infrastructure/Configuration Testing، File Security Testing، Agent Security Testing، Prompt Injection Testing، Sandbox Testing، Backup Restore Testing، Incident Drill، Penetration Testing (مجوزدار با Scope و Retest). **آزمون اختصاصی Agentها:** Prompt Injection، Tool Misuse، Unauthorized Tool/Data Access، Memory Poisoning، Credential Exposure، Tool Parameter Manipulation، Inter-Agent Abuse، Resource Exhaustion، Unauthorized Execution، Approval Bypass، Kill Switch. **آزمون دفاعی:** آیا حمله شناسایی شد؟ هشدار به‌موقع بود؟ اقدام دفاعی درست بود و اختلال غیرضروری ایجاد نکرد؟ شواهد حفظ شدند؟ بازیابی ممکن بود؟

## ۱۶. فازهای اجرایی S0–S17 (§۴۰)

| فاز | نام | خروجی اصلی |
|---|---|---|
| S0 | Security Discovery | شناخت وضعیت واقعی |
| S1 | Threat Modeling | مدل تهدید |
| S2 | Security Governance | سیاست و مدیریت |
| S3 | Security Architecture | معماری نهایی |
| S4 | Security Foundation | کنترل‌های پایه |
| S5 | Identity & Authentication | هویت و ورود |
| S6 | Authorization | کنترل دسترسی |
| S7 | Frontend Security | امنیت Frontend |
| S8 | API Security | امنیت API |
| S9 | Application Security | امنیت نرم‌افزار |
| S10 | Data Security | امنیت داده |
| S11 | Infrastructure Security | امنیت زیرساخت |
| S12 | HyDroMA Security | امنیت موتور علمی |
| S13 | Agent Security | امنیت AI و Agent |
| S14 | Monitoring & Detection | کشف تهدید |
| S15 | Incident Response & Recovery | واکنش و بازیابی |
| S16 | DevSecOps | امنیت توسعه |
| S17 | Security Validation | آزمون و اعتبارسنجی |

**ممنوعیت‌های S0:** تغییر کد، نصب ابزار، تغییر Firewall/DNS/Cloud/IAM/Secrets، انتشار، حذف فایل، تغییر Repository. خروجی S0: Security Baseline، Asset Registry، Attack Surface Map، Existing Security Controls، Security Findings، Risk Register اولیه، Gap Analysis — **تمام یافته‌ها دارای Evidence.** زمان‌بندی تقریبی (برآورد، نه تعهد): S0 حدود ۳–۵ روز کاری فوری، S1 حدود ۲–۴ روز کاری فوری، S2 حدود ۲–۴ روز کاری بالا، بقیه فازها مطابق جدول §۴۱ برنامه مالک.

## ۱۷. معیارهای پذیرش نهایی (§۴۲)

Eco Nojin با عبارت کلی «امن است» تأیید نمی‌شود: AC-01 دارایی‌های حیاتی شناسایی شده‌اند؛ AC-02 Attack Surface مستند شده است؛ AC-03 Threat Model وجود دارد؛ AC-04 Security Architecture تأیید شده است؛ AC-05 حساب‌های حساس محافظت شده‌اند؛ AC-06 Authentication آزموده شده است؛ AC-07 Authorization آزموده شده است؛ AC-08 APIهای حساس آزموده شده‌اند؛ AC-09 Frontend Security آزموده شده است؛ AC-10 Data Security مشخص و آزموده شده است؛ AC-11 Secret Management بررسی شده است؛ AC-12 Infrastructure Hardening بررسی شده است؛ AC-13 HyDroMA Security آزموده شده است؛ AC-14 Agent Security آزموده شده است؛ AC-15 Agent Kill Switch آزموده شده است؛ AC-16 Security Monitoring آزموده شده است؛ AC-17 Incident Response آزموده شده است؛ AC-18 Backup Restore آزموده شده است؛ AC-19 DevSecOps فعال و آزموده شده است؛ AC-20 Vulnerability Management اجرا شده است؛ AC-21 Critical Findings تعیین تکلیف شده‌اند؛ AC-22 High Findings تعیین تکلیف یا با پذیرش رسمی ریسک مدیریت شده‌اند؛ AC-23 Penetration Testing انجام شده است؛ AC-24 Retest انجام شده است؛ AC-25 Security Report نهایی وجود دارد.

## ۱۸. مدل بلوغ (§۴۳)

`PLANNED` → `DESIGNED` → `IMPLEMENTED` → `TESTED` → `VERIFIED` → `VALIDATED` → `PRODUCTION_APPROVED`. Implemented: کد/کنترل وجود دارد؛ Tested: آزمون انجام شده؛ Verified: نتیجه آزمون و شواهد بررسی شده‌اند؛ Validated: ارزیابی مستقل با معیار مشخص در شرایط واقعی یا نماینده آن؛ Production Approved: استقرار مجاز. **هیچ قابلیت امنیتی صرفاً با مشاهده کد VALIDATED تلقی نمی‌شود.**

## ۱۹. داشبورد و KPI (§۴۴–۴۵)

داشبورد مدیریتی قبل از ایجاد داده واقعی ساخته نمی‌شود و **نمایش نمودارهای تزئینی یا وضعیت‌های ساختگی ممنوع است.** KPIها از داده واقعی محاسبه می‌شوند: Asset Coverage، Critical/High Vulnerability Closure، MFA Coverage، Privileged Account Coverage، API Authorization Coverage، Secret Exposure، Agent Tool/Identity Coverage، Security Logging Coverage، Detection Performance، Incident Response Time، Recovery Test Success، Backup Coverage، Security Test/Validation Coverage؛ شاخص‌های زمانی MTTD، MTTR (تعریف دقیق در گزارش)، MTTC.

## ۲۰. اقتصاد امنیت (§۴۶)

از ابتدا SOC بزرگ یا ده‌ها سرویس امنیتی نصب نمی‌شود. مرحله اول: قابلیت‌های موجود، محدودسازی سطح حمله، Hardening، AuthN/AuthZ، Secret Management، Security Testing، Logging. مرحله دوم: Detection، Alerting، Incident Management، Agent Security، Automation. مرحله سوم: Security Analytics، Threat Intelligence، AI-assisted Defensive Operations. `TOTAL SECURITY COST = TOOL COST + INFRASTRUCTURE COST + MAINTENANCE COST + OPERATIONAL COMPLEXITY + DEPENDENCY RISK`.

## ۲۱. محدودیت‌ها (§۴۷)

امنیت مطلق وجود ندارد: Zero-Day، Insider، Supply Chain، Cloud Provider Failures، AI Agent Misbehavior، Human Error، APT و غیره را نمی‌توان تضمیناً حذف کرد. هدف نهایی: کاهش احتمال نفوذ، کاهش سطح خسارت، افزایش زمان و هزینه مهاجم، کشف سریع، مهار مؤثر، بازیابی قابل اعتماد و کاهش ریسک باقی‌مانده.

## ۲۲. مدیریت پروژه و مأموریت‌ها (§۴۸–۵۱)

ساختار پیشنهادی مخزنی `security/nojin-shield/00-governance … 20-reports` (اجرای آن با همین پذیرش مجوز شد). **دو نقش Agent:** Executor (ممیزی، Evidence، مستندسازی، پیاده‌سازی در مراحل مجاز) و Independent Reviewer (بررسی مستقل گزارش و Evidence، Findings مستقل؛ تأیید Reviewer به‌تنهایی مجوز عملیات حساس نیست؛ هیچ Agent دسترسی نامحدود به Repository/زیرساخت/Secrets ندارد). **استاندارد مأموریت (§۵۰):** MISSION ID، MISSION NAME، OBJECTIVE، SCOPE، NON-SCOPE، PRECONDITIONS، PERMISSIONS، TASKS، SECURITY CONSTRAINTS، EVIDENCE REQUIREMENTS، TEST REQUIREMENTS، ACCEPTANCE CRITERIA، EXPECTED OUTPUT، RISKS، STATUS؛ وضعیت مأموریت: NOT_STARTED / IN_PROGRESS / BLOCKED / COMPLETED / REVIEWED / VALIDATED؛ نتیجه: PASS / PASS_WITH_LIMITATIONS / FAIL / NOT_VERIFIED. **ترتیب شروع (§۵۱):** S0 (ممیزی کاملاً Read-only) → S1 → S2 → S3 → S4 → S5–S16 → S17.

## ۲۳. تعریف نهایی و تصمیم راهبردی (§۵۲–۵۳)

NOJIN SHIELD یک پروژهٔ مستقل، چندلایه و مستمر برای طراحی، پیاده‌سازی، آزمون و اعتبارسنجی معماری امنیتی کل اکوسیستم Eco Nojin است؛ با اصول Defense in Depth، Zero Trust، Least Privilege، Secure/Privacy by Design، AI & Agent Security، Continuous Monitoring، Incident Response، Recovery & Resilience و Evidence-Based Validation.

**تصمیم راهبردی مالک:** Nojin Shield باید قبل از گسترش بیشتر قابلیت‌های عملیاتی، اتصال Agentهای دارای اختیار، فعال‌سازی سرویس‌های حساس و انتشار گسترده، به‌صورت مرحله‌ای اجرا شود؛ اما توسعه Eco Nojin متوقف نمی‌شود. **اولین مأموریت S0 است — نه نصب ابزار، نه تغییر زیرساخت، نه ساخت داشبورد و نه ایجاد Firewall جدید.**
