# BBlog v2.0 — AI Publishing, Analytics & Subscriptions

BBlog has been upgraded from Appwrite + Redux to a full-stack platform powered by:
- **Frontend:** React 18, Vite, **Zustand**, **TanStack React Query**, **Tiptap**, **Recharts**, Tailwind CSS
- **Backend:** Node.js + Express (`server/`)
- **Database:** **Neon Serverless Postgres** with **`pgvector`** & full-text search
- **AI Stack:** **Gemini API (`@google/genai`)**, **LangChain**, and **LangGraph**
- **Payments:** **Stripe**, **Razorpay**, and built-in Demo/Sandbox checkout

## Quick Start

### 1. Backend Setup (`server/`)
```bash
cd server
cp .env.example .env
# Fill DATABASE_URL (Neon Postgres), JWT secrets, and GEMINI_API_KEY in server/.env
npm install
npm run db:seed
npm run dev
```

Demo login seeded by `npm run db:seed`:
- **Email:** `demo@bblog.dev`
- **Password:** `Demo@1234`

### 2. Frontend Setup (`D:\Atanu\BBlog`)
```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Vite automatically proxies `/api` and `/uploads` to `http://localhost:5000`.
