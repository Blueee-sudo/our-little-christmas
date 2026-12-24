import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createD1 } from './d1-shim.mjs';
const source = await fs.readFile(new URL('../public/_worker.js', import.meta.url), 'utf8');
// 每个测试用一份全新的接口，建表状态互不影响。
const fresh = async () => (await import(`data:text/javascript;base64,${Buffer.from(`${source}\n// ${Math.random()}`).toString('base64')}`)).default;
const base = 'https://example.test';
const post = (body, { ip = '1.1.1.1', headers = {} } = {}) => new Request(`${base}/api/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, 'CF-Connecting-IP': ip, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const setup = async () => { const worker = await fresh(), env = { DB: createD1(), ADMIN_KEY: '测试口令-long-enough', ASSETS: { fetch: async () => new Response('asset') } }; return { env, call: r => worker.fetch(r, env), list: async headers => (await worker.fetch(new Request(`${base}/api/messages`, { headers }), env)).json() }; };

test('留言：发出、读取、内容按原文保存', async () => {
  const { call, list } = await setup();
  assert.deepEqual(await list(), { messages: [], admin: false });
  const r = await call(post({ name: ' 小  明 ', text: "<b>圣诞快乐</b>'); DROP TABLE messages;--\n\n\n\n🎄" }));
  assert.equal(r.status, 201); assert.equal(r.headers.get('cache-control'), 'no-store');
  const { messages } = await list(); assert.equal(messages.length, 1); assert.equal(messages[0].name, '小 明');
  assert.equal(messages[0].text, "<b>圣诞快乐</b>'); DROP TABLE messages;--\n\n🎄"); assert.deepEqual(Object.keys(messages[0]).sort(), ['createdAt', 'id', 'name', 'text']);
});
test('留言：空内容、超长、机器人、外站和坏数据都会被拒绝', async () => {
  const { call, list } = await setup();
  for (const [body, options, status] of [[{ name: '', text: 'a' }, {}, 400], [{ name: 'a', text: '  \n ' }, {}, 400], [{ name: '名'.repeat(21), text: 'a' }, {}, 400], [{ name: 'a', text: '字'.repeat(301) }, {}, 400], [{ name: 'a', text: 'a', website: 'x' }, {}, 400], [{ name: 'a', text: 'a' }, { headers: { Origin: 'https://evil.test' } }, 403], ['{坏', {}, 400], ['null', {}, 400], [{ name: 1, text: {} }, {}, 400], [{ name: 'a', text: 'a'.repeat(9000) }, {}, 400], [{ name: 'a', text: 'a' }, { headers: { 'Content-Type': 'text/plain' } }, 400]]) assert.equal((await call(post(body, options))).status, status);
  assert.equal((await list()).messages.length, 0);
});
test('留言：同一访客 10 分钟最多 5 条，全站一天最多 200 条', async () => {
  const { call } = await setup(); const status = async ip => (await call(post({ name: 'a', text: 'b' }, { ip }))).status;
  for (let i = 0; i < 5; i++) assert.equal(await status('2.2.2.2'), 201);
  assert.equal(await status('2.2.2.2'), 429); assert.equal(await status('3.3.3.3'), 201);
  for (let i = 0; i < 194; i++) assert.equal(await status(`10.0.${i}.1`), 201);
  assert.equal(await status('9.9.9.9'), 429);
});
test('留言：只有口令正确才能删除；没设口令或口令太短时不能删除', async () => {
  const { env, call, list } = await setup(); await call(post({ name: 'a', text: 'b' }));
  const del = key => call(new Request(`${base}/api/messages?id=1`, { method: 'DELETE', headers: key ? { 'X-Admin-Key': encodeURIComponent(key) } : {} }));
  assert.equal((await del()).status, 403); assert.equal((await del('wrong')).status, 403);
  const key = env.ADMIN_KEY; env.ADMIN_KEY = undefined; assert.equal((await del('undefined')).status, 403); env.ADMIN_KEY = 'short'; assert.equal((await del('short')).status, 403); env.ADMIN_KEY = key;
  assert.equal((await list()).messages.length, 1); assert.equal((await list({ 'X-Admin-Key': encodeURIComponent(key) })).admin, true); assert.equal((await list({ 'X-Admin-Key': '%' })).admin, false);
  assert.equal((await del(key)).status, 200); assert.equal((await list()).messages.length, 0);
});
test('留言：未绑定数据库时给出提示，其他网址照常返回网站文件', async () => {
  const { env, call } = await setup(); assert.equal(await (await call(new Request(`${base}/index.html`))).text(), 'asset'); assert.equal((await call(new Request(`${base}/api/other`))).status, 404);
  env.DB = undefined; assert.equal((await call(post({ name: 'a', text: 'b' }))).status, 503);
});
