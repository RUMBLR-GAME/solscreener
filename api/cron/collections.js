const { supabase } = require('../../lib/supabase');

// Seed collections — expand this list as you discover more
const COLLECTIONS = [
  { id: 'mad_lads', name: 'Mad Lads', address: 'J1S9H3QjnRtBbbuD4HjPV6RpRhwuk4zKbxsnCHuTgh9w', me: 'mad_lads' },
  { id: 'claynosaurz', name: 'Claynosaurz', address: 'BV1VNVsMj3Xc3kb7pEMwRfQ4wdFqKnGwKj6UiyzJc26L', me: 'claynosaurz' },
  { id: 'tensorians', name: 'Tensorians', address: '9VPCi1bQjsbKvhmjTvdeY4FSaQZ3ESChfv7bGhLiJFRd', me: 'tensorians' },
  { id: 'famous_fox', name: 'Famous Fox', address: 'BnJRgqaaEaL4k1aSjdBknHfrhs5GmPZ2w2LRo4n2E6VX', me: 'famous_fox_federation' },
  { id: 'okay_bears', name: 'Okay Bears', address: '3saAedkM9o5g1u5DCqsuMZuC4GRqPB4TuMkvSsSVvGQ3', me: 'okay_bears' },
  { id: 'smb_gen2', name: 'SMB Gen2', address: 'SMBtHCCC6RYRutFEPb4gZqeBLUZbMNhRKaMKZZoPQWy', me: 'solana_monkey_business' },
  { id: 'degods', name: 'DeGods', address: '6XxjKYFbcndh2gDcsUrmZgVEsoDxXMnfsaGY6fpTJzNr', me: 'degods' },
  { id: 'fock_it', name: 'Fock It', address: '', me: 'fock_it' },
  { id: 'lifinity_flares', name: 'Lifinity Flares', address: '', me: 'lifinity_flares' },
  { id: 'aurory', name: 'Aurory', address: '', me: 'aurory' },
  { id: 'portals', name: 'Portals', address: '', me: 'portals' },
  { id: 'galactic_geckos', name: 'Galactic Geckos', address: '', me: 'galactic_geckos' },
];

async function fetchMagicEdenStats(symbol) {
  try {
    const res = await fetch(`https://api-mainnet.magiceden.dev/v2/collections/${symbol}/stats`);
    if (!res.ok) return null;
    return res.json();
  } catch { return null; }
}

async function checkAlerts(collection, prevData, newData) {
  const alerts = [];

  // Volume spike: >3x previous
  if (prevData && newData.volume_1h > (prevData.volume_1h || 0) * 3 && newData.volume_1h > 50) {
    alerts.push({
      type: 'volume_spike',
      severity: 'positive',
      collection_id: collection.id,
      collection_name: collection.name,
      description: `Volume surged ${(newData.volume_1h / (prevData.volume_1h || 1)).toFixed(1)}× above previous hour.`,
      metric: `${newData.volume_1h.toFixed(0)} SOL / 1h`
    });
  }

  // Floor drop: >5%
  if (prevData && prevData.floor_price > 0) {
    const change = ((newData.floor_price - prevData.floor_price) / prevData.floor_price) * 100;
    if (change < -5) {
      alerts.push({
        type: 'floor_drop',
        severity: 'negative',
        collection_id: collection.id,
        collection_name: collection.name,
        description: `Floor dropped ${Math.abs(change).toFixed(1)}% in the last update cycle.`,
        metric: `${newData.floor_price.toFixed(1)} SOL (${change.toFixed(1)}%)`
      });
    }
  }

  // Insert alerts
  if (alerts.length > 0) {
    await supabase.from('alerts').insert(alerts);
  }
}

module.exports = async function handler(req, res) {
  // Verify cron secret in production
  // if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
  //   return res.status(401).json({ error: 'Unauthorized' });
  // }

  let updated = 0;

  for (const col of COLLECTIONS) {
    try {
      // Get previous data for alert comparison
      const { data: prevData } = await supabase
        .from('collections')
        .select('floor_price, volume_1h, sales_1h')
        .eq('id', col.id)
        .single();

      // Fetch from Magic Eden
      const meStats = await fetchMagicEdenStats(col.me);
      if (!meStats) continue;

      const newData = {
        id: col.id,
        name: col.name,
        image_url: meStats.image || '',
        floor_price: (meStats.floorPrice || 0) / 1e9, // lamports to SOL
        volume_1h: (meStats.volumeAll || 0) / 1e9,
        volume_24h: (meStats.volumeAll || 0) / 1e9,
        sales_1h: meStats.avgPrice24hr ? Math.round(meStats.volumeAll / meStats.avgPrice24hr) : 0,
        sales_24h: meStats.avgPrice24hr ? Math.round(meStats.volumeAll / meStats.avgPrice24hr) : 0,
        listed_count: meStats.listedCount || 0,
        listed_pct: meStats.listedCount && meStats.totalSupply ? ((meStats.listedCount / meStats.totalSupply) * 100) : 0,
        holder_count: meStats.uniqueHolders || 0,
        total_supply: meStats.totalSupply || 0,
        collection_address: col.address,
        marketplaces: ['ME'],
        verified: true,
        updated_at: new Date().toISOString()
      };

      // Calculate floor change
      if (prevData && prevData.floor_price > 0) {
        newData.floor_change_1h = ((newData.floor_price - prevData.floor_price) / prevData.floor_price) * 100;
      }

      // Upsert
      await supabase.from('collections').upsert(newData, { onConflict: 'id' });

      // Check alert conditions
      await checkAlerts(col, prevData, newData);

      updated++;
    } catch (err) {
      console.error(`Error updating ${col.name}:`, err.message);
    }
  }

  res.status(200).json({ updated, total: COLLECTIONS.length, timestamp: new Date().toISOString() });
};
