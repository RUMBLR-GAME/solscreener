# PulseNFT

**Solana is our home. NFTs are our pulse.**

Real-time Solana NFT analytics — floor prices, whale tracking, mint discovery, market heatmaps.

## Repo Structure

```
pulsenft/
├── public/
│   ├── index.html          ← Frontend (self-contained)
│   └── favicon.svg         ← Brand icon
├── api/
│   ├── collections.js      ← GET /api/collections
│   ├── mints.js            ← GET /api/mints
│   ├── alerts.js           ← GET /api/alerts
│   ├── smart-money.js      ← GET /api/smart-money
│   └── cron/
│       ├── collections.js  ← Every 1 min — fetch & cache collection stats
│       └── mints.js        ← Every 5 min — discover new mints on-chain
├── lib/
│   ├── supabase.js         ← Supabase client
│   └── helius.js           ← Helius API helpers
├── schema.sql              ← Supabase database schema
├── vercel.json             ← Vercel config + cron schedules
├── package.json
├── .env.example
├── BACKEND.md              ← Full architecture brief
└── README.md
```

## Setup

### 1. Supabase
- Go to your Supabase project (mqboooukzqcdghbtpmsq)
- Open SQL Editor
- Paste and run `schema.sql`
- Copy your anon key from Settings > API

### 2. Environment Variables
Set in Vercel dashboard (Settings > Environment Variables):
- `HELIUS_API_KEY` — your Helius key
- `SUPABASE_URL` — https://mqboooukzqcdghbtpmsq.supabase.co
- `SUPABASE_ANON_KEY` — from step 1

### 3. Deploy
```bash
cd pulsenft
git init
git add -A
git commit -m "PulseNFT v1"
git remote add origin https://github.com/RUMBLR-GAME/pulsenft.git
git push -u origin main
```

Then connect the repo to Vercel. Cron jobs will auto-start.

## Data Flow

1. Cron jobs run every 1-5 minutes on Vercel
2. They fetch from Helius DAS API + Magic Eden REST API
3. Data is normalized and cached in Supabase
4. Frontend fetches from `/api/*` endpoints
5. Supabase serves cached data (no direct third-party API calls from browser)

## Cost

- Helius Developer: $49/mo
- Supabase: Free tier
- Vercel: Free tier (Hobby plan for cron)
- **Total: ~$49/mo**
