# Finance

A private, self-hosted personal finance app for Indian bank accounts. It reads your bank SMS and statements, tells you how much you can spend today, and tracks what you invest. It installs on your iPhone's Home Screen and on your Mac like a normal app.

Everything is encrypted on your device before it leaves it. You host it on your own free Cloudflare account, so there is no company in the middle and no subscription.

- **Daily allowance:** how much you can spend today, from a simple rule: spend X% of the income you received last month and invest the rest.
- **Automatic transactions:** an iPhone Shortcut forwards bank SMS. You can import past months from statements, paste a missed SMS, or add cash by hand.
- **Categories that learn:** recognises common Indian merchants (Swiggy, Zepto, IRCTC, Uber…). A shop you've categorised once is remembered. For friends, it asks what each payment was for, and keeps a running "owes you / you owe" balance for money you lend.
- **Invest pool:** a fixed amount to mutual funds first, then a split between stocks and an emergency fund. Live prices for stocks/ETFs and mutual funds.
- **Notifications:** a push notification when a payment needs a category, and the day before your SIP if its account can't cover it.
- **Search, filters, day breakdowns, dark mode, offline use.** No frameworks and no build step; the whole app is under 50 KB compressed.

> Built for and tested with ICICI and Standard Chartered. Other Indian banks are recognised on a best-effort basis; see [Banks](#banks).

## How your data is protected

| What | Where it lives | Who can read it |
|---|---|---|
| Your transactions, balances, settings, payees | Your devices, plus an encrypted copy on *your* Cloudflare account | Only you (key derived from your passphrase) |
| Bank SMS on their way to the app | Sealed by your server to a key only your devices have, the moment it arrives | Only you |
| "Is this payee new?" | Salted hashes of payee names | Nobody can read the names back |
| Notifications | A push with no content; the text is generic ("A payment needs a category") | Apple / Google see nothing |

- **Passphrase:** PBKDF2 (600k rounds) → AES-256-GCM. **There is no passphrase reset:** if you forget it, the data is gone. Settings → Encrypted backup downloads a copy that only your passphrase can open.
- **SMS in transit:** each SMS passes through your server's memory for a moment before it's sealed. If you consider that unacceptable, you can skip the Shortcut and use statement imports only.
- **Fake SMS:** anyone can text your phone. A fake "credited" SMS from a random number would show up, so glance at the Activity tab now and then.

## Host your own (about 10 minutes)

You need: [Node.js](https://nodejs.org) 20+, git, and a free [Cloudflare account](https://dash.cloudflare.com/sign-up) (no card needed).

```sh
git clone <this repository> finance && cd finance
npm install
npx wrangler login        # opens your browser once
npm run setup             # database, tables, a one-time setup code, deploy
```

`npm run setup` prints your app's address (`https://finance.<your-subdomain>.workers.dev`) and a **setup code**. If Cloudflare asks you to register a workers.dev subdomain first, do that in the dashboard (Workers & Pages → Subdomain; pick something that isn't your name), then run `npm run setup` again.

Then:

1. **Open the address right away** and create your vault with the setup code and a passphrase. The setup code means nobody who stumbles on your URL can claim it first.
2. **Install it.**
   - **iPhone:** Safari → Share → **Add to Home Screen**. Open it from the Home Screen from now on; notifications only work there (iOS 16.4+).
   - **Mac:** Safari → File → **Add to Dock**, or just use any browser.
3. **Guided setup** asks for your name (to recognise self-transfers), what your income is called and who pays it, your budget rule and your SIP. Everything can be changed later in Settings, or you can run the guided setup again.

**Updating later:** `git pull && npm test && npm run deploy`. Your data stays as it is.

## Getting transactions in

### Bank SMS, automatically (iPhone Shortcut)

1. In the app: **Settings → Bank SMS → iPhone Shortcut**. Copy the URL and the inbox token. The token can only *add* messages; it can't read anything.
2. In Shortcuts: **Automation → + → Message**. Set **Message Contains** to `debited`, and choose **Run Immediately**. Turn off **Notify When Run**.
3. Add the action **Get Contents of URL**:
   - **Method:** POST, with the URL you copied.
   - **Header:** `Authorization` = `Bearer <token>`.
   - **Request Body:** JSON, with `text` = Shortcut Input → Content, and `from` = Shortcut Input → Sender. The sender helps recognise the bank.
4. Repeat steps 2–3 with `credited`.

Pressing ▶ on the automation by hand sends an empty message, which is ignored. To test properly, make a small UPI payment. If iOS ever skips an SMS, add it with **+ → Paste a bank SMS**.

### Statements: past months, or to fill gaps

In Activity, tap **+ → Import a statement**. Anything already captured from SMS or an earlier import is skipped, so overlapping dates are fine.

| Bank | Export | Notes |
|---|---|---|
| ICICI | iMobile → Statement → **XLS** | Read as-is (old binary Excel). The account is detected from the file. |
| Standard Chartered | Online banking → Account transactions → **TXT** or **CSV** | The account is detected from the file. |
| Standard Chartered PDF | `npm run sc-pdf -- statement.pdf` | Converts the PDF on your computer into a CSV you can import. Every row is checked against the running balance. |
| Any bank | **CSV** with Date / Withdrawal / Deposit columns | Pick the account when importing. |

The first import also lets the app learn: it spots your likely salary from repeated credits and asks whether that's it.

## Portfolio from Zerodha Kite (optional, free)

Kite's free **Personal** API lets the app read your holdings: stocks, ETFs, and mutual funds held through Coin. It doesn't need market data; prices come from Yahoo Finance and AMFI, or Kite's last price for Coin funds.

1. At [developers.kite.trade](https://developers.kite.trade), create an app of type **Personal**.
   - **Redirect URL:** `https://<your app>/api/kite/callback`
2. In your own terminal (so the values never appear anywhere else), run:
   ```sh
   npx wrangler secret put KITE_API_KEY -c wrangler.local.toml
   npx wrangler secret put KITE_API_SECRET -c wrangler.local.toml
   ```
3. In the app: **Invest → Sync from Kite**. You log in on Zerodha's own page (password and 2FA never touch the app).
   - Your server reads your holdings with a one-day token, logs that token out, and seals the holdings for your devices only. It keeps nothing.
   - Each sync replaces the previous Kite holdings. Ones you added by hand stay as they are.

The server only ever calls Kite's *read* endpoints, never order placement.

## How the budget works

- **Spending money:** the main income you received **last month** sets this month's budget. A salary paid on the 31st funds the next month; one that arrives late, on the 1st–5th, still counts for that month. Your spending budget is X% of it (30% by default), spread evenly over the days left. Spend less one day and the rest of the month gets a little more.
- **Invest pool:** the rest of that income, plus side income such as freelance (not spent by default). It goes to a fixed mutual-fund amount first, then stocks/ETFs and an emergency fund, by the % you choose. Payments to your broker count as investing; payouts back from it count against the target.
- **Cash:** an ATM withdrawal counts as spending (category Cash) when the money leaves the bank, because few people log every cash purchase. When cash is paid *into* your account, the app asks whose it was:
  - **My own cash:** unspent cash going back, so it lowers your cash spending
  - **A friend's, passed on:** pass-through
  - **Lent / repaid:** lending
  - **Income / gift:** e.g. you were paid in cash
- **Not spending, not income:**
  - transfers between your own accounts
  - **refunds**: money back from a payee you just paid, same amount within 7 days (a failed vending machine, a cancelled order), takes the payment's category, so the two cancel out. Partial refunds are asked about
  - **pass-through**: someone else's money moving through your account, e.g. a friend deposits cash and you send it on by UPI. The app spots money that comes in and goes straight back out (same total, same account, within 3 days) and asks; it never decides alone
  - lending to and repayments from friends
  - investing
  - refunds, dividends and interest
  - cash deposits

## Payees and categories

- **Shops and services:** picked once and remembered, as a *default*. Change a single payment from its details and only that one changes. If a payee turns out to be used for different things, the app asks each time and fills in its best guess.
- **Friends:** marked once. Then each payment asks *what was this for?* "Lending" means they owe you, or you owe them; it isn't spending. A spending category on money *from* a friend (their share of a dinner you paid) reduces that spending.
- **Unnamed payees:** when the bank only says "YES BANK" or shows a masked UPI ID, the app asks per payment and doesn't learn from it.
- **Your own extra rules:** Settings → Payees → Your extra rules, one per line, like `campus canteen|mess => Food`.

## Banks

**Tested with real messages:**
- ICICI: SMS, plus XLS statements
- Standard Chartered: SMS, plus TXT, CSV and PDF statements

**Recognised:** about 45 Indian banks, small-finance banks, payments banks and cards, mainly by SMS sender ID (e.g. `HDFCBK`, `SBIINB`, `KOTAKB`, `CANBNK`):
- HDFC, SBI, Axis, Kotak, IDFC First, Yes, IndusInd, Bank of Baroda, PNB, Punjab & Sind, Canara, Union, Bank of India, Central Bank, Indian Bank, IOB, UCO, IDBI
- Federal, South Indian, Karnataka, Karur Vysya, Tamilnad Mercantile, City Union, Dhanlaxmi, Saraswat, Kerala Gramin, RBL
- AU, Equitas, Ujjivan, Jana, Suryoday, Utkarsh, Bandhan, HSBC, DBS, Citi, India Post, Airtel and Jio Payments Bank, Slice, Jupiter

The parser was checked against the message *shapes* of about 40 of these banks (verbs like "debited", labels like "Dr." / "UPI debit:", masked account styles, credit-card spends). About 98% of those are read correctly. Foreign-currency card spends are deliberately left for you to check.

- **Credit cards:** card spends go to a card account (`HDFC-CARD5555`). Paying the card bill from your bank, directly or through CRED, counts as a transfer, so nothing is counted twice.
- **If a message isn't understood**, it lands in Settings → Unrecognised messages, and nothing is lost. To add support:
  1. Add a line to `BANKS` in `web/parse.js`.
  2. Put an anonymised example into `test/parse.test.mjs`, with fake names, amounts and reference numbers.
  3. Run `npm test`.

## Development

```sh
npm test          # parsers, budget maths, encryption, the .xls reader and every user flow (no browser needed)
npm run dev       # local server with a local database at http://localhost:8787
```

```
web/            the app (served as static files): app.js (screens), parse.js (SMS / statements / categories),
                budget.js (budget maths), crypto.js, xls.js (binary Excel reader), sw.js (offline + notifications)
worker/         the server: worker.js (encrypted vault, sealed SMS inbox, notifications, price proxy), schema.sql
scripts/        setup.mjs (npm run setup)
tools/          sc-pdf-to-csv.mjs (Standard Chartered PDF → CSV)
test/           node:test suites; profile.mjs is an example user setup the tests run against
```

Contributions are welcome, especially SMS and statement formats from other banks (anonymised).

## License

MIT. See [LICENSE](LICENSE).
