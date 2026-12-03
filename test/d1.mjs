// In-memory SQLite shaped like Cloudflare D1, so tests run the real Worker (test/worker.test.mjs, test/ui.test.mjs).
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
  let writes = 0;
  const prepare = sql => {
    let args = [];
    const st = { bind: (...a) => ((args = a), st),
      first: async () => db.prepare(sql).get(...args) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...args) }),
      run: async () => { writes++; return { meta: { changes: Number(db.prepare(sql).run(...args).changes) } }; } };
    return st;
  };
  return { prepare, get writes() { return writes; } };
}
