-- PulseNFT Database Schema
-- Run this in your Supabase SQL Editor (mqboooukzqcdghbtpmsq)

-- Collections table
CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  image_url TEXT,
  floor_price DECIMAL DEFAULT 0,
  floor_change_1h DECIMAL DEFAULT 0,
  floor_change_24h DECIMAL DEFAULT 0,
  floor_change_7d DECIMAL DEFAULT 0,
  volume_1h DECIMAL DEFAULT 0,
  volume_24h DECIMAL DEFAULT 0,
  volume_7d DECIMAL DEFAULT 0,
  sales_1h INTEGER DEFAULT 0,
  sales_24h INTEGER DEFAULT 0,
  listed_count INTEGER DEFAULT 0,
  listed_pct DECIMAL DEFAULT 0,
  holder_count INTEGER DEFAULT 0,
  total_supply INTEGER DEFAULT 0,
  marketplaces TEXT[] DEFAULT '{}',
  collection_address TEXT,
  verified BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Transactions table (for whale tracking)
CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  collection_id TEXT REFERENCES collections(id),
  type TEXT NOT NULL,
  price DECIMAL,
  buyer TEXT,
  seller TEXT,
  token_mint TEXT,
  token_name TEXT,
  is_whale BOOLEAN DEFAULT FALSE,
  floor_multiple DECIMAL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Mints table
CREATE TABLE IF NOT EXISTS mints (
  id TEXT PRIMARY KEY,
  name TEXT,
  image_url TEXT,
  supply INTEGER DEFAULT 0,
  minted INTEGER DEFAULT 0,
  mint_price DECIMAL,
  status TEXT DEFAULT 'upcoming',
  platform TEXT,
  verified BOOLEAN DEFAULT FALSE,
  mint_authority TEXT,
  candy_machine_address TEXT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  discovered_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Alerts table
CREATE TABLE IF NOT EXISTS alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  severity TEXT DEFAULT 'info',
  collection_id TEXT REFERENCES collections(id),
  collection_name TEXT,
  description TEXT,
  metric TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Whale wallets table
CREATE TABLE IF NOT EXISTS whale_wallets (
  address TEXT PRIMARY KEY,
  label TEXT,
  total_value_sol DECIMAL,
  collections_held TEXT[],
  win_rate DECIMAL,
  last_active TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_collections_volume ON collections(volume_1h DESC);
CREATE INDEX IF NOT EXISTS idx_collections_floor ON collections(floor_price DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_created ON transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_whale ON transactions(is_whale) WHERE is_whale = TRUE;
CREATE INDEX IF NOT EXISTS idx_mints_status ON mints(status);
CREATE INDEX IF NOT EXISTS idx_mints_discovered ON mints(discovered_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_created ON alerts(created_at DESC);

-- Enable Row Level Security (public read, no write from client)
ALTER TABLE collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE mints ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE whale_wallets ENABLE ROW LEVEL SECURITY;

-- Read-only policies for anon key
CREATE POLICY "Public read collections" ON collections FOR SELECT USING (true);
CREATE POLICY "Public read transactions" ON transactions FOR SELECT USING (true);
CREATE POLICY "Public read mints" ON mints FOR SELECT USING (true);
CREATE POLICY "Public read alerts" ON alerts FOR SELECT USING (true);
CREATE POLICY "Public read whale_wallets" ON whale_wallets FOR SELECT USING (true);

-- Service role can write (used by cron jobs via SUPABASE_SERVICE_KEY)
-- Note: Cron jobs should use the service_role key, not anon key
