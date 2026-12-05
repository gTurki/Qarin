# Deploying Qarin on Railway

Three Railway services in one project: MySQL, the Spring Boot backend (repo root) and the Next.js frontend (`frontend/`). No code changes are needed; everything is set through environment variables.

## 1. Project and database

1. On railway.com: **New Project → Deploy from GitHub repo →** `gTurki/Qarin`. This first service is the backend.
2. In the same project: **+ New → Database → MySQL**.

## 2. Backend (Spring Boot)

- **Settings → Root Directory:** leave empty (the backend is at the repo root).
- **Variables:**

  ```
  SPRING_DATASOURCE_URL=jdbc:mysql://${{MySQL.MYSQLHOST}}:${{MySQL.MYSQLPORT}}/${{MySQL.MYSQLDATABASE}}?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Riyadh
  SPRING_DATASOURCE_USERNAME=${{MySQL.MYSQLUSER}}
  SPRING_DATASOURCE_PASSWORD=${{MySQL.MYSQLPASSWORD}}
  QARIN_JWT_SECRET=<a long random string, 40+ characters>
  SERVER_PORT=8080
  ```

- **Settings → Networking → Generate Domain** on port 8080. Copy it, e.g. `qarin-api.up.railway.app`.

## 3. Frontend (Next.js)

- **+ New → GitHub Repo →** the same repository again.
- **Settings → Root Directory:** `frontend`
- **Variables:**

  ```
  NEXT_PUBLIC_API_URL=https://qarin-api.up.railway.app/api
  ```

- **Generate Domain** and copy it, e.g. `qarin.up.railway.app`.

## 4. Connect the two

Add to the backend's variables (it redeploys automatically):

```
QARIN_CORS_ORIGINS=https://qarin.up.railway.app
```

## 5. Check

Open the frontend URL and log in with any demo account (password `Qarin@2026`). Demo data is seeded automatically on the first start.

## Notes

- `NEXT_PUBLIC_API_URL` is read at build time: after changing it, **Redeploy** the frontend.
- If the backend build fails on the Java version, add `RAILPACK_JDK_VERSION=21` (or `NIXPACKS_JDK_VERSION=21` if the build uses Nixpacks).
- Every push to `main` redeploys both services.
- The AI summary needs `ANTHROPIC_API_KEY` and `QARIN_CHAT_MODEL=anthropic`; without them the site uses its rule-based fallback.
- Anyone with the link can sign in with the demo accounts, so do not put real data in this deployment.
