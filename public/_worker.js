// 留言接口（Cloudflare Pages）。需要绑定名为 DB 的 D1 数据库；ADMIN_KEY 是删除留言用的口令，只存在 Cloudflare 里。
const NAME_MAX = 20, TEXT_MAX = 300, LIST_MAX = 200;
const PER_VISITOR = 5, WINDOW = 10 * 60 * 1000, PER_DAY = 200, DAY = 24 * 60 * 60 * 1000;
let prepared;

const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: {
  'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow'
} });
const digest = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
const clean = (value, multiline) => {
  const text = typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '') : '';
  return (multiline ? text.replace(/\n{3,}/g, '\n\n') : text.replace(/\s+/g, ' ')).trim();
};
const setup = db => prepared ??= db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS recent_posts (visitor TEXT NOT NULL, created_at INTEGER NOT NULL)')
]).catch(error => { prepared = undefined; throw error; });
async function isAdmin(request, env) {
  let given = '';
  try { given = decodeURIComponent(request.headers.get('X-Admin-Key') ?? ''); } catch { return false; }
  if (!given || !env.ADMIN_KEY || env.ADMIN_KEY.length < 12) return false;
  return await digest(given) === await digest(env.ADMIN_KEY);
}

async function list(request, env) {
  const { results } = await env.DB.prepare('SELECT id, name, text, created_at AS createdAt FROM messages ORDER BY id DESC LIMIT ?').bind(LIST_MAX).all();
  return reply({ messages: results, admin: await isAdmin(request, env) });
}
async function add(request, env, url) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return reply({ error: '请在网站里留言。' }, 403);
  if (!(request.headers.get('Content-Type') ?? '').startsWith('application/json') || Number(request.headers.get('Content-Length') ?? 0) > 8000) return reply({ error: '留言格式不对。' }, 400);
  let body;
  try { const raw = await request.text(); if (raw.length > 8000) throw new Error(); body = JSON.parse(raw); } catch { return reply({ error: '留言格式不对。' }, 400); }
  // 隐藏输入框：真人看不到，填了的是机器人。
  if (body?.website) return reply({ error: '留言没有发出去。' }, 400);
  const name = clean(body?.name, false), text = clean(body?.text, true);
  if (!name || !text) return reply({ error: '名字和留言都要写哦。' }, 400);
  if ([...name].length > NAME_MAX || [...text].length > TEXT_MAX) return reply({ error: `名字最多 ${NAME_MAX} 字，留言最多 ${TEXT_MAX} 字。` }, 400);
  const now = Date.now();
  // 不保存 IP，只留一天内的加密指纹用来防刷。
  const visitor = await digest(`${env.ADMIN_KEY ?? ''}|${request.headers.get('CF-Connecting-IP') ?? ''}`);
  await env.DB.prepare('DELETE FROM recent_posts WHERE created_at < ?').bind(now - DAY).run();
  const count = await env.DB.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(visitor = ? AND created_at > ?), 0) AS mine FROM recent_posts').bind(visitor, now - WINDOW).first();
  if (count.mine >= PER_VISITOR) return reply({ error: '留言有点快，过几分钟再来吧。' }, 429);
  if (count.total >= PER_DAY) return reply({ error: '今天的留言已经满了，明天再来吧。' }, 429);
  const [, saved] = await env.DB.batch([
    env.DB.prepare('INSERT INTO recent_posts (visitor, created_at) VALUES (?, ?)').bind(visitor, now),
    env.DB.prepare('INSERT INTO messages (name, text, created_at) VALUES (?, ?, ?)').bind(name, text, now)
  ]);
  return reply({ message: { id: saved.meta.last_row_id, name, text, createdAt: now } }, 201);
}
async function remove(request, env, url) {
  if (!await isAdmin(request, env)) return reply({ error: '口令不对。' }, 403);
  const id = Number(url.searchParams.get('id'));
  if (!Number.isInteger(id) || id < 1) return reply({ error: '找不到这条留言。' }, 400);
  await env.DB.prepare('DELETE FROM messages WHERE id = ?').bind(id).run();
  return reply({ ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (url.pathname !== '/api/messages') return reply({ error: 'Not found' }, 404);
    if (!env.DB) return reply({ error: '留言功能还没有开通。' }, 503);
    try {
      await setup(env.DB);
      if (request.method === 'GET') return await list(request, env);
      if (request.method === 'POST') return await add(request, env, url);
      if (request.method === 'DELETE') return await remove(request, env, url);
      return reply({ error: 'Method not allowed' }, 405);
    } catch (error) { console.error(error); return reply({ error: '留言暂时出了点问题，请稍后再试。' }, 500); }
  }
};
