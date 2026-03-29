const { supabase } = require('../lib/supabase');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');

  try {
    const { status } = req.query;

    let query = supabase
      .from('mints')
      .select('*')
      .order('discovered_at', { ascending: false });

    if (status && status !== 'all') {
      query = query.eq('status', status);
    }

    const { data, error } = await query.limit(30);
    if (error) throw error;

    res.status(200).json(data);
  } catch (err) {
    console.error('Mints API error:', err);
    res.status(500).json({ error: err.message });
  }
};
