'use strict';
// Faux Supabase pour les tests : API d'authentification minimale + /rest/v1/rpc/* exécuté sur le vrai PostgreSQL
// de test, avec les mêmes règles que Supabase (rôle « authenticated » + identifiant du joueur).
const http = require('http');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const SETOF = new Set(['my_friends', 'my_requests', 'my_reactions', 'my_conversation', 'my_unread', 'my_blocks', 'my_incoming_call', 'get_signals', 'my_resume_points', 'get_resume_point', 'my_wizz']);
const ARG_TYPES = { p_played_at: 'timestamptz', p_pseudo: 'text', p_playing: 'text', p_system: 'text', p_show: 'boolean', p_code: 'text', p_requester: 'uuid', p_accept: 'boolean', p_other: 'uuid', p_to: 'uuid', p_emoji: 'text', p_body: 'text', p_with: 'uuid', p_limit: 'int', p_name: 'text', p_message: 'bigint', p_reason: 'text', p_on: 'boolean', p_call: 'uuid', p_kind: 'text', p_payload: 'jsonb', p_after: 'bigint' };
const lit = v => v === null || v === undefined ? 'NULL' : `'${(typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''")}'`;

function startFakeSupabase({ pgArgs, db, anonKey = 'anon-test-key', confirmEmail = false, providers = { google: true, facebook: true } }) {
  const users = new Map(), tokens = new Map(), refresh = new Map();
  const psql = sql => execFileSync('psql', [...pgArgs, '-d', db, '-v', 'ON_ERROR_STOP=1', '-qAtX', '-c', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const session = u => {
    const t = 'tok-' + crypto.randomUUID(), r = 'ref-' + crypto.randomUUID();
    tokens.set(t, u.id); refresh.set(r, u);
    return { access_token: t, refresh_token: r, expires_in: 3600, token_type: 'bearer', user: { id: u.id, email: u.email, user_metadata: { pseudo: u.pseudo } } };
  };
  const server = http.createServer((req, res) => {
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }); res.end(obj === undefined ? '' : JSON.stringify(obj)); };
    if (req.method === 'OPTIONS') return send(204);
    let body = ''; req.on('data', c => body += c); req.on('end', () => {
      let b = {}; try { b = body ? JSON.parse(body) : {}; } catch (e) {}
      if (req.headers.apikey !== anonKey) return send(401, { message: 'Invalid API key' });
      const url = new URL(req.url, 'http://x');
      if (url.pathname === '/auth/v1/settings') return send(200, { external: { email: true, ...providers } });
      if (url.pathname === '/auth/v1/signup') {
        if ([...users.values()].some(u => u.email === b.email)) return send(400, { msg: 'User already registered' });
        if (String(b.password || '').length < 8) return send(422, { msg: 'Password should be at least 8 characters' });
        const id = psql(`insert into auth.users (email) values (${lit(b.email)}) returning id`);
        const u = { id, email: b.email, password: b.password, pseudo: b.data?.pseudo, confirmed: !confirmEmail };
        users.set(id, u);
        return send(200, confirmEmail ? { id, email: b.email } : session(u));
      }
      if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
        const u = [...users.values()].find(x => x.email === b.email && x.password === b.password);
        if (!u) return send(400, { error_description: 'Invalid login credentials' });
        if (!u.confirmed) return send(400, { error_description: 'Email not confirmed' });
        return send(200, session(u));
      }
      if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token') {
        const u = refresh.get(b.refresh_token); if (!u) return send(400, { error_description: 'Invalid Refresh Token' });
        return send(200, session(u));
      }
      if (url.pathname === '/auth/v1/logout') return send(204);
      const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname);
      if (m) {
        const uid = tokens.get(String(req.headers.authorization || '').replace(/^Bearer /, ''));
        const args = Object.entries(b).map(([k, v]) => `${k} => ${lit(v)}::${ARG_TYPES[k] || 'text'}`).join(', ');
        const call = `public.${m[1]}(${args})`;
        const sql = (uid ? `set role authenticated; set request.jwt.claim.sub = '${uid}'; ` : 'set role anon; ')
          + (SETOF.has(m[1]) ? `select coalesce(json_agg(t), '[]'::json) from ${call} t` : `select to_json(${call})`);
        try { const out = psql(sql); return send(200, out ? JSON.parse(out) : null); }
        catch (e) { const msg = String(e.stderr || e.message).replace(/^.*ERROR:\s*/s, '').split('\n')[0]; return send(uid ? 400 : 401, { message: msg }); }
      }
      send(404, { message: 'not found' });
    });
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}`, anonKey, users, close: () => server.close(), confirm: email => { for (const u of users.values()) if (u.email === email) u.confirmed = true; } })));
}
module.exports = { startFakeSupabase };
