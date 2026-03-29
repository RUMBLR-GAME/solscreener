const { supabase } = require('../lib/supabase');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  try {
    const { timeframe = '1h', sort = 'volume', dir = 'desc', search } = req.query;

    const volumeCol = `volume_${timeframe}`;
    const changeCol = `floor_change_${timeframe}`;
    const salesCol = `sales_${timeframe}`;

    let query = supabase
      .from('collections')
      .select('*')
      .order(sort === 'floor' ? 'floor_price' : sort === 'change' ? changeCol : sort === 'sales' ? salesCol : volumeCol, { ascending: dir === 'asc' });

    if (search) {
      query = query.ilike('name', `%${search}%`);
    }

    const { data, error } = await query.limit(50);

    if (error) throw error;

    // Transform to frontend format
    const collections = data.map(d => ({
      n: d.name,
      f: d.floor_price || 0,
      c: d[changeCol] || d.floor_change_1h || 0,
      v: d[volumeCol] || d.volume_1h || 0,
      s: d[salesCol] || d.sales_1h || 0,
      img: d.image_url || '',
      m: d.marketplaces || [],
      id: d.id,
      holders: d.holder_count,
      listed: d.listed_pct,
      supply: d.total_supply
    }));

    res.status(200).json(collections);
  } catch (err) {
    console.error('Collections API error:', err);
    res.status(500).json({ error: err.message });
  }
};
