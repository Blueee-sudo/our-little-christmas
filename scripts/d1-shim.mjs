// 只用于本机测试：用 Node 自带的 SQLite 模拟 Cloudflare D1 的接口。
import { DatabaseSync } from 'node:sqlite';
export function createD1() {
  const db = new DatabaseSync(':memory:');
  const prepare = (sql, args = []) => ({
    bind: (...values) => prepare(sql, values),
    run: async () => { const r = db.prepare(sql).run(...args); return { results: [], meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; },
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    first: async () => db.prepare(sql).get(...args) ?? null
  });
  return { prepare: sql => prepare(sql), batch: async list => { db.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
