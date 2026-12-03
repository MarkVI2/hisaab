#!/usr/bin/env node
// Self-host in one command on your own free Cloudflare account: database + tables + one-time setup code + deploy.
//   npx wrangler login        (once)
//   npm run setup [name]      (name defaults to "hisaabdaar"; safe to run again)
// Your database id and setup code go into wrangler.local.toml, which is git-ignored.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const name = (process.argv[2] || 'hisaabdaar').toLowerCase().replace(/[^a-z0-9-]/g, '-');
const LOCAL = 'wrangler.local.toml';
const run = args => execFileSync('npx', ['wrangler', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const step = msg => console.log(`\n▸ ${msg}`);
const fail = msg => { console.error(`\n✗ ${msg}`); process.exit(1); };

step('Checking your Cloudflare login');
try { if (/not authenticated/i.test(run(['whoami']))) throw 0; } catch { fail('Not logged in. Run: npx wrangler login, then npm run setup again.'); }

const local = existsSync(LOCAL) ? readFileSync(LOCAL, 'utf8') : '';
let id = local.match(/database_id\s*=\s*"([0-9a-f-]{36})"/)?.[1];
const db = local.match(/database_name\s*=\s*"([^"]+)"/)?.[1] || name;
if (!id) {
  step(`Creating the database "${db}"`);
  try { id = run(['d1', 'create', db]).match(/"?database_id"?\s*[:=]\s*"([0-9a-f-]{36})"/)?.[1]; } catch { /* already exists: look it up */ }
  id ??= JSON.parse(run(['d1', 'list', '--json'])).find(d => d.name === db)?.uuid;
  if (!id) fail(`Could not create or find a D1 database called "${db}".`);
}

// One-time code: only someone who ran this can create the vault (otherwise the first visitor to the URL could).
const code = local.match(/SETUP_CODE\s*=\s*"([^"]+)"/)?.[1] || randomBytes(9).toString('base64url').replace(/(.{4})(?=.)/g, '$1-');
writeFileSync(LOCAL, readFileSync('wrangler.toml', 'utf8')
  .replace(/^name = ".*"$/m, `name = "${local.match(/^name = "(.*)"$/m)?.[1] || name}"`)
  .replace(/database_name = ".*"/, `database_name = "${db}"`)
  .replace(/database_id = ".*"/, `database_id = "${id}"`)
  .replace(/^# \[vars\].*$/m, `[vars]\nSETUP_CODE = "${code}"`));
console.log(`  wrote ${LOCAL} (git-ignored)`);

step('Creating tables');
run(['d1', 'execute', db, '--remote', '--file', 'worker/schema.sql', '-c', LOCAL, '-y']);

step('Deploying');
let out;
try { out = run(['deploy', '-c', LOCAL]); } catch (e) {
  const msg = String(e.stdout || '') + String(e.stderr || '');
  if (/workers\.dev subdomain/i.test(msg)) fail('Your Cloudflare account needs a workers.dev subdomain first: dash.cloudflare.com → Workers & Pages → Subdomain (pick something that is not your name), then npm run setup again.');
  fail(msg.split('\n').filter(l => /error/i.test(l)).slice(0, 3).join('\n') || 'Deploy failed.');
}
const url = out.match(/https:\/\/\S+\.workers\.dev/)?.[0];

console.log(`
✓ Done.

  Your app:    ${url ?? '(see the deploy output above)'}
  Setup code:  ${code}

  1. Open the app now and create your vault with the setup code and a passphrase you won't forget
     (it can't be reset; nobody, including the server, can read your data without it).
  2. iPhone: open it in Safari → Share → Add to Home Screen. Mac: Safari → File → Add to Dock.
  3. The guided setup walks you through the rest. Bank SMS automation: Settings → Bank SMS.

  Updates later: git pull && npm run deploy
`);
