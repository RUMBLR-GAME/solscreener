const { supabase } = require('../lib/supabase');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=30');

  try {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .or('is_whale.eq.true,price.gt.10')
      .order('created_at', { ascending: false })
      .limit(20);

    if (error) throw error;
    res.status(200).json(data);
  } catch (err) {
    console.error('Smart Money API error:', err);
    res.status(500).json({ error: err.message });
  }
};
