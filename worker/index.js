// Read-only proxy for the RSL Fantasy API so the live page (on GitHub Pages) can read official points.
// Only a few public GET endpoints are allowed, and answers are cached briefly to keep load low.
const UP = 'https://fantasy.spl.com.sa/api/';
const ALLOW = [
  [/^event\/\d{1,2}\/live\/$/, 30],   // live points for a round: 30s cache
  [/^fixtures\/$/, 60],               // fixtures (optionally ?event=N): 60s
  [/^bootstrap-static\/$/, 300],      // players, teams, rounds: 5 min
];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };

export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (req.method !== 'GET') return new Response('GET only', { status: 405, headers: CORS });
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/(api\/)?/, '');
    const rule = ALLOW.find(([re]) => re.test(path));
    if (!rule) return new Response('not allowed', { status: 404, headers: CORS });
    const ev = url.searchParams.get('event');
    const qs = path === 'fixtures/' && ev && /^\d{1,2}$/.test(ev) ? `?event=${ev}` : '';
    // lite=1 on live: only players with any stat, as {id: explain}, about a tenth of the size
    const lite = path.startsWith('event/') && url.searchParams.get('lite') === '1';
    const key = new Request(UP + path + qs + (lite ? '?lite=1' : ''));
    const cache = caches.default;
    let res = await cache.match(key);
    if (!res) {
      const up = await fetch(UP + path + qs, { headers: { 'User-Agent': 'Mozilla/5.0 (yelo-fantasy-live)', 'Accept': 'application/json' } });
      if (!up.ok) return new Response(`upstream ${up.status}`, { status: 502, headers: CORS });
      let body = up.body;
      if (lite) {
        const j = await up.json(), o = {};
        for (const e of j.elements || []) {
          const ex = (e.explain || []).map(x => ({ fixture: x.fixture, stats: (x.stats || []).filter(st => st.value || st.points) })).filter(x => x.stats.length);
          if (ex.length) o[e.id] = ex;
        }
        body = JSON.stringify(o);
      }
      res = new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${rule[1]}` } });
      ctx.waitUntil(cache.put(key, res.clone()));
    }
    const out = new Response(res.body, res);
    Object.entries(CORS).forEach(([k, v]) => out.headers.set(k, v));
    out.headers.set('Cache-Control', 'no-store');
    return out;
  },
};
