CREATE TABLE IF NOT EXISTS vault (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  ver INTEGER NOT NULL,
  blob TEXT NOT NULL,        -- AES-GCM ciphertext of the whole gzipped vault
  salt TEXT NOT NULL,        -- PBKDF2 salt (not secret)
  auth_hash TEXT NOT NULL,   -- SHA-256 of the passphrase-derived auth token
  inbox_hash TEXT NOT NULL,  -- SHA-256 of the write-only Shortcut token
  pubkey TEXT NOT NULL       -- ECDH public key that incoming SMS are sealed to
);
CREATE TABLE IF NOT EXISTS inbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sealed TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL); -- vapid keys, payee-hash salt + set, reminder, last notice
CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, sub TEXT NOT NULL); -- one row per device with notifications on
