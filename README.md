# Finance

**Private, self-hosted personal finance management app for Indians.**

My money was being drained and I had no idea what exactly was hogging my finances. After a lot of research, I never found an app tailored to my needs. So one evening I got bored and, with the power of Claude, built one: private, self-hosted, encrypted, and accessible by nobody but me. It tracks all of my finances: investments, income and expenses. On top of that, based on the rules I set, it calculates how much I am allowed to spend per day and per month.

To solve my original problem, I asked Claude to build a tagging system that reads each transaction and automatically tags what kind of expense it was.

There is a learning curve, but I have tried to make sure you can start tracking your finances within 30 minutes of self-hosting the app.

Oh, and if you have recurring payments, it reminds you to keep enough balance in your savings account. (Mostly savings accounts, since I am a student with no credit with the banking moguls yet.)

## Features

- **Daily allowance.** You spend a percentage of the income that you received last month. You invest the remainder.
- **Transactions.** An iPhone Shortcut sends each bank SMS to the app. You can also import statements, paste an SMS, or add cash.
- **Categories.** The app knows common Indian merchants. It remembers the category that you give a payee. For friends, it asks about each payment.
- **Special cases.** The app identifies self-transfers, lending, refunds, cash, and money that passes through your account for another person.
- **Investments.** The app syncs holdings from Zerodha Kite. Prices come from Yahoo Finance and AMFI.
- **Notifications.** The app tells you when a payment needs a category. It also tells you when your SIP account does not have sufficient money.

## Data protection

- The app makes a key from your passphrase (PBKDF2, then AES-256-GCM). The key stays on your devices.
- Your server keeps only encrypted data. It cannot read your transactions.
- Your server seals each SMS for your devices when it receives the SMS.
- Notifications contain no amounts and no names.
- The app locks after 5 minutes without a tap (Settings → Data & security → Auto-lock). When it is locked, the device keeps only encrypted data.
- You can unlock with Face ID, Touch ID or Windows Hello instead of the passphrase. A passkey on the device protects the key. This needs a browser with the WebAuthn PRF extension (iOS 18 or later, Safari 18 or later, current Chrome).
- Only this app's own scripts run on its pages (Content Security Policy), and no other site can frame it.
- If your Bank SMS token leaks, replace it in Settings → Bank SMS. The old token stops working immediately. A leaked token can add at most 500 messages before the app collects them.
- **You cannot reset the passphrase.** If you forget it, you lose your data. Download a backup from Settings → Data & security.

## Install

**New here? Follow the step-by-step [setup guide](SETUP.md).** It includes all the links. The summary is below.

You need Node.js 20 or later, git, and a free Cloudflare account.

```sh
git clone <this repository> finance && cd finance
npm install
npx wrangler login
npm run setup
```

`npm run setup` creates the database, deploys the app, and shows a **setup code**.

1. Open the app address immediately. Create your vault with the setup code and a passphrase.
2. On iPhone, open the address in Safari. Tap Share → **Add to Home Screen**. Use the app from the Home Screen.
3. On Mac, open the address in Safari. Click File → **Add to Dock**.
4. Complete the guided setup.

If Cloudflare asks for a workers.dev subdomain, add one in the Cloudflare dashboard. Then run `npm run setup` again.

To update: `git pull && npm test && npm run deploy`.

## Face ID, Touch ID and Windows Hello

The app can unlock with a passkey instead of the passphrase. The passkey stays on the device. The app's key is encrypted until Face ID, Touch ID or Windows Hello succeeds.

1. Unlock one time with your passphrase on the device.
2. Go to Settings → Data & security → **Face ID** (on a Mac: **Touch ID**) → **Turn on**.
3. If the app shows **Finish**, tap it and confirm one more time. Some browsers ask two times.

- Do these steps on each device. The setting does not sync.
- Your passphrase always works too.
- **Turn off** removes the unlock from the app. The passkey named "Finance" stays in your passwords. Delete it in the Passwords app (or your browser's password manager).
- **Forget this device** removes all app data and the passkey unlock from the device.

## Bank SMS (iPhone Shortcut)

1. In the app, go to Settings → Bank SMS. Copy the URL and the token.
2. In Shortcuts, go to Automation → **+** → Message.
3. Set **Message Contains** to `debited`. Select **Run Immediately**. Turn off **Notify When Run**.
4. Add the action **Get Contents of URL**:
   - Method: POST, to the URL.
   - Header: `Authorization` = `Bearer <token>`.
   - Request Body: JSON. Set `text` to Shortcut Input → Content. Set `from` to Shortcut Input → Sender.
5. Do steps 2 to 4 again with `credited`.

If the app does not receive an SMS, add it with **+** → Paste a bank SMS.

## Statements

Go to Activity → **+** → Import a statement. The app does not add a transaction two times.

| Bank | File |
|---|---|
| ICICI | iMobile → Statement → XLS |
| Standard Chartered | Account transactions → TXT or CSV |
| Standard Chartered (PDF) | Run `npm run sc-pdf -- statement.pdf`. Then import the CSV. |
| Other banks | CSV with Date, Withdrawal and Deposit columns |

## Zerodha Kite

The free Kite **Personal** API gives your holdings to the app.

1. At [developers.kite.trade](https://developers.kite.trade), create an app of type **Personal**.
2. Set the redirect URL to `https://<your app>/api/kite/callback`.
3. In your terminal, run these commands. Paste the values when the commands ask for them.
   ```sh
   npx wrangler secret put KITE_API_KEY -c wrangler.local.toml
   npx wrangler secret put KITE_API_SECRET -c wrangler.local.toml
   ```
4. In the app, go to Invest → **Sync from Kite**. Log in on the Zerodha page.

The server reads your holdings, then logs out the token. It does not keep your holdings. It does not use order functions.

## Budget rules

- Your main income from last month sets this month's budget. Income that arrives on day 1 to 5 counts for that month.
- You can spend a percentage of that income (30% by default). The app divides the remainder of the budget by the days left in the month.
- The invest pool is the rest of your main income plus all side income. A fixed amount goes to mutual funds first. Then a percentage goes to stocks. The remainder goes to an emergency fund.
- These items are not spending and not income:
  - self-transfers
  - lending
  - pass-through money
  - investments
  - refunds
  - dividends and interest
- A cash withdrawal is spending. When you deposit your own cash, it decreases your cash spending.

## Banks

- **Tested with real messages:** ICICI and Standard Chartered.
- **Known by SMS sender ID:** approximately 45 other Indian banks, cards and wallets.
- **Unknown messages:** the app keeps them in Settings → Unrecognised messages.
- **To add a bank:** add a line to `BANKS` in `web/parse.js`. Add an example with fake data to `test/parse.test.mjs`. Run `npm test`.

## Development

```sh
npm test        # all tests, no browser necessary
npm run dev     # local server at http://localhost:8787
```

| Folder | Contents |
|---|---|
| `web/` | The app: screens, parsers, budget calculations, encryption |
| `worker/` | The server and the database schema |
| `scripts/` | `npm run setup` |
| `tools/` | Standard Chartered PDF converter |
| `test/` | Tests. `profile.mjs` is an example user setup. |

## Contributions

I maintain this repository for my own use only. I do not accept feature requests or pull requests. If you want to change the app, fork the repository and make the changes in your fork.

## License

MIT. Refer to [LICENSE](LICENSE).
