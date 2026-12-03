# قارِن · Qarin

منصة موحّدة لطلب عروض التأمين الصحي للشركات. الشركة تحدد المنافع والمستشفيات مرة وحدة، وكل شركات التأمين تسعّر على نفس الطلب بالضبط، فتصير المقارنة عادلة وما فيه مفاجآت بعد التعاقد.

A single request-for-quotation platform for Saudi group medical insurance. Built for the
Insurance Authority Hackathon 2026 (AI & Data track).

## What it does

| Role | What they see |
|---|---|
| Employer (`CLIENT`) and broker (`BROKER`) | Build one request: classes, benefits, hospitals from a unified list, census. Send it to every insurer. Compare all quotes side by side, with every gap flagged in red. Award. |
| Insurer (`INSURER`) | Open requests (benefits, hospitals, census). Price per member category, per class. Never sees another insurer's price. Smart price suggestion and PDF extraction hooks. |
| Regulator (`REGULATOR`) | Market benefit levels, aggregated price per member, compliance per insurer, gaps caught before contract. |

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
| `broker@qarin.sa` | Broker for the same employer |
| `nakheel@qarin.sa`, `dir@qarin.sa`, `mathalla@qarin.sa` | Insurers that already quoted |
| `rawa@qarin.sa` | Insurer that has not quoted yet (use it live) |
| `ia@qarin.sa` | Insurance Authority |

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

## Demo Day script (3 minutes)

1. **Employer** (`client@qarin.sa`): open "طلب جديد" to show how a request is built: two
   classes, five hospitals from the unified list, benefits, census. The seeded request
   "تجديد التأمين الطبي للموظفين 2027" is already sent.
2. **Insurer** (`rawa@qarin.sa`): open the request, press "اقتراح أسعار ذكي", untick one
   requested hospital to show it turns red, submit.
3. **Employer** again: open the request. The cheapest total (النخيل) is missing Dr. Sulaiman
   Al Habib Hospital and is flagged in red. مظلة looks cheap but does not insure 6 seniors
   and cuts dental. The platform recommends درع الصحة. Press "حلّل العروض" for the summary.
4. **Regulator** (`ia@qarin.sa`): gaps caught before contract, compliance per insurer.

## API overview

| Method | Path | Role |
|---|---|---|
| POST | `/api/auth/login`, `/api/auth/register` | public |
| GET | `/api/hospitals`, `/api/insurers` | public |
| GET/POST | `/api/client/rfqs` | client, broker |
| GET/PUT | `/api/client/rfqs/{id}` | client, broker |
| POST | `/api/client/rfqs/{id}/publish`, `/close`, `/award/{quoteId}` | client, broker |
| GET | `/api/client/rfqs/{id}/comparison`, `/summary` | client, broker |
| GET | `/api/insurer/rfqs`, `/api/insurer/rfqs/{id}` | insurer |
| GET/POST | `/api/insurer/rfqs/{id}/quote` | insurer |
| GET | `/api/insurer/rfqs/{id}/price-suggestion` | insurer |
| POST | `/api/insurer/extract` (multipart PDF) | insurer |
| GET | `/api/insights/market` | any signed-in user (no prices) |
| GET | `/api/regulator/overview` | regulator |
