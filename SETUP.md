# Setup guide

This guide sets up the app from the start. You need approximately 30 minutes. Do the steps in sequence.

Steps 1 to 5 are necessary. Steps 6 to 11 are optional.

| Step | What you do | Time |
|---|---|---|
| 1 | Install the tools | 5 min |
| 2 | Make a Cloudflare account | 3 min |
| 3 | Deploy the app | 5 min |
| 4 | Create your vault | 2 min |
| 5 | Install the app on your devices | 3 min |
| 6 | Do the guided setup | 3 min |
| 7 | Turn on Face ID or Touch ID | 1 min |
| 8 | Send bank SMS to the app (iPhone) | 5 min |
| 9 | Turn on notifications | 1 min |
| 10 | Import old bank statements | 5 min |
| 11 | Connect Zerodha Kite | 5 min |

---

## 1. Install the tools

You need these on a Mac, Windows or Linux computer:

| Tool | Version | Download |
|---|---|---|
| Node.js | 20 or later | [nodejs.org/en/download](https://nodejs.org/en/download) |
| git | any | [git-scm.com/downloads](https://git-scm.com/downloads) |

Make sure that the tools work. Open a terminal and type:

```sh
node --version
git --version
```

Each command must show a version number.

## 2. Make a Cloudflare account

The app runs on your own Cloudflare account. The free plan is sufficient.

1. Go to [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) and make an account.
2. Confirm your email address.
3. In the dashboard, go to **Workers & Pages**. If Cloudflare asks you to choose a **workers.dev subdomain**, choose one now. Do not use your real name: the subdomain is part of your app's address.

Reference: [workers.dev subdomain](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/), [Workers free plan limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 database limits](https://developers.cloudflare.com/d1/platform/limits/).

## 3. Deploy the app

In a terminal:

```sh
git clone https://github.com/MarkVI2/hisaabdaar.git
cd hisaabdaar
npm install
npx wrangler login
npm run setup
```

- `npx wrangler login` opens your browser. Click **Allow** to give the tool access to your Cloudflare account. Reference: [Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/general/).
- `npm run setup` creates the database, deploys the app, and shows two values:

```
Your app:    https://hisaabdaar.<your-subdomain>.workers.dev
Setup code:  xxxx-xxxx-xxxx
```

Write down the app address. You need the setup code in step 4.

If you lose the setup code, it is in the file `wrangler.local.toml` in the `hisaabdaar` folder (the line `SETUP_CODE = "…"`). Do not share or commit this file. It is git-ignored.

If you get the message "needs a workers.dev subdomain", do step 2.3. Then run `npm run setup` again. You can run `npm run setup` again safely.

## 4. Create your vault

**Do this immediately after step 3.**

1. Open the app address in Safari (iPhone or Mac) or Chrome.
2. Type the **setup code**.
3. Type a **passphrase** two times. Use 12 characters or more. Four random words are a good passphrase.
4. Tap **Create my vault**.
5. The app shows your **recovery phrase**: 14 words. Write them on paper, in order. Keep the paper in a safe place. Then tap **I've written them down**.

If you forget your passphrase, tap **Forgot your passphrase?** on the unlock screen. Type the 14 words and a new passphrase.

After 3 wrong passphrases, you must wait 15 minutes. The recovery phrase still works during the wait.

> **Warning:** Anyone with your recovery phrase can open your data. Do not photograph it or keep it on the same device. If you lose both your passphrase and your recovery phrase, you lose your data.

If your vault is older than the recovery phrase, make one now: unlock with your passphrase, then go to **Settings → Data & security → Recovery phrase**.

## 5. Install the app on your devices

The app works best when it is installed. On iPhone, the app must be installed to get notifications.

**iPhone or iPad**

1. Open the app address in **Safari**.
2. Tap **Share** (or **⋯** → **Share**), then tap **Add to Home Screen**.
3. Make sure that **Open as Web App** is on. Tap **Add**.
4. From now on, open the app from the Home Screen icon.

Reference: [Apple: add a website to the Home Screen](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios).

**Mac**

1. Open the app address in **Safari**.
2. Click **File** → **Add to Dock**, then click **Add**.

Reference: [Apple: use Safari web apps on Mac](https://support.apple.com/en-us/104996).

**Other computers:** in Chrome or Edge, click the **Install** icon in the address bar.

On each new device, unlock with your passphrase.

## 6. Do the guided setup

The app shows a guided setup with 5 steps after the first unlock:

1. **Welcome**
2. **Your income**: the name of your main income (salary, stipend…) and of your side income.
3. **Your budget rule**: the percentage of last month's income that you can spend. The app invests the remainder.
4. **SIP reminder**: the day, amount and bank account of your monthly SIP. The app tells you the day before if that account does not have sufficient money.
5. **Getting transactions in**: the three methods (bank SMS, statements, by hand).

You can skip a step. You can change all of these values later in **Settings**.

## 7. Turn on Face ID or Touch ID (optional)

Do this on each device. The setting does not sync.

1. Make sure that you unlocked the app with your passphrase on this device.
2. Go to **Settings → Data & security → Face ID** (on a Mac: **Touch ID**).
3. Tap **Turn on**. Confirm with your face or finger.
4. If the app shows **Finish**, tap it and confirm one more time.

Your passphrase continues to work. In the same section, you can set **Auto-lock** (1 min, 5 min, 15 min, 1 hour or never; 5 min by default).

This needs iOS 18 or later, Safari 18 or later on Mac, or a current version of Chrome.

To remove it: tap **Turn off**. Then delete the passkey named "Hisaabdaar" (or "Hisaab" or "Finance", if you set it up before the app was renamed) in the **Passwords** app.

## 8. Send bank SMS to the app (iPhone, optional)

An iPhone Shortcut sends each bank SMS to your app when it arrives. You make two automations: one for `debited` and one for `credited`.

**Get the values**

1. In the app, go to **Settings → Bank SMS**.
2. Tap **Copy URL**. Paste it into Notes for the moment.
3. Tap **Copy token**. Paste it into Notes too.

**Make the first automation**

1. Open the **Shortcuts** app. Tap **Automation** → **+** (or **New Automation**).
2. Select **Message**.
3. In **Message Contains**, type `debited`.
4. Select **Run Immediately**. Turn off **Notify When Run**. Tap **Next**.
5. Tap **New Blank Automation**. Add the action **Get Contents of URL**.
6. Set the URL to the URL that you copied.
7. Tap **▸** next to the URL to show more options, and set them:
   - **Method:** `POST`
   - **Headers:** add one header. Key: `Authorization`. Value: `Bearer ` (with a space), then the token.
   - **Request Body:** `JSON`. Add two **Text** fields:
     - `text` = **Shortcut Input** → **Content**
     - `from` = **Shortcut Input** → **Sender**
8. Tap **Done**.

**Make the second automation:** do the same steps again, but type `credited` in step 3.

**Test:** wait for the next bank SMS, or send a small UPI payment. The payment shows in **Activity**.

Reference: [Apple: create a personal automation](https://support.apple.com/guide/shortcuts/create-a-new-personal-automation-apdfbdbd7123/ios), [Apple: message triggers](https://support.apple.com/guide/shortcuts/apdd711f9dff/ios).

**If it does not work**

- A bank SMS that the app cannot read goes to **Settings → Unrecognised messages**.
- You can add a missed SMS by hand: **Activity → + → Paste a bank SMS**.
- If you think that someone else has your token: **Settings → Bank SMS → Replace it**. Then paste the new token into both automations.

## 9. Turn on notifications (optional)

The app tells you when a payment needs a category, and the day before your SIP if the account does not have sufficient money. Notifications contain no amounts or names.

1. On iPhone, open the app from the **Home Screen** icon (step 5). Notifications do not work in a Safari tab.
2. Go to **Settings → Notifications** and tap **Turn on**. Allow notifications.
3. Tap **Send a test** to make sure that they work.

Do this on each device. If you blocked notifications, allow them again in iPhone **Settings → Notifications → Hisaabdaar**.

Reference: [WebKit: Web Push for web apps on iOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).

## 10. Import old bank statements (optional)

The SMS automation sends only new payments. To add old months, import a statement: **Activity → + → Import a statement**. The app does not add the same transaction two times, so you can import overlapping months.

| Bank | What to download |
|---|---|
| ICICI | iMobile app → Statement → **XLS** |
| Standard Chartered | Online banking → Account transactions → download as **TXT** or **CSV** |
| Standard Chartered (PDF only) | Convert it on your computer first (see below) |
| Other banks | A **CSV** file with Date, Withdrawal and Deposit columns |

**Standard Chartered PDF:** the converter uses `mutool` from [MuPDF](https://mupdf.com/). On a Mac with [Homebrew](https://brew.sh): `brew install mupdf-tools`. Then in the `hisaabdaar` folder:

```sh
npm run sc-pdf -- ~/Downloads/statement.pdf
```

This writes `statement.csv` next to the PDF. Import that file. The PDF stays on your computer.

## 11. Connect Zerodha Kite (optional)

The free Kite **Personal** API lets the app read your stock and mutual fund holdings. The app never places orders.

1. Go to [developers.kite.trade/signup](https://developers.kite.trade/signup) and log in with your Zerodha account. Help: [Zerodha: how to sign up for Kite Connect](https://support.zerodha.com/category/trading-and-markets/kite-api/articles/how-do-i-sign-up-for-kite-connect).
2. Go to **My Apps → Create New App**. Select the **Personal** (free) type.
3. Fill in the form:
   - **Zerodha Client ID:** your Zerodha user ID.
   - **Redirect URL:** your app address + `/api/kite/callback`, for example `https://hisaabdaar.<your-subdomain>.workers.dev/api/kite/callback`.
4. Save. Copy the **API key** and the **API secret**.
5. In the `hisaabdaar` folder, run these two commands. Paste each value when the command asks for it:

   ```sh
   npx wrangler secret put KITE_API_KEY -c wrangler.local.toml
   npx wrangler secret put KITE_API_SECRET -c wrangler.local.toml
   ```

6. In the app, go to **Invest → Sync from Kite**. Log in on the Zerodha page. The app shows how many holdings it synced.

Do step 6 again when you want new holdings. Your server reads the holdings one time, encrypts them for your devices, and logs out of Kite.

Reference: [Zerodha: free personal APIs](https://zerodha.com/z-connect/updates/free-personal-apis-from-kite-connect).

**Holdings that are not on Kite:** go to **Invest → Add holding**. For a stock, use the NSE symbol + `.NS` (for example `NIFTYBEES.NS`). For a mutual fund, use the AMFI scheme code. Find the code at [mfapi.in](https://www.mfapi.in/). Type the **total amount invested**, not the price for each unit.

---

## Keep the app safe

- **Backups:** **Settings → Data & security → Download backup** makes an encrypted file. Only your passphrase can open it. Do this each month.
- **Lost phone:** your data is encrypted with your passphrase. On a new device, open the app address and unlock with your passphrase.
- **Old device:** **Settings → Data & security → Forget this device** removes all app data from that device.

## Update the app

In the `hisaabdaar` folder:

```sh
git pull
npm install
npm test
npm run deploy
```

Then close and open the app on your devices.

## Problems

| Problem | What to do |
|---|---|
| `npm run setup` says "Not logged in" | Run `npx wrangler login`, then `npm run setup` again. |
| `npm run setup` says "needs a workers.dev subdomain" | Do step 2.3, then run `npm run setup` again. |
| "Wrong setup code" | Copy the code from `wrangler.local.toml` (line `SETUP_CODE`). |
| "Wrong passphrase" | Type it again. Passphrases are case-sensitive. Nobody can reset it. |
| No payments arrive from SMS | Check both automations (step 8). Check **Settings → Unrecognised messages**. |
| No notifications on iPhone | Open the app from the Home Screen icon, not from Safari (step 9). |
| Kite: "Kite isn't set up on this server yet" | Do step 11.5. |
| Kite: "That sync link expired" | Tap **Sync from Kite** again and log in within 10 minutes. |
| The app looks old after an update | Close the app fully and open it again. |
