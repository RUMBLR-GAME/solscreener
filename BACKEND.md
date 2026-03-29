# SolScreener — Backend Architecture Brief

## For: Gray Sunderland / Claude Code Implementation
## Date: March 2026

---

## Overview

SolScreener needs a lightweight backend that does 3 things:

1. **Aggregates** NFT collection data from Helius DAS API + Magic Eden + Tensor
2. **Caches** normalized data in Supabase so the frontend never hits third-party APIs directly
3. **Discovers** new mints by monitoring on-chain Candy Machine / Metaplex program deployments

The frontend (solscreenernft.html) is structured to consume a simple JSON API. Swapping mock data for live data is a find-and-replace on the data array.

---

## Stack

- **Runtime:** Node.js on Vercel Serverless Functions
- **Database:** Supabase (existing project: `mqboooukzqcdghbtpmsq`)
- **Primary Data:** Helius API (key: `8079ba4f-7269-4660-a8d4-cd25c756fb6d`)
- **Secondary Data:** Magic Eden REST API (no key needed), Tensor GraphQL API
- **Hosting:** Vercel (same as graysunderland.com)
- **Repo:** New repo `solscreener` under your GitHub

---

## Supabase Schema

### Table: `collections`
```sql
create table collections (
  id text primary key,              -- collection symbol/slug e.g. 'mad_lads'
  name text not null,
  image_url text,
  floor_price decimal,
  floor_change_1h decimal,
  floor_change_24h decimal,
  floor_change_7d decimal,
  volume_1h decimal,
  volume_24h decimal,
  volume_7d decimal,
  sales_1h integer,
  sales_24h integer,
  listed_count integer,
  listed_pct decimal,
  holder_count integer,
  total_supply integer,
  marketplaces text[],              -- ['ME', 'Tensor']
  collection_address text,          -- on-chain collection ID
  verified boolean default false,
  updated_at timestamptz default now()
);
```

### Table: `transactions`
```sql
create table transactions (
  id text primary key,              -- transaction signature
  collection_id text references collections(id),
  type text not null,                -- 'sale', 'listing', 'delisting', 'bid'
  price decimal,
  buyer text,                       -- wallet address
  seller text,
  token_mint text,
  token_name text,
  is_whale boolean default false,   -- true if price > 10 SOL or known whale wallet
  floor_multiple decimal,           -- price / floor at time of tx
  created_at timestamptz default now()
);
```

### Table: `mints`
```sql
create table mints (
  id text primary key,              -- candy machine address
  name text,
  image_url text,
  supply integer,
  minted integer default 0,
  mint_price decimal,
  status text default 'upcoming',   -- 'upcoming', 'live', 'ended'
  platform text,                    -- 'ME Launchpad', 'Tensor', 'Custom'
  verified boolean default false,
  mint_authority text,              -- creator wallet
  candy_machine_address text,
  start_time timestamptz,
  end_time timestamptz,
  discovered_at timestamptz default now(),
  updated_at timestamptz default now()
);
```

### Table: `alerts`
```sql
create table alerts (
  id uuid primary key default gen_random_uuid(),
  type text not null,               -- 'volume_spike', 'floor_drop', 'whale_buy', 'whale_sell', 'sweep', 'big_sale', 'below_floor', 'new_activity'
  severity text default 'info',     -- 'positive', 'negative', 'info'
  collection_id text references collections(id),
  collection_name text,
  description text,
  metric text,
  created_at timestamptz default now()
);
```

### Table: `whale_wallets`
```sql
create table whale_wallets (
  address text primary key,
  label text,                       -- 'Mad Lads collector', 'Tensor Power Trader'
  total_value_sol decimal,
  collections_held text[],
  win_rate decimal,                 -- % of profitable trades
  last_active timestamptz,
  created_at timestamptz default now()
);
```

---

## API Routes (Vercel Serverless Functions)

### `GET /api/collections`
Returns all collections sorted by volume. Accepts query params:
- `timeframe` — '1h', '6h', '24h', '7d'
- `market` — 'all', 'me', 'tensor'
- `search` — text search on name

Response matches frontend data structure:
```json
[
  {
    "n": "Mad Lads",
    "f": 128.5,
    "c": 12.4,
    "v": 1847,
    "s": 42,
    "img": "https://...",
    "m": ["ME", "Tensor"]
  }
]
```

### `GET /api/collection/:id`
Detailed stats for a single collection including recent transactions.

### `GET /api/mints`
Returns upcoming, live, and recent mints. Accepts `status` param.

### `GET /api/alerts`
Returns latest 20 alerts, newest first.

### `GET /api/smart-money`
Returns recent whale/smart money transactions with context.

### `GET /api/sol-price`
Returns current SOL/USD price (cached, refreshed every 30s).

---

## Data Pipeline

### Cron: Collection Stats (every 60 seconds)

```
1. For each collection in `collections` table:
   a. Call Helius DAS API `searchAssets` with collection group key
   b. Call Magic Eden GET /v2/collections/{symbol}/stats
   c. Compute floor price, volume, sales count, listed %, holders
   d. Calculate change % vs stored historical values
   e. Upsert into `collections` table
   f. Check for alert conditions (see Alert Engine below)
```

### Cron: Transaction Monitor (every 30 seconds)

```
1. Use Helius Enhanced WebSocket or poll Enhanced Transactions API
2. Filter for NFT_SALE, NFT_LISTING, NFT_BID transaction types
3. For each transaction:
   a. Match to a collection via collection address
   b. Check if buyer/seller is in whale_wallets table
   c. Calculate floor_multiple
   d. Insert into `transactions` table
   e. If whale or large amount, generate alert
```

### Cron: Mint Discovery (every 5 minutes) ← THE ALPHA

This is how SolScreener finds mints before everyone else:

```
1. Use Helius Enhanced Transactions API filtered for:
   - Metaplex Candy Machine v3 program: `Guard1JwRhJkVH6XZhzoYxeBVQe872VH6QggF4BWmS9g`
   - Metaplex Core program: `CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d`
   
2. When a new Candy Machine is deployed:
   a. Extract: authority, supply, price, start time
   b. Fetch metadata URI from the collection
   c. Insert into `mints` table with status 'upcoming'
   d. Generate 'new_mint' alert
   
3. Monitor active Candy Machines for mint progress:
   a. Track minted count vs supply
   b. Update status: 'upcoming' → 'live' → 'ended'
   c. Alert when mint goes live
```

This approach detects mints at the on-chain program level — before they appear on any marketplace. A Candy Machine deployment happens hours or days before the actual mint. SolScreener users see it first.

### Alert Engine

Checks run after every collection stats update:

| Condition | Alert Type | Severity |
|-----------|-----------|----------|
| Volume > 3× rolling 24h average | `volume_spike` | positive |
| Floor drops > 5% in 1h | `floor_drop` | negative |
| Known whale buys > 5 SOL | `whale_buy` | positive |
| Known whale sells at bid | `whale_sell` | negative |
| 3+ floor listings bought in < 2 min | `sweep` | positive |
| Single sale > 3× floor | `big_sale` | positive |
| New listing > 10% below floor | `below_floor` | negative |
| Collection goes from < 5 sales/day to > 30 | `new_activity` | info |

---

## Helius API Usage

### DAS API — Collection Stats
```javascript
const response = await fetch('https://mainnet.helius-rpc.com/?api-key=YOUR_KEY', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    jsonrpc: '2.0',
    id: '1',
    method: 'searchAssets',
    params: {
      grouping: ['collection', COLLECTION_ADDRESS],
      page: 1,
      limit: 1
    }
  })
});
```

### DAS API — Wallet Holdings (for whale tracking)
```javascript
const response = await fetch('https://mainnet.helius-rpc.com/?api-key=YOUR_KEY', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    jsonrpc: '2.0',
    id: '1',
    method: 'getAssetsByOwner',
    params: {
      ownerAddress: WHALE_WALLET,
      page: 1,
      limit: 100
    }
  })
});
```

### Enhanced Transactions — Mint Detection
```javascript
// Poll for recent Metaplex transactions
const response = await fetch(
  'https://api.helius.xyz/v0/transactions/?api-key=YOUR_KEY&type=NFT_MINT',
  { method: 'GET' }
);
```

### Webhooks — Real-time Alerts
Set up a Helius webhook for NFT_SALE events above threshold:
```javascript
const webhook = await fetch('https://api.helius.xyz/v0/webhooks?api-key=YOUR_KEY', {
  method: 'POST',
  body: JSON.stringify({
    webhookURL: 'https://solscreener.vercel.app/api/webhook/helius',
    transactionTypes: ['NFT_SALE', 'NFT_LISTING'],
    accountAddresses: [/* collection addresses */],
    webhookType: 'enhanced'
  })
});
```

---

## Magic Eden API Endpoints (No Key Required)

```
GET https://api-mainnet.magiceden.dev/v2/collections/{symbol}/stats
→ Returns: floorPrice, listedCount, volumeAll, avgPrice24hr

GET https://api-mainnet.magiceden.dev/v2/collections/{symbol}/listings?offset=0&limit=20
→ Returns current listings

GET https://api-mainnet.magiceden.dev/v2/collections/{symbol}/activities?offset=0&limit=20
→ Returns sales, listings, delistings

GET https://api-mainnet.magiceden.dev/v2/launchpad/collections
→ Returns upcoming and active launchpad mints
```

---

## Frontend Integration

When the backend is live, update the frontend:

1. Replace the `D` array with a fetch:
```javascript
async function loadCollections() {
  const res = await fetch('/api/collections?timeframe=1h');
  const data = await res.json();
  D.length = 0;
  D.push(...data);
  render();
}
```

2. Replace `setInterval` SOL price update with:
```javascript
async function updateSolPrice() {
  const res = await fetch('/api/sol-price');
  const { price } = await res.json();
  document.getElementById('sp').textContent = '$' + price.toFixed(2);
}
```

3. Load alerts from API for popup:
```javascript
async function loadAlerts() {
  const res = await fetch('/api/alerts?limit=3');
  const alerts = await res.json();
  // Render popup cards
}
```

---

## Deployment Steps

1. Create repo: `github.com/RUMBLR-GAME/solscreener`
2. Initialize Vercel project linked to repo
3. Set environment variables in Vercel:
   - `HELIUS_API_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
4. Create Supabase tables using schema above
5. Deploy serverless functions
6. Set up Vercel Cron Jobs for data pipeline
7. Configure Helius webhooks pointing to your API
8. Update frontend to fetch from `/api/*` endpoints

---

## Cost Estimate

- **Helius Developer plan:** $49/mo (10M credits, enough for ~100 collections polled every 60s)
- **Supabase:** Free tier sufficient for MVP (500MB database, 2GB bandwidth)
- **Vercel:** Free tier for serverless functions + hosting
- **Total MVP cost:** ~$49/mo

Scale to Helius Business ($499/mo) when you need webhooks at scale and more than 100 collections.

---

## Collection Addresses (Seed Data)

| Collection | ME Symbol | On-chain Collection ID |
|-----------|-----------|----------------------|
| Mad Lads | `mad_lads` | `J1S9H3QjnRtBbbuD4HjPV6RpRhwuk4zKbxsnCHuTgh9w` |
| Claynosaurz | `claynosaurz` | `BV1VNVsMj3Xc3kb7pEMwRfQ4wdFqKnGwKj6UiyzJc26L` |
| Tensorians | `tensorians` | `9VPCi1bQjsbKvhmjTvdeY4FSaQZ3ESChfv7bGhLiJFRd` |
| Famous Fox | `famous_fox_federation` | `BnJRgqaaEaL4k1aSjdBknHfrhs5GmPZ2w2LRo4n2E6VX` |
| Okay Bears | `okay_bears` | `3saAedkM9o5g1u5DCqsuMZuC4GRqPB4TuMkvSsSVvGQ3` |
| SMB Gen2 | `solana_monkey_business` | `SMBtHCCC6RYRutFEPb4gZqeBLUZbMNhRKaMKZZoPQWy` |
| DeGods | `degods` | `6XxjKYFbcndh2gDcsUrmZgVEsoDxXMnfsaGY6fpTJzNr` |

---

## What This Gives You

When wired up, SolScreener will:

1. Auto-discover every new Solana NFT collection that deploys a Candy Machine — before it's listed anywhere
2. Track floor prices, volume, and sales across all major collections in real-time
3. Identify whale wallets and surface their buying/selling activity with context
4. Generate intelligent alerts that explain *why* something matters, not just *what* happened
5. Show live and upcoming mints with progress tracking

The competitive moat is the mint discovery + whale context layer. No other free Solana NFT tool does both.
