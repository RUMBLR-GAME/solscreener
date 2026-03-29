const { supabase } = require('../../lib/supabase');

const HELIUS_KEY = process.env.HELIUS_API_KEY;

// Metaplex Candy Machine v3 and Core program addresses
const CANDY_MACHINE_V3 = 'Guard1JwRhJkVH6XZhzoYxeBVQe872VH6QggF4BWmS9g';
const METAPLEX_CORE = 'CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d';

async function fetchRecentMints() {
  try {
    const res = await fetch(
      `https://api.helius.xyz/v0/transactions/?api-key=${HELIUS_KEY}&type=NFT_MINT&source=CANDY_MACHINE_V3`,
      { method: 'GET' }
    );
    if (!res.ok) return [];
    return res.json();
  } catch { return []; }
}

async function fetchMagicEdenLaunchpad() {
  try {
    const res = await fetch('https://api-mainnet.magiceden.dev/v2/launchpad/collections');
    if (!res.ok) return [];
    return res.json();
  } catch { return []; }
}

module.exports = async function handler(req, res) {
  let discovered = 0;

  try {
    // 1. Check Magic Eden Launchpad for upcoming/live mints
    const launchpad = await fetchMagicEdenLaunchpad();

    for (const mint of launchpad) {
      const existing = await supabase
        .from('mints')
        .select('id')
        .eq('name', mint.name)
        .single();

      if (!existing.data) {
        await supabase.from('mints').insert({
          id: mint.symbol || `me_${Date.now()}_${discovered}`,
          name: mint.name || 'Unknown',
          image_url: mint.image || '',
          supply: mint.size || 0,
          minted: 0,
          mint_price: (mint.price || 0) / 1e9,
          status: mint.launchDatetime && new Date(mint.launchDatetime) > new Date() ? 'upcoming' : 'live',
          platform: 'ME Launchpad',
          verified: true,
          start_time: mint.launchDatetime || null
        });
        discovered++;
      }
    }

    // 2. Check Helius for recent on-chain mints (Candy Machine activity)
    const recentMints = await fetchRecentMints();

    for (const tx of recentMints.slice(0, 20)) {
      if (!tx.description) continue;

      // Extract collection info from the transaction
      const nftMint = tx.events?.nft?.mint;
      if (!nftMint) continue;

      const existing = await supabase
        .from('mints')
        .select('id')
        .eq('id', nftMint)
        .single();

      if (!existing.data) {
        await supabase.from('mints').insert({
          id: nftMint,
          name: tx.events?.nft?.description || 'New Mint Detected',
          image_url: '',
          supply: 0,
          minted: 1,
          mint_price: (tx.nativeTransfers?.[0]?.amount || 0) / 1e9,
          status: 'live',
          platform: 'On-chain',
          verified: false,
          candy_machine_address: tx.accountData?.[0]?.account || '',
          mint_authority: tx.feePayer || ''
        });
        discovered++;
      }
    }

    // 3. Update status of existing mints
    // Check if upcoming mints have started
    await supabase
      .from('mints')
      .update({ status: 'live', updated_at: new Date().toISOString() })
      .eq('status', 'upcoming')
      .lt('start_time', new Date().toISOString());

  } catch (err) {
    console.error('Mint discovery error:', err.message);
  }

  res.status(200).json({ discovered, timestamp: new Date().toISOString() });
};
