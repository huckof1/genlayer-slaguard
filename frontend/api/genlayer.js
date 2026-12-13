export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
    const upstream = await fetch('https://studio.genlayer.com/api', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'SLAGuard-Vercel-Proxy/1.0',
      },
      body,
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('content-type', upstream.headers.get('content-type') || 'application/json');
    res.setHeader('cache-control', 'no-store');
    return res.send(text);
  } catch (err) {
    return res.status(502).json({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32603, message: `GenLayer Studio proxy error: ${err instanceof Error ? err.message : String(err)}` },
    });
  }
}
