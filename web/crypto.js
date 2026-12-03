// Shared by the browser app and the Worker. WebCrypto only, no dependencies.
const te = new TextEncoder(), td = new TextDecoder();
const S = crypto.subtle;
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
const AES = { name: 'AES-GCM', length: 256 };
const hkdf = info => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: te.encode(info) });

export function b64(buf) {
  const u = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const randB64 = n => b64(crypto.getRandomValues(new Uint8Array(n)));
export const sha256 = async s => b64(await S.digest('SHA-256', te.encode(s)));
// Salted hash of a payee key, so the server can tell "seen before" without holding a readable payee list.
export const knownHash = async (salt, key) => (await sha256(salt + '|' + key)).slice(0, 16);

// Passphrase -> { encKey (never leaves device), authToken (server stores only its hash), bits (kept in memory only,
// to wrap for Face ID / biometric unlock) }
export const pbkdf2 = async (passphrase, salt) => new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: 600_000 },
  await S.importKey('raw', te.encode(passphrase), 'PBKDF2', false, ['deriveBits']), 256));
export const deriveKeys = async (passphrase, salt) => keysFromBits(await pbkdf2(passphrase, salt));

// A second secret that opens the same vault bits: the recovery phrase, or a passphrase set after recovering. The server keeps
// the bits wrapped (AES-GCM) and gives the wrapped copy only to someone who shows `token`, so guesses can't be checked offline.
export async function lockKeys(secret, name) {
  const hk = await S.importKey('raw', typeof secret === 'string' ? te.encode(secret) : secret, 'HKDF', false, ['deriveKey', 'deriveBits']);
  const key = await S.deriveKey(hkdf(name + '-wrap'), hk, AES, false, ['encrypt', 'decrypt']);
  return { token: b64(await S.deriveBits(hkdf(name + '-auth'), hk, 256)), wrap: bits => aes(key, bits), unwrap: async w => new Uint8Array(await unaes(key, w)) };
}
export async function keysFromBits(bits) {
  const hk = await S.importKey('raw', bits, 'HKDF', false, ['deriveKey', 'deriveBits']);
  return {
    encKey: await S.deriveKey(hkdf('vault'), hk, AES, false, ['encrypt', 'decrypt']),
    authToken: b64(await S.deriveBits(hkdf('auth'), hk, 256)),
    noticeToken: b64(await S.deriveBits(hkdf('notice'), hk, 256)), // kept by a locked device: reads notification text, nothing else
    bits,
  };
}

// Biometric unlock: a passkey's PRF output (released only after Face ID / Touch ID / Windows Hello) wraps the
// passphrase-derived bits. Without the passkey the wrapped copy on this device is useless.
const prfKey = async prf => S.deriveKey(hkdf('biometric'), await S.importKey('raw', prf, 'HKDF', false, ['deriveKey']), AES, false, ['encrypt', 'decrypt']);
export const wrapBits = async (prf, bits) => aes(await prfKey(prf), bits);
export const unwrapBits = async (prf, wrapped) => new Uint8Array(await unaes(await prfKey(prf), wrapped));

const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

async function aes(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(await S.encrypt({ name: 'AES-GCM', iv }, key, bytes)) };
}
const unaes = (key, { iv, ct }) => S.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct));

// Vault: JSON -> gzip -> AES-GCM. Gzip keeps years of transactions well under D1's row limit.
export async function encrypt(key, obj) {
  return JSON.stringify(await aes(key, await pipe(te.encode(JSON.stringify(obj)), new CompressionStream('gzip'))));
}
export async function decrypt(key, blob) {
  return JSON.parse(td.decode(await pipe(await unaes(key, JSON.parse(blob)), new DecompressionStream('gzip'))));
}

// Inbox: the Worker seals incoming SMS to the client's public key (ECIES). Only the vault holds the private key.
export async function newInboxKeys() {
  const k = await S.generateKey(ECDH, true, ['deriveBits']);
  return { pub: await S.exportKey('jwk', k.publicKey), priv: await S.exportKey('jwk', k.privateKey) };
}
async function shared(priv, pub) {
  const hk = await S.importKey('raw', await S.deriveBits({ name: 'ECDH', public: pub }, priv, 256), 'HKDF', false, ['deriveKey']);
  return S.deriveKey(hkdf('inbox'), hk, AES, false, ['encrypt', 'decrypt']);
}
export async function seal(pubJwk, obj) {
  const eph = await S.generateKey(ECDH, true, ['deriveBits']);
  const key = await shared(eph.privateKey, await S.importKey('jwk', pubJwk, ECDH, false, []));
  return JSON.stringify({ epk: await S.exportKey('jwk', eph.publicKey), ...(await aes(key, te.encode(JSON.stringify(obj)))) });
}
export async function open(privJwk, sealed) {
  const m = JSON.parse(sealed);
  const priv = await S.importKey('jwk', privJwk, ECDH, false, ['deriveBits']);
  const key = await shared(priv, await S.importKey('jwk', m.epk, ECDH, false, []));
  return JSON.parse(td.decode(await unaes(key, m)));
}
