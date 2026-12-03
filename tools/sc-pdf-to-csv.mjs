#!/usr/bin/env node
// Standard Chartered "ACCOUNT STATEMENT" PDF (any date range) -> the CSV layout SC's online banking exports, which the app imports.
// Runs on your Mac only (needs `mutool`, from MuPDF); the PDF never leaves the machine.
//   node tools/sc-pdf-to-csv.mjs ~/Downloads/statement.pdf            -> writes statement.csv next to it
// Every row is checked against the running balance; the tool refuses to write a file it can't reconcile.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [pdf, out = pdf?.replace(/\.pdf$/i, '') + '.csv'] = process.argv.slice(2);
if (!pdf) { console.error('usage: node tools/sc-pdf-to-csv.mjs <statement.pdf> [out.csv]'); process.exit(1); }

const dir = mkdtempSync(join(tmpdir(), 'scpdf-'));
let pages;
try {
  execFileSync('mutool', ['draw', '-q', '-F', 'stext.json', '-o', join(dir, 'p.json'), pdf]);
  pages = JSON.parse(readFileSync(join(dir, 'p.json'), 'utf8')).pages;
} finally { rmSync(dir, { recursive: true, force: true }); }

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const num = s => +s.replace(/[^\d.]/g, '');
const money = /^[\d,]+\.\d{2}$/;
// Column x-ranges from the statement's header: Deposit ~395, Withdrawal ~460, Balance ~525 (left edges)
const col = x => (x >= 520 ? 'bal' : x >= 455 ? 'wd' : x >= 380 ? 'dep' : x >= 100 ? 'desc' : 'date');

let acct, year, startMonth, opening;
const rows = [];
for (const page of pages) {
  const lines = page.blocks.flatMap(b => b.lines || []).map(l => ({ y: l.bbox.y, x: l.bbox.x, t: (l.text || '').replace(/\s+/g, ' ').trim() })).filter(l => l.t);
  for (const l of lines) {
    acct ??= /^\d{9,}$/.test(l.t) && lines.find(k => /ACCOUNT NO/i.test(k.t) && Math.abs(k.y - l.y) < 3) ? l.t : undefined;
  }
  // statement period "03 Feb 2026 To 02 Dec 2026": the left-most date on the STATEMENT DATE line is the start
  const sdl = !year && lines.find(k => /STATEMENT DATE/i.test(k.t));
  const sd = sdl && lines.filter(l => Math.abs(l.y - sdl.y) < 3 && /^\d{2} [A-Z][a-z]{2} \d{4}$/.test(l.t)).sort((p, q) => p.x - q.x)[0]?.t.split(' ');
  if (sd) { year = +sd[2]; startMonth = MON[sd[1].toLowerCase()]; }
  const head = lines.find(l => l.t === 'Description')?.y ?? 0;
  const body = lines.filter(l => l.y > head + 10).sort((a, b) => a.y - b.y || a.x - b.x);
  const bf = body.find(l => /balance brought forward/i.test(l.t));
  if (bf && opening == null) opening = num(body.find(l => col(l.x) === 'bal' && Math.abs(l.y - bf.y) < 4).t);
  // a transaction row starts where a balance figure appears; its description runs until the next row starts
  const starts = body.filter(l => col(l.x) === 'bal' && money.test(l.t) && !(bf && Math.abs(l.y - bf.y) < 4));
  starts.forEach((s, i) => {
    const near = l => Math.abs(l.y - s.y) < 4, top = s.y - 3, end = starts[i + 1] ? starts[i + 1].y - 3 : Infinity;
    const date = body.find(l => near(l) && col(l.x) === 'date' && /^[A-Z][a-z]{2} \d{2}$/.test(l.t))?.t;
    const amt = body.find(l => near(l) && (col(l.x) === 'dep' || col(l.x) === 'wd') && money.test(l.t));
    const desc = body.filter(l => col(l.x) === 'desc' && l.y >= top - 2 && l.y < end && !/^(Date|Description|Cheque)$/.test(l.t))
      .reduce((a, l) => (a && !/[/.\-]$/.test(a) && !l.t.startsWith('/') ? a + ' ' : a) + l.t, '');
    rows.push({ date, desc, amt: amt && num(amt.t), side: amt && col(amt.x), bal: num(s.t) });
  });
}
if (!acct || !year || opening == null) { console.error('Not an SC account statement I recognise (account / period / opening balance missing).'); process.exit(2); }

// dates: "Feb 04" -> 2026-02-04, rolling into the next year when the month goes backwards; reconcile every row
let prev = opening, y = year, lastM = startMonth, bad = 0;
const out2 = rows.map((r, i) => {
  const [mon, d] = r.date ? [MON[r.date.slice(0, 3).toLowerCase()], +r.date.slice(4)] : [lastM, 1];
  if (mon < lastM) y++;
  lastM = mon;
  const diff = +(r.bal - prev).toFixed(2), dir = Math.abs(diff - r.amt) < 0.005 ? 'cr' : Math.abs(diff + r.amt) < 0.005 ? 'dr' : null;
  if (!r.date || !r.amt || !dir || (r.side === 'dep') !== (dir === 'cr')) { bad++; console.error(`row ${i + 1} (${r.date} ${r.amt}): does not reconcile`); }
  prev = r.bal;
  return { date: `${String(d).padStart(2, '0')}/${String(mon).padStart(2, '0')}/${y}`, desc: r.desc, dir, amt: r.amt, bal: r.bal };
});
if (bad) { console.error(`${bad} row(s) failed the running-balance check; nothing written.`); process.exit(3); }

const fmt = n => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), q = s => `"${String(s).replace(/"/g, '""')}"`;
writeFileSync(out, [
  `Supervalue Savings a/c,'${acct},INR,${q(fmt(prev) + ' CR')}`, '',
  `Account transactions shown:,${out2[0].date} To ${out2.at(-1).date}`, '',
  '\tDate,Transaction,Currency,Deposit,Withdrawal,Running Balance',
  ...out2.map(r => `\t\t${r.date},${q(r.desc)},INR,${q(r.dir === 'cr' ? fmt(r.amt) : '')},${q(r.dir === 'dr' ? fmt(r.amt) : '')},${q(fmt(r.bal))}`), '',
].join('\n'));
console.log(`${out2.length} transactions, ${out2[0].date} → ${out2.at(-1).date}, opening ₹${fmt(opening)} → closing ₹${fmt(prev)}, all reconciled.\nWrote ${out}`);
