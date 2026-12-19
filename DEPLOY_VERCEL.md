# Deploying BBlog to Vercel (Portable Multi-Cloud Setup)

This repository is structured so the **same code** deploys cleanly to **Vercel**, **AWS (EC2/ECS/S3)**, **Docker**, or **Render/Railway** without refactoring:

- **Root (`.`):** Vite + React frontend (`vercel.json` handles SPA deep linking)
- **`server/`:** Express backend (`src/index.js` exports `app` for Vercel Functions and automatically runs `app.listen()` on AWS/Docker/local)

---

## Step 1: Deploy Backend (`bblog-api`) on Vercel
1. Push your code to GitHub.
2. In Vercel Dashboard → **Add New Project** → import your repo.
3. Set **Root Directory** to `server` (Framework Preset: **Express** / Other).
4. Add Environment Variables:
   - `NODE_ENV=production`
   - `DATABASE_URL` (your Neon Postgres connection string)
   - `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`
   - `GEMINI_API_KEY`
   - `STORAGE_PROVIDER=cloudinary` + `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` *(required so uploaded covers/avatars persist on serverless)*
   - `CLIENT_URL=https://your-frontend.vercel.app`
   - `SERVER_URL=https://your-backend.vercel.app`
5. Deploy and copy your backend URL (e.g., `https://bblog-api.vercel.app`).

---

## Step 2: Deploy Frontend (`bblog`) on Vercel
1. In Vercel Dashboard → **Add New Project** → import the **same GitHub repo** again.
2. Leave **Root Directory** as `.` (Vite).
3. Either:
   - **Recommended (Same-origin cookies — works in Safari & Chrome):** Update root `vercel.json` to proxy `/api/*` to your backend URL before the SPA catch-all:
     ```json
     {
       "$schema": "https://openapi.vercel.sh/vercel.json",
       "rewrites": [
         { "source": "/api/(.*)", "destination": "https://bblog-api.vercel.app/api/$1" },
         { "source": "/(.*)", "destination": "/index.html" }
       ]
     }
     ```
     *(Leave `VITE_API_URL` unset when using the `/api` rewrite.)*
   - **Or direct API URL:** Set `VITE_API_URL=https://bblog-api.vercel.app` in Vercel Frontend Environment Variables.
4. Deploy!

---

## Switching to AWS Later (Zero Code Changes)
When you are ready to host on AWS (see `DEPLOY_AWS.md`):
- Deploy `server/Dockerfile` to **AWS ECS Fargate / App Runner / EC2** (runs `app.listen(PORT)` automatically because `process.env.VERCEL` is not set).
- Deploy `npm run build` (`dist/`) to **AWS S3 + CloudFront** with `VITE_API_URL=https://api.yourdomain.com`.
