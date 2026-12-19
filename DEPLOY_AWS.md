# Deploying BBlog to AWS + Vercel/CloudFront

1. **Database:** Keep your managed **Neon Serverless Postgres** (`pgvector` enabled).
2. **Media Storage:** Set `STORAGE_PROVIDER=cloudinary` (or S3) in `server/.env` so cover images and generated audio persist across container restarts.
3. **Backend (AWS ECS Fargate or EC2 + Docker):**
   - Build & push `server/Dockerfile` to Amazon ECR, or run `docker compose up -d` on EC2 behind an ALB/Nginx with HTTPS.
   - Set `NODE_ENV=production`, `CLIENT_URL=https://your-domain.com`, `SERVER_URL=https://api.your-domain.com`.
4. **Frontend (Vercel or AWS S3 + CloudFront):**
   - Build with `VITE_API_URL=https://api.your-domain.com npm run build` and serve `dist/`.
5. **CI/CD:** `.github/workflows/ci.yml` automatically lints, builds, and runs backend tests on every push to `main`.
