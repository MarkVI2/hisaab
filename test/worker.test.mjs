// Attacks on the server API. The Worker runs against an in-memory SQLite database shaped like D1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import * as C from '../web/crypto.js';

const { default: worker } = await import('../worker/worker.js');

function d1() {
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

async function server(env = {}) {
  const DB = d1(), pending = [];
  const ctx = { waitUntil: p => pending.push(p) };
  const call = async (path, { method = 'GET', token, body, headers = {} } = {}) => {
    const r = await worker.fetch(new Request('https://finance.example' + path, { method, body, redirect: 'manual',
      headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers } }), { DB, SETUP_CODE: 'code-1234', ...env }, ctx);
    await Promise.all(pending.splice(0));
    return r;
  };
  const keys = await C.newInboxKeys();
  const auth = 'auth-token', inbox = 'inbox-token';
  const init = await call('/api/init', { method: 'POST', body: JSON.stringify({ setupCode: 'code-1234', salt: 's', authHash: await C.sha256(auth), inboxHash: await C.sha256(inbox), pubkey: keys.pub, blob: 'b' }) });
  assert.equal(init.status, 200);
  return { call, DB, auth, inbox };
}

test('no setup code on the server: nobody can claim the vault (except on localhost for development)', async () => {
  const DB = d1(), body = JSON.stringify({ salt: 's', authHash: 'a', inboxHash: 'i', pubkey: {}, blob: 'b' });
  const r = await worker.fetch(new Request('https://finance.example/api/init', { method: 'POST', body }), { DB }, {});
  assert.equal(r.status, 403);
  const local = await worker.fetch(new Request('http://localhost:8787/api/init', { method: 'POST', body }), { DB }, {});
  assert.equal(local.status, 200);
});

test('strangers without a token cannot burn the daily database-write quota through the SMS inbox', async () => {
  const { call, DB } = await server();
  const before = DB.writes;
  for (let i = 0; i < 50; i++) assert.equal((await call('/api/inbox', { method: 'POST', token: 'guess' + i, body: '{"text":"x"}' })).status, 401);
  assert.ok(DB.writes - before <= 1, `${DB.writes - before} writes for 50 bad requests`);
});

test('a huge body is refused before it is read or parsed', async () => {
  const { call, inbox } = await server();
  const r = await call('/api/inbox', { method: 'POST', token: inbox, body: 'x'.repeat(200_000) });
  assert.equal(r.status, 413);
});

test('a leaked SMS token cannot fill the database: the inbox stops at 500 waiting messages', async () => {
  const { call, inbox, auth } = await server();
  for (let i = 0; i < 500; i++) await call('/api/inbox', { method: 'POST', token: inbox, body: JSON.stringify({ text: 'hello ' + i }) });
  assert.equal((await call('/api/inbox', { method: 'POST', token: inbox, body: '{"text":"one more"}' })).status, 429);
  assert.equal((await (await call('/api/inbox', { token: auth })).json()).length, 500);
});

test('the SMS token can be replaced; the old one stops working', async () => {
  const { call, inbox, auth } = await server();
  assert.equal((await call('/api/inbox/token', { method: 'PUT', token: inbox, body: JSON.stringify({ inboxHash: 'x' }) })).status, 401, 'the SMS token cannot replace itself');
  assert.equal((await call('/api/inbox/token', { method: 'PUT', token: auth, body: JSON.stringify({ inboxHash: await C.sha256('new-token') }) })).status, 200);
  assert.equal((await call('/api/inbox', { method: 'POST', token: inbox, body: '{"text":"old"}' })).status, 401);
  assert.equal((await call('/api/inbox', { method: 'POST', token: 'new-token', body: '{"text":"new"}' })).status, 200);
});

test('a forged Kite callback neither syncs nor cancels a sync you started', async () => {
  const { call, auth } = await server({ KITE_API_KEY: 'k', KITE_API_SECRET: 's' });
  const { url } = await (await call('/api/kite/start', { method: 'POST', token: auth })).json();
  const state = decodeURIComponent(url).match(/state=([\w-]+)/)[1];
  const forged = await call('/api/kite/callback?status=success&request_token=t&state=wrong');
  assert.match(forged.headers.get('location'), /kite=error/);
  const real = await call(`/api/kite/callback?status=cancelled&state=${state}`);
  assert.equal(new URL(real.headers.get('location')).searchParams.get('msg'), 'Sync cancelled. Nothing was changed.', 'the real callback still matched its state');
});

test('a locked device\'s notice token reads the notification text and nothing else', async () => {
  const { call, auth } = await server();
  assert.equal((await call('/api/notice')).status, 401, 'no token, before any notice token is set');
  assert.equal((await call('/api/notice', { method: 'PUT', token: 'notice-token', body: JSON.stringify({ hash: await C.sha256('x') }) })).status, 401, 'only the passphrase token sets it');
  assert.equal((await call('/api/notice', { method: 'PUT', token: auth, body: JSON.stringify({ hash: await C.sha256('notice-token') }) })).status, 200);
  assert.equal((await call('/api/notice', { token: 'notice-token' })).status, 200);
  assert.equal((await call('/api/notice', { token: auth })).status, 200);
  assert.equal((await call('/api/notice')).status, 401, 'no token');
  for (const [path, method] of [['/api/vault', 'GET'], ['/api/vault', 'PUT'], ['/api/inbox', 'GET'], ['/api/inbox', 'DELETE'], ['/api/inbox/token', 'PUT'], ['/api/notice', 'PUT'], ['/api/kite/result', 'DELETE']])
    assert.equal((await call(path, { method, token: 'notice-token', body: method === 'GET' ? undefined : '{}' })).status, 401, `${method} ${path}`);
});

test('every API answer and every page carries no-cache / no-sniff / no-framing headers', async () => {
  const { call, auth } = await server();
  for (const r of [await call('/api/salt'), await call('/api/vault', { token: auth }), await call('/api/vault')]) {
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  }
  const h = readFileSync(new URL('../web/_headers', import.meta.url), 'utf8');
  for (const want of ["script-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", 'X-Content-Type-Options: nosniff', 'Referrer-Policy: no-referrer']) assert.ok(h.includes(want), want);
});
