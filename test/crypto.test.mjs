import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../web/crypto.js';

test('vault round-trip, wrong passphrase fails', async () => {
  const salt = C.randB64(16);
  const k = await C.deriveKeys('correct horse battery staple', salt);
  const doc = { txns: { a: { amt: 1250, desc: 'SWIGGY' } } };
  const blob = await C.encrypt(k.encKey, doc);
  assert.ok(!blob.includes('SWIGGY'));
  assert.deepEqual(await C.decrypt(k.encKey, blob), doc);
  const bad = await C.deriveKeys('wrong', salt);
  assert.notEqual(bad.authToken, k.authToken);
  await assert.rejects(C.decrypt(bad.encKey, blob));
});

test('inbox seal/open', async () => {
  const { pub, priv } = await C.newInboxKeys();
  const sealed = await C.seal(pub, { text: 'Rs 250 debited' });
  assert.ok(!sealed.includes('250'));
  assert.deepEqual(await C.open(priv, sealed), { text: 'Rs 250 debited' });
  await assert.rejects(C.open((await C.newInboxKeys()).priv, sealed));
});
