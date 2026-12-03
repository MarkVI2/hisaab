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

test('biometric unlock: bits wrapped with a passkey PRF output give back the same keys; another PRF output fails', async () => {
  const salt = C.randB64(16), k = await C.deriveKeys('correct horse battery staple', salt);
  const prf = crypto.getRandomValues(new Uint8Array(32)), wrapped = await C.wrapBits(prf, k.bits);
  const again = await C.keysFromBits(await C.unwrapBits(prf, wrapped));
  assert.equal(again.authToken, k.authToken);
  assert.deepEqual(await C.decrypt(again.encKey, await C.encrypt(k.encKey, { a: 1 })), { a: 1 });
  await assert.rejects(C.unwrapBits(crypto.getRandomValues(new Uint8Array(32)), wrapped));
});
