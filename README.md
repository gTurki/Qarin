# قارِن · Qarin

منصة موحّدة لطلب عروض التأمين الصحي للشركات. الشركة تحدد المنافع والمستشفيات مرة وحدة، وكل شركات التأمين تسعّر على نفس الطلب بالضبط، فتصير المقارنة عادلة وما فيه مفاجآت بعد التعاقد.

A single request-for-quotation platform for Saudi group medical insurance. Built for the
Insurance Authority Barmajan 2026 (برمجان هيئة التأمين, AI & Data track).

## What it does

| Role | What they see |
|---|---|
| Employer (`CLIENT`) | Company profile once (CR number, founding date). A four-step request: census from Excel (read-only, classes reorderable; data problems such as a 10-year-old employee block the next step until the file is fixed, or each problem is acknowledged or disputed with a reason, which insurers see once they price), claims-experience PDF (30 months, or since founding for companies under 2.5 years), benefits per class within regulatory floors, review. Track the request from the home page. Compare all quotes per class or for all classes, pick per class, ask an insurer to negotiate. Policy performance dashboard. |
| Insurer (`INSURER`) | Open requests (benefits, hospitals, census). Price per member category, per class. Never sees another insurer's price. Smart price suggestion and PDF extraction hooks. |
| Platform admin (`ADMIN`) | Creates client and insurer accounts (with a new or existing company or insurer) and hands over a one-time temporary password; suspends, reactivates and resets accounts; sees every request with client names and can close a duplicate or misused one; sees client companies and insurers with their activity; market indicators (benefit levels, aggregated price per member, compliance per insurer, gaps caught before contract) to share with the Insurance Authority. |

Core rule: quotes are compared hospital by hospital, never by network name. "NW5" at one
insurer and "Net 1" at another are both mapped to the same named hospitals.

The comparison engine (`ComparisonService`) flags:

- requested hospital not included (red)
- benefit below the request: limits, room type, chronic, pre-existing (red)
- member category not priced, so fewer members insured (red)
- higher co-payment, declared exclusions (orange)
- extra hospitals or better benefits (green)

It ranks quotes by total and by cost per covered member, and recommends the cheapest quote
with no red flags.

## Stack

- Backend: Spring Boot 4.2, Java 21, Spring Security (JWT), Spring Data JPA, MySQL/MariaDB (XAMPP), Spring AI (optional Claude)
- Frontend: Next.js 16, React 19, Tailwind 4, Arabic RTL, fonts bundled (works offline)
- AI: pluggable model service over HTTP, contract in [`docs/AI_INTEGRATION.md`](docs/AI_INTEGRATION.md), stub in [`ai-service/`](ai-service)

## Run locally

1. Start MySQL from the XAMPP control panel. Database `qarin_db`, user `root`, no password
   (created automatically if missing).
2. Backend, from the repository root:

   ```bash
   ./mvnw spring-boot:run        # Windows: mvnw.cmd spring-boot:run
   ```

   Runs on http://localhost:8080. On an empty database it creates the tables and seeds
   32 hospitals, 4 demo insurers, demo accounts and the Demo Day scenario.
3. Frontend:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

   Open http://localhost:3000.

To reset the demo data, drop the tables in `qarin_db` (or the whole database) and restart the backend.

### Demo accounts

Password for every account: `Qarin@2026`. The login page has one-click buttons.

| Email | Role |
|---|---|
| `client@qarin.sa` | Employer, شركة مسار للمقاولات |
| `nakheel@qarin.sa`, `dir@qarin.sa`, `mathalla@qarin.sa` | Insurers that already quoted |
| `rawa@qarin.sa` | Insurer that has not quoted yet (use it live) |
| `admin@qarin.sa` | Platform admin |

All insurers and companies are fictional. Hospital names are public provider names; their
network membership in the demo is invented.

### Configuration

| Variable | Default | Purpose |
|---|---|---|
| `QARIN_AI_URL` | empty | Team model service. Empty = rule-based fallback |
| `QARIN_JWT_SECRET` | dev value | Change outside local demos (32+ characters) |
| `QARIN_CORS_ORIGINS` | `http://localhost:3000` | Allowed frontend origins |
| `QARIN_CHAT_MODEL` / `ANTHROPIC_API_KEY` | `none` / empty | Optional Claude summaries |
| `NEXT_PUBLIC_API_URL` (frontend) | `http://localhost:8080/api` | Backend URL |

## Deploy

See [DEPLOY.md](DEPLOY.md) for hosting on Railway (MySQL, backend and frontend as three services).

## Demo Day script (3 minutes)

1. **Employer** (`client@qarin.sa`): open "طلب جديد" to show how a request is built: two
   classes, five hospitals from the unified list, benefits, census. The seeded request
   "تجديد التأمين الطبي للموظفين 2027" is already sent.
2. **Insurer** (`rawa@qarin.sa`): open the request, press "اقتراح أسعار ذكي", untick one
   requested hospital to show it turns red, submit.
3. **Employer** again: open the request. The cheapest total (النخيل) is missing Dr. Sulaiman
   Al Habib Hospital and is flagged in red. مظلة looks cheap but does not insure 6 seniors
   and cuts dental. The platform recommends درع الصحة. Press "حلّل العروض" for the summary.
4. **Admin** (`admin@qarin.sa`): create an insurer account and hand over the temporary password, see every request, then market indicators: gaps caught before contract, compliance per insurer.

## API overview

| Method | Path | Role |
|---|---|---|
| POST | `/api/auth/login` | public |
| POST | `/api/auth/password` | any signed-in user |
| GET | `/api/hospitals`, `/api/insurers` | public |
| GET/POST | `/api/client/rfqs` | client |
| GET/PUT | `/api/client/rfqs/{id}` | client |
| POST | `/api/client/rfqs/{id}/publish`, `/close`, `/award/{quoteId}` | client |
| POST/DELETE | `/api/client/rfqs/{id}/classes/{classId}/pick/{quoteId}`, `/classes/{classId}/pick` | client |
| POST | `/api/client/rfqs/{id}/quotes/{quoteId}/negotiate` | client |
| GET/PUT | `/api/client/profile` | client |
| POST | `/api/client/claims/extract` (multipart PDF) | client |
| POST/GET | `/api/client/census/check` (multipart xlsx/csv), `/api/client/census/template` | client |
| GET | `/api/client/rfqs/{id}/comparison`, `/summary` | client |
| GET | `/api/insurer/rfqs`, `/api/insurer/rfqs/{id}` | insurer |
| GET/POST | `/api/insurer/rfqs/{id}/quote` | insurer |
| POST | `/api/insurer/rfqs/{id}/start-pricing` | insurer |
| GET | `/api/insurer/rfqs/{id}/claims`, `/api/insurer/pricing` | insurer |
| GET | `/api/insurer/rfqs/{id}/price-suggestion` | insurer |
| POST | `/api/insurer/extract` (multipart PDF) | insurer |
| GET | `/api/insights/market` | any signed-in user (no prices) |
| GET | `/api/admin/overview`, `/api/admin/stats` | admin |
| GET/POST | `/api/admin/users` | admin |
| POST | `/api/admin/users/{id}/reset-password`, `/api/admin/users/{id}/active` | admin |
| GET | `/api/admin/companies`, `/api/admin/insurers`, `/api/admin/rfqs` | admin |
| POST | `/api/admin/rfqs/{id}/close` | admin |

## Request rules

- Company data lives in the profile; requests reuse it. A request title is generated from the policy year.
- Claims experience is mandatory: 30 months for companies older than 2.5 years; younger companies attach claims from their founding date.
- The policy start date comes from the claims report; offers close one day before it.
- Member counts come from the Excel census only. After a request is open, a change of more than 10% in members needs a new request.
- The annual limit per member is fixed at SAR 1,000,000 for every policy and cannot be changed.
- Benefit floors (Insurance Authority, enforced by the API): maternity is mandatory (min SAR 15,000), dental min SAR 2,000, optical min SAR 400, co-pay 0/5/10/15/20% with a per-visit cap of SAR 50 to 300 (locked at 0 with Nil co-pay).
- The first request is free; later requests carry a symbolic fee (shown, not charged, in the prototype).

## Insurer rules

- Insurers never see the client's name (only sector and region), so all contact goes through Qarin.
- Pricing is optional. Before committing, an insurer sees the request summary: members per class and relation, and the requested benefits and hospitals. Committing to price ("الالتزام بتسعير هذا الطلب", confirmed, no withdrawal) unlocks the request files: the census file with its check notes, the current table of benefits, the claims history and a pre-filled offer template; it then has 7 days (or until the request deadline, if sooner) to upload the offer, and the client sees that insurer as pricing.
- Contact details in the client's free-text notes are masked before insurers see them. The client's name, CR number and contact are revealed to an insurer only once the client chooses its offer.
- An offer is the insurer's PDF plus a total it types itself. Classes, networks and benefits are read from the PDF (offline, the offer is recorded against the requested benefits and the total is spread per member).
- Priced requests leave the available list and move to the offers dashboard: pricing, waiting for the client, won, partly won, not selected.
- There is no self sign-up. The admin provisions accounts with a temporary password that is shown once; the user must replace it at first sign-in before the rest of the platform opens. Suspended accounts cannot sign in, and their existing sessions stop working.

## Prototype limits

- Claims-report extraction and last year's table of benefits return fixed demo values. The production agent reads the different claims-report layouts insurers use.
- The policy performance dashboard shows demo figures for شركة مسار.
- Demo files: `docs/demo/employees_2026.xlsx` (605 members, 3 planted issues) and `docs/demo/claims_experience_masar.pdf`.

## Future work

- Ready-made benefit packages for establishments (like the packages on Tameeni), so small companies can pick a plan instead of building one.
