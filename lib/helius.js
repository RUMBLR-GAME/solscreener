const HELIUS_KEY = process.env.HELIUS_API_KEY;
const HELIUS_RPC = `https://mainnet.helius-rpc.com/?api-key=${HELIUS_KEY}`;
const HELIUS_API = `https://api.helius.xyz/v0`;

async function dasCall(method, params) {
  const res = await fetch(HELIUS_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: '1', method, params })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.result;
}

async function getCollectionAssets(collectionAddress, page = 1) {
  return dasCall('searchAssets', {
    grouping: ['collection', collectionAddress],
    page,
    limit: 1000,
    sortBy: { sortBy: 'recent_action', sortDirection: 'desc' }
  });
}

async function getAssetsByOwner(ownerAddress, page = 1) {
  return dasCall('getAssetsByOwner', {
    ownerAddress,
    page,
    limit: 100
  });
}

async function getEnhancedTransactions(address) {
  const res = await fetch(`${HELIUS_API}/addresses/${address}/transactions?api-key=${HELIUS_KEY}&type=NFT_SALE`);
  return res.json();
}

module.exports = { dasCall, getCollectionAssets, getAssetsByOwner, getEnhancedTransactions, HELIUS_KEY, HELIUS_RPC };
