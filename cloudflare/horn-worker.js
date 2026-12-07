// mabi-horn (D1 버전, 1분 cron): 거뿔 내역을 KV 대신 D1(mabi-data-json)에 서버별 1행으로 저장, 1분 cron.
// 틱마다: 4서버 API 호출 -> 서버별 '최근 키 목록'으로 새 글만 골라냄 -> 새 글 있는 서버 행만 갱신 + 상태 1행.
// 본문(서버별 JSON 배열 텍스트)은 앞에 새 글을 문자열로 붙이고, 48시간·3000건 정리는 여유분이 찼을 때만 파싱해서 함.
const SERVERS = ['류트', '만돌린', '하프', '울프'];
const KEEP_MS = 48 * 3600 * 1000;
const CAP = 3000;
const CAP_SLACK = 100;          // 3100건 넘으면 3000으로 정리
const TRIM_SLACK_MS = 5 * 60e3; // 48시간+5분 넘은 글이 생기면 정리
const RECENT_MS = 70 * 60e3;    // API는 최근 1시간만 줌 -> 70분치 키만 기억
const T_SRV = 'horn_v2_srv', T_ST = 'horn_v2_status';
const SOURCE = 'Cloudflare Worker + NEXON Open API horn-bugle-world/history (1분 cron, 48시간)';
const ALLOW = new Set(['https://mabi-life.com', 'https://www.mabi-life.com']);

function originOf(req) {
  const o = req.headers.get('Origin');
  if (o) return ALLOW.has(o) ? o : null;
  const r = req.headers.get('Referer');
  if (!r) return null;
  try { const u = new URL(r).origin; return ALLOW.has(u) ? u : null; } catch (_) { return null; }
}
function hdr(origin, extra = {}) {
  const h = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', Vary: 'Origin', ...extra };
  if (origin) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type, If-None-Match';
    h['Access-Control-Expose-Headers'] = 'ETag, X-Checked-At, X-Data-Source';
  }
  return h;
}
const kstIso = (ms) => new Date(ms + 9 * 36e5).toISOString().slice(0, 19) + '+09:00';

// 32비트 FNV-1a (중복 판정용 짧은 키, 암호화 해시 불필요)
function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
const keyOf = (t, n, m) => t.slice(11, 19) + fnv(t + '|' + n + '|' + m);
async function sha12(s) {
  const h = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 12);
}

const T_CK = 'horn_v2_ck';
const HEAD_MAX = 250, CHUNK = 150;   // head(최신 글 본문)가 250건 넘으면 오래된 150건을 봉인 chunk로 분리
const LATE_MS = 10 * 60e3;           // 서버별 최신 글보다 10분 넘게 오래된 API 행은 이미 본 것으로 간주(해시 생략)
const FETCH_TIMEOUT_MS = 8000;       // 넥슨 호출 1건당 제한 (느린 서버가 다른 서버·다음 틱을 막지 않게)
const LOCK_MS = 55e3;                // 이 시간 안에 시작한 실행이 있으면 이번 틱은 건너뜀
let schemaOk = false;
async function ensureSchema(env) {
  if (schemaOk) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ${T_SRV} (s TEXT PRIMARY KEY, body TEXT NOT NULL, n INTEGER NOT NULL, oldest TEXT, recent TEXT, updated INTEGER NOT NULL)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ${T_ST} (k TEXT PRIMARY KEY, v TEXT NOT NULL)`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ${T_CK} (s TEXT NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL, n INTEGER NOT NULL, oldest TEXT, newest TEXT, PRIMARY KEY (s, seq))`),
  ]);
  schemaOk = true;
}

async function fetchServer(env, s) {
  const u = 'https://open.api.nexon.com/mabinogi/v1/horn-bugle-world/history?server_name=' + encodeURIComponent(s);
  const t0 = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(u, { headers: { 'x-nxopen-api-key': env.NEXON_API_KEY }, signal: ac.signal });
    if (!res.ok) { try { await res.body && res.body.cancel(); } catch (_) {} return { s, st: res.status, ms: Date.now() - t0, list: null }; }
    const d = await res.json(); // 본문 읽기도 같은 타임아웃 안
    return { s, st: 200, ms: Date.now() - t0, list: d.horn_bugle_world_history || [] };
  } catch (e) {
    return { s, st: ac.signal.aborted ? 'timeout' : 'exc', ms: Date.now() - t0, list: null };
  } finally { clearTimeout(timer); }
}

// 겹침 방지: status 표의 'lock' 행을 조건부로 갱신 (55초 안에 시작된 실행이 있으면 0행 변경 -> 건너뜀)
async function claim(env, now) {
  const r = await env.DB.prepare(
    `INSERT INTO ${T_ST} (k, v) VALUES ('lock', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v WHERE CAST(${T_ST}.v AS INTEGER) < ?2`
  ).bind(String(now), now - LOCK_MS).run();
  return !!(r && r.meta && r.meta.changes > 0);
}

// 서버별 3000건·48시간 정확히 맞추기: 가장 오래된 chunk부터 통째로 지우거나 일부만 잘라 다시 씀 (많아야 chunk 1개 읽고 1개 씀)
async function trimServer(env, s, st, cutIso, writes) {
  let lastSeq = -1;
  for (;;) {
    const needCap = st.n > CAP;
    const needAge = st.oldest && st.oldest < cutIso;
    if (!needCap && !needAge) break;
    const c = await env.DB.prepare(`SELECT seq, n, body, oldest, newest FROM ${T_CK} WHERE s = ?1 AND seq > ?2 ORDER BY seq ASC LIMIT 1`).bind(s, lastSeq).first();
    if (!c) { // chunk가 없으면 head에서 정리
      let arr = JSON.parse(st.head).filter((r) => r.t >= cutIso);
      arr.sort((p, q) => (p.t < q.t ? 1 : -1));
      if (arr.length > CAP) arr = arr.slice(0, CAP);
      st.n = arr.length; st.head = JSON.stringify(arr); st.oldest = arr.length ? arr[arr.length - 1].t : null;
      break;
    }
    lastSeq = c.seq;
    if (c.newest < cutIso || st.n - c.n >= CAP) { // chunk 통째로 제거
      writes.push(env.DB.prepare(`DELETE FROM ${T_CK} WHERE s = ?1 AND seq = ?2`).bind(s, c.seq));
      st.n -= c.n; st.oldest = c.newest;
      continue;
    }
    let arr = JSON.parse(c.body).filter((r) => r.t >= cutIso);
    let n2 = st.n - c.n + arr.length;
    if (n2 > CAP) arr = arr.slice(0, arr.length - (n2 - CAP)), n2 = CAP;
    if (arr.length) {
      writes.push(env.DB.prepare(`UPDATE ${T_CK} SET body = ?3, n = ?4, oldest = ?5 WHERE s = ?1 AND seq = ?2`)
        .bind(s, c.seq, JSON.stringify(arr), arr.length, arr[arr.length - 1].t));
      st.oldest = arr[arr.length - 1].t;
    } else {
      writes.push(env.DB.prepare(`DELETE FROM ${T_CK} WHERE s = ?1 AND seq = ?2`).bind(s, c.seq));
      st.oldest = c.newest;
    }
    st.n = n2;
  }
}

// srv 행 = 서버 메타 + head(최신 글 JSON 배열, 최신순). 오래된 글은 ck 행(봉인 chunk, 최신순 배열)에 나눠 저장.
// 매 틱엔 head(수십 KB)만 읽고 쓴다 -> 1.4MB 통째로 D1을 오가지 않아 CPU가 줄어듦.
async function collect(env) {
  if (!env.NEXON_API_KEY) return { skipped: 'NEXON_API_KEY missing' }; // 키 넣기 전엔 아무것도 안 씀
  await ensureSchema(env);
  const now = Date.now();
  const [got, meta, ...api] = await Promise.all([
    claim(env, now),
    env.DB.prepare(`SELECT s, n, oldest, recent, body FROM ${T_SRV}`).all(),
    ...SERVERS.map((s) => fetchServer(env, s)),
  ]);
  if (!got) return { skipped: 'lock' };
  const stRows = (await env.DB.prepare(`SELECT k, v FROM ${T_ST} WHERE k IN ('status','lock')`).all()).results || [];
  const lock = stRows.find((r) => r.k === 'lock');
  if (!lock || lock.v !== String(now)) return { skipped: 'lock lost' }; // 더 새 실행이 이어받았으면 쓰지 않음
  const prevRow = stRows.find((r) => r.k === 'status');
  const prev = prevRow ? JSON.parse(prevRow.v) : {};
  const metaBy = new Map((meta.results || []).map((r) => [r.s, r]));
  const st = {}, ms = {};
  let ok = 0, added = 0;
  const writes = [];
  const recentCut = new Date(now - RECENT_MS).toISOString();
  const cutIso = new Date(now - KEEP_MS).toISOString();
  for (const a of api) {
    st[a.s] = a.st; ms[a.s] = a.ms;
    if (!a.list) continue;
    ok++;
    const m0 = metaBy.get(a.s);
    let recent = m0 && m0.recent ? JSON.parse(m0.recent) : null; // [[key, t], ...]
    if (m0 && !recent) recent = JSON.parse(m0.body).filter((r) => r.t >= recentCut).map((r) => [keyOf(r.t, r.n, r.m), r.t]);
    recent = recent || [];
    const seen = new Set(recent.map((x) => x[0]));
    let newest = ''; for (const x of recent) if (x[1] > newest) newest = x[1];
    const lateCut = newest ? new Date(Date.parse(newest) - LATE_MS).toISOString() : '';
    const fresh = [];
    for (const x of a.list) {
      const t = x.date_send || '';
      if (lateCut && t < lateCut) continue;
      const m = (x.message || '').trim();
      if (!m) continue;
      if (Number.isNaN(Date.parse(t))) continue;
      const n = (x.character_name || '').trim();
      const k = keyOf(t, n, m);
      if (seen.has(k)) continue;
      seen.add(k);
      fresh.push({ k, t, n, m });
    }
    if (!fresh.length && m0) continue; // 바뀐 게 없으면 이 서버는 쓰기 없음
    fresh.sort((p, q) => (p.t < q.t ? 1 : -1));
    const rows = [];
    for (const f of fresh) rows.push({ id: await sha12(`${a.s}|${f.n}|${f.t}|${f.m}`), s: a.s, t: f.t, n: f.n, m: f.m });
    added += rows.length;
    let head = m0 ? m0.body : '[]';
    const newJson = rows.map((r) => JSON.stringify(r)).join(',');
    if (newJson) head = head.length > 2 ? '[' + newJson + ',' + head.slice(1) : '[' + newJson + ']';
    const S = { n: (m0 ? m0.n : 0) + rows.length, oldest: m0 ? m0.oldest : (rows.length ? rows[rows.length - 1].t : null), head };
    // head 봉인: head가 커졌을 때만 파싱 (head는 작음)
    const headN = (S.head.match(/"id":/g) || []).length;
    if (headN > HEAD_MAX) {
      const arr = JSON.parse(S.head);
      arr.sort((p, q) => (p.t < q.t ? 1 : -1));
      let seq = now;
      while (arr.length > HEAD_MAX) {
        const part = arr.splice(arr.length - CHUNK, CHUNK);
        writes.push(env.DB.prepare(`INSERT OR REPLACE INTO ${T_CK} (s, seq, body, n, oldest, newest) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`)
          .bind(a.s, seq++, JSON.stringify(part), part.length, part[part.length - 1].t, part[0].t));
      }
      S.head = JSON.stringify(arr);
    }
    // 3000건 / 48시간 정확히 정리 (넘을 때마다)
    await trimServer(env, a.s, S, cutIso, writes);
    const nr = recent.concat(fresh.map((f) => [f.k, f.t])).filter((x) => x[1] >= recentCut);
    writes.push(env.DB.prepare(
      `INSERT INTO ${T_SRV} (s, body, n, oldest, recent, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(s) DO UPDATE SET body = excluded.body, n = excluded.n, oldest = excluded.oldest, recent = excluded.recent, updated = excluded.updated`
    ).bind(a.s, S.head, S.n, S.oldest, JSON.stringify(nr), now));
  }
  const status = {
    checked: kstIso(now), ok, added, st, ms,
    last_ok: ok ? kstIso(now) : (prev.last_ok || null),
    last_error: ok === SERVERS.length ? (prev.last_error || null) : { at: kstIso(now), st },
  };
  writes.push(env.DB.prepare(`INSERT OR REPLACE INTO ${T_ST} (k, v) VALUES ('status', ?1)`).bind(JSON.stringify(status)));
  await env.DB.batch(writes);
  return { ok, added, wrote: writes.length };
}

// ---- 응답: 버전(ETag)은 작은 쿼리로만 확인 -> 같으면 304, 다르면 isolate 메모리 / Cache API / D1 순으로 본문을 얻음 ----
let mem = null; // { etag, checked, body }
async function version(env) {
  await ensureSchema(env);
  const [srv, stv] = await Promise.all([
    env.DB.prepare(`SELECT s, updated FROM ${T_SRV}`).all(),
    env.DB.prepare(`SELECT v FROM ${T_ST} WHERE k = 'status'`).first('v'),
  ]);
  const rows = srv.results || [];
  const status = stv ? JSON.parse(stv) : {};
  const ver = rows.map((r) => r.s + r.updated).join('|');
  return { etag: 'W/"' + fnv(ver) + '"', checked: status.checked || '' };
}
async function build(env) {
  const [srv, ck, stv] = await Promise.all([
    env.DB.prepare(`SELECT s, body, updated FROM ${T_SRV}`).all(),
    env.DB.prepare(`SELECT s, seq, body FROM ${T_CK} ORDER BY s, seq DESC`).all(),
    env.DB.prepare(`SELECT v FROM ${T_ST} WHERE k = 'status'`).first('v'),
  ]);
  const rows = srv.results || [];
  const status = stv ? JSON.parse(stv) : {};
  const bySrv = new Map(rows.map((r) => [r.s, [r.body]]));
  const ver = rows.map((r) => r.s + r.updated).join('|');
  for (const c of ck.results || []) { const l = bySrv.get(c.s); if (l) l.push(c.body); }
  const parts = [];
  for (const l of bySrv.values()) for (const b of l) if (b.length > 2) parts.push(b.slice(1, -1));
  const lastData = rows.reduce((m, r) => Math.max(m, r.updated), 0);
  const body = '{"updated":' + JSON.stringify(status.checked || (lastData ? kstIso(lastData) : null)) +
    ',"source":' + JSON.stringify(SOURCE) + ',"rows":[' + parts.join(',') + ']}';
  return { etag: 'W/"' + fnv(ver) + '"', checked: status.checked || '', body };
}
const cacheKey = (etag) => new Request('https://mabi-horn.mabilife.workers.dev/__v/' + encodeURIComponent(etag));
async function getBody(env, ctx, v) {
  if (mem && mem.etag === v.etag) return [mem, 'mem'];
  try {
    const hit = await caches.default.match(cacheKey(v.etag));
    if (hit) { mem = { etag: v.etag, checked: v.checked, body: await hit.text() }; return [mem, 'cache']; }
  } catch (_) {}
  const d = await build(env);
  mem = d;
  try { ctx.waitUntil(caches.default.put(cacheKey(d.etag), new Response(d.body, { headers: { 'Cache-Control': 'public, max-age=300' } }))); } catch (_) {}
  return [d, 'd1'];
}



async function authed(request, env) {
  const tok = env.COLLECT_TOKEN;
  if (!tok) return false;
  const h = request.headers.get('Authorization') || '';
  const given = h.startsWith('Bearer ') ? h.slice(7) : (request.headers.get('X-Collect-Token') || '');
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(given)), crypto.subtle.digest('SHA-256', enc.encode(tok))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain' } });
    const origin = originOf(request);
    if (request.method === 'OPTIONS') return new Response(null, { status: origin ? 204 : 403, headers: hdr(origin, { 'Access-Control-Max-Age': '86400' }) });
    if (url.pathname === '/collect') {
      if (request.method !== 'POST' || !(await authed(request, env)))
        return Response.json({ error: 'unauthorized' }, { status: 401, headers: hdr(null, { 'Cache-Control': 'no-store' }) });
      try { return Response.json(await collect(env), { headers: hdr(null, { 'Cache-Control': 'no-store' }) }); }
      catch (e) { return Response.json({ error: 'collect failed' }, { status: 500, headers: hdr(null, { 'Cache-Control': 'no-store' }) }); }
    }
    if (url.pathname === '/health') {
      await ensureSchema(env);
      const v = await env.DB.prepare(`SELECT k, v FROM ${T_ST}`).all();
      const n = await env.DB.prepare(`SELECT s, n, oldest, updated FROM ${T_SRV}`).all();
      const o = {}; for (const r of v.results || []) o[r.k] = r.k === 'status' ? JSON.parse(r.v) : r.v;
      return Response.json({ status: o.status || null, lock: o.lock || null, servers: n.results }, { headers: hdr(null, { 'Cache-Control': 'no-store' }) });
    }
    if (url.pathname === '/' || url.pathname === '/horn_history.json') {
      if (!origin) return new Response('forbidden', { status: 403, headers: hdr(null, { 'Cache-Control': 'no-store' }) });
      if (url.searchParams.get('refresh') === '1' && (await authed(request, env))) ctx.waitUntil(collect(env).catch(() => {}));
      const v = await version(env);
      const base = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-cache', ETag: v.etag, 'X-Checked-At': v.checked };
      const inm = request.headers.get('If-None-Match');
      if (inm && inm === v.etag) return new Response(null, { status: 304, headers: hdr(origin, { ...base, 'X-Data-Source': '304' }) });
      const [d, src] = await getBody(env, ctx, v);
      const h = hdr(origin, { ...base, ETag: d.etag, 'X-Data-Source': src });
      return new Response(request.method === 'HEAD' ? null : d.body, { headers: h });
    }
    return new Response('mabi horn worker', { headers: hdr(null) });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(collect(env).catch(async (e) => {
      try { await env.DB.prepare(`INSERT OR REPLACE INTO ${T_ST} (k, v) VALUES ('last_exc', ?1)`).bind(JSON.stringify({ at: kstIso(Date.now()), msg: String((e && e.message) || e).slice(0, 200) })).run(); } catch (_) {}
    }));
  },
};
