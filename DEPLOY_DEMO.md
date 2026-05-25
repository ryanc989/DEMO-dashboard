# Demo/Staging Deployment Guide

## 1) Create Firebase projects and aliases
- Create two separate Firebase projects:
  - `your-demo-project-id`
  - `your-staging-project-id`
- Update [`.firebaserc`](/c:/Users/User/DEMO-dashboard/.firebaserc):
  - `demo` -> `your-demo-project-id`
  - `staging` -> `your-staging-project-id`
- Do not use `fd-dashboard-c` or `fir-overview-44ffe`.

## 2) Environment variables
- Copy `.env.demo.example` to `.env.local` for local demo usage.
- Required:
  - `VITE_DATA_MODE=mock` (safe default)
  - Firebase `VITE_FIREBASE_*` values from demo/staging project
- Optional:
  - `VITE_FUNCTIONS_BASE_URL` only when `VITE_DATA_MODE=live`

## 3) Local startup
```bash
npm install
npm run dev
```
- Frontend will use mock data by default.
- Mock data entry points:
  - `public/mock-sales.json`
  - `public/mock-marketing.json`
  - `public/mock-data/*.json`

## 4) Deploy to demo/staging
```bash
# deploy demo
firebase use demo
npm run build
firebase deploy --only hosting

# deploy staging
firebase use staging
npm run build
firebase deploy --only hosting
```

## 5) If using live mode in staging
- Set `VITE_DATA_MODE=live`
- Set `VITE_FUNCTIONS_BASE_URL=https://<region>-<staging-project>.cloudfunctions.net`
- Ensure Functions and Storage targets are staging-only resources.
- Never point to production project IDs, buckets, or endpoints.
