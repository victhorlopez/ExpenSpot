# ExpenSpot

Static personal expense tracker (React + TypeScript), built with a hexagonal architecture.

## Run

```sh
npm install
npm run dev     # http://localhost:5173
npm run dev:sheet  # same, with your own data from ExpenSpot.xlsx (see below)
npm test
npm run build   # output in dist/, served at /ExpenSpot/
```

### Testing with your own data

In Google Sheets, open the `ExpenSpot` spreadsheet, choose *File → Download →
Microsoft Excel (.xlsx)* and save it as `ExpenSpot.xlsx` in the project folder
(git ignores it). `npm run dev:sheet` then runs the app on that copy. Google
sign-in is off in this mode, so your real spreadsheet is never touched; edits stay
in memory and are gone on reload. Download the file again to get newer data.

## Architecture

```
src/
  domain/              Pure model and rules (Money, Expense, Category, classifier)
  application/
    ports/in.ts        Use cases offered to the UI (driving ports)
    ports/out.ts       What the app needs from outside (driven ports)
    services/          Use-case implementations, depend only on ports
  adapters/
    in/ui/             React UI (driving adapter)
    out/               Storage, Gemini ticket reading, bank connectors... (driven adapters)
  bootstrap/container.ts  Composition root: wires adapters to ports
```

Rules: `domain` imports nothing; `application` imports only `domain`; adapters
implement ports; only `bootstrap` knows concrete adapters.

### Adding a connection

Most banks need no code: they are reached through Enable Banking (see below). For a bank's
own API, implement `BankConnector` in `src/adapters/out/<bank>/` and register it in
`bootstrap/container.ts`, then offer it in `connectionsOf`
(`src/domain/account.ts`). Import, de-duplication, category inheritance and the
"last pulled" state are handled by `BankImportService`.

## Accounts

An account is where transactions are booked: a bank account, or cash. For a bank you search for
it by name and then choose the connection its transactions are pulled with (see "Bank sync"), or
"None" to add them by hand. With the comdirect API you also choose what to pull, the Girokonto
or the Tagesgeld. No login data is stored.

- Pulled transactions get their account automatically; for ones added by hand it is optional.
  Scanned tickets get one when they are matched to a bank booking.
- The last pull and the check for known transactions are kept per account.
- Transactions pulled before accounts existed are linked to the first Girokonto you add for that bank.
- The bank and connection cannot be changed once an account has transactions, also ones added by
  hand. To connect such a bank later, add a new account.
- Do not add the same bank account through two connections: its transactions would count twice.
- An account holding bank transactions cannot be deleted, as a later pull would import them again.

## Categories

Transactions, rules and budgets store only a category's id, so renaming a category
is a single change. Its type decides how the money counts:

- **Spending:** money coming in is a refund and lowers the spending.
- **Income:** money earned.
- **Transfer:** moved between your own accounts; neither spending nor income.

Money in without a category counts as income.

## Languages

English (the default), Catalan and Spanish; the choice is in the sidebar and is kept
per device. The texts are in `src/adapters/in/ui/i18n/`: `en.ts` defines them and the
type checker reports anything missing in the others. To add a language, write its file
and list it in `i18n.ts`.

- Saved data never depends on the language. Built-in category names and "Receipt <store>"
  descriptions are saved in English and translated when shown; a category you rename keeps your name.
- Below the UI, errors a user may see are `AppError`s with a code (`domain/appError.ts`),
  which the UI translates.

## Google sign-in

Signed-in users' data lives in a `ExpenSpot` spreadsheet in their own Drive (tabs
`Profile`, `Accounts`, `Expenses`, `ReceiptLines`, `ReceiptCorrections`, `BankSync`, `BankTransactions`, `BankApprovals`). There is no backend:
the browser talks to Google directly. The `drive.file` scope only lets the app see
files it created. Without a client id the build runs local-only (localStorage).

1. Google Cloud Console → new project → enable **Google Sheets API** and **Google Drive API**.
2. OAuth consent screen: External, add scopes `openid`, `email`, `profile`,
   `.../auth/drive.file`; add yourself as a test user.
3. Credentials → OAuth client ID → *Web application*. Authorised JavaScript origins:
   `http://localhost:5173` and your GitHub Pages origin.
4. Local: copy `.env.example` to `.env.local` and set `VITE_GOOGLE_CLIENT_ID`.
   Pages: repo Settings → Secrets and variables → Actions → *Variables* →
   `GOOGLE_CLIENT_ID`. (A client id is public, not a secret.)

On first sign-in, anything already saved locally is copied into the new sheet.

## Bank sync

ExpenSpot can pull transactions from a bank's API. Banks that block browser
requests (CORS) are reached through a small Apps Script relay in your own Google
account (`apps-script/`), which only forwards requests and stores nothing. Bank
credentials are asked for at each pull and never saved.

To enable it, deploy `apps-script/Relay.gs` as an API executable in the same
Cloud project as the OAuth client, then set its deployment ID as
`VITE_COMDIRECT_SCRIPT_ID` (locally) or the `COMDIRECT_SCRIPT_ID` Actions variable.

Optionally, store your comdirect API `client_id` and `client_secret` in the relay's
*Project Settings → Script properties* as `COMDIRECT_CLIENT_ID` and
`COMDIRECT_CLIENT_SECRET`, then leave those two fields empty in the login form; the
relay fills them in. Your Zugangsnummer and PIN are always typed per pull and never
stored, and every login still needs a TAN.

### Enable Banking

In *Accounts* you pick the bank first and then its connection. comdirect offers its own API
or Enable Banking, every other bank Enable Banking, and all of them "None". Enable Banking
is a licensed provider: you approve access on your bank's page, and pulls then work without a
login until the approval expires (180 days for most banks). Your transactions pass through it.

comdirect does not need it: its own API works without registering anywhere else. Enable Banking
only saves the login at each pull there. For the other banks it is the only automatic connection.

To set it up:

1. Create the key yourself, so that Enable Banking only ever gets its public half. In Git Bash:

   ```sh
   openssl req -x509 -newkey rsa:4096 -noenc -days 3650 -subj "//CN=ExpenSpot" \
     -keyout ~/enablebanking-private.pem -out ~/enablebanking-public.crt
   ```

2. Register at <https://enablebanking.com> and add a *production* application. Choose to provide
   your own key and upload `enablebanking-public.crt`, never the `.pem`. The redirect URL is
   `https://victhorlopez.github.io/ExpenSpot/`, exactly like that.
3. Activate it by linking your own bank accounts there ("restricted mode"). It then works for
   those accounts only. Check their terms for the current conditions of personal use.
4. In the relay's *Script properties*, add the application id as `ENABLE_BANKING_APP_ID` and the
   whole text of `enablebanking-private.pem` as `ENABLE_BANKING_PRIVATE_KEY`. Then delete the file, or
   keep it in your password manager.
5. Deploy the relay if the live one does not have the Enable Banking code yet: `npm run relay:deploy`,
   or push to `main` with the hook on (see "Deploying the relay").
6. Sign in to Google in the app, go to *Accounts → Add account*, search for the bank and choose
   *Enable Banking*. You approve at the bank, come back and pick the account; the first pull follows.

**If it still says "not set up"**, one of these is the reason, whichever bank you chose:

- `ENABLE_BANKING_APP_ID` or `ENABLE_BANKING_PRIVATE_KEY` is missing in the Script properties.
- The live relay is an older version, without the Enable Banking code.
- You are not signed in to Google, or not with the account that owns the relay.
- The app runs with `npm run dev:sheet`, which never uses the relay.

The key itself cannot be limited to reading. The relay is what keeps it read-only: it forwards
only the calls to approve access and to read accounts and transactions, never payments.

This connection was written from their documentation and tested only against a simulator, so
check the first pull of each bank against its own app.

- **Trying it without an account:** `npm run dev`, then open `/?demo=0` without signing in to Google.
  Enable Banking is simulated there, with a page to approve or refuse. Opening
  `/enable-banking-dev/revoke` withdraws all approvals. It is not part of the published app.
- **Bank list:** `npm run banks:update` refreshes `banks.json` from their public list.
- Only accounts and transactions in euros are supported.

### Deploying the relay

The first deployment is made by hand, as above. After that it is updated from your PC;
no Google login is stored on GitHub. Set up once:

1. Turn on the Apps Script API at <https://script.google.com/home/usersettings>.
2. In `.env.local`, set `APPS_SCRIPT_ID` (Apps Script → *Project Settings* → Script ID),
   next to the deployment ID in `VITE_COMDIRECT_SCRIPT_ID`.
3. `npm run relay:deploy`. It opens the browser to sign in, shows what will change on the
   live script and asks first.
4. `git config core.hooksPath .githooks` turns on the pre-push hook (once per clone).

Every deploy asks you to sign in, only for access to Apps Script projects and deployments.
The login is kept in a temporary folder, and when the deploy ends, or fails, the access is
cancelled at Google.

From then on, a push to `main` that changes `apps-script/` deploys the relay first;
other pushes do not ask you to sign in. If
that fails, or the live script was edited online, nothing is pushed; check it with
`npm run relay:deploy`, or push anyway with `git push --no-verify`. Git also runs the hook
for `git push --dry-run`, so that deploys too. Script properties are never touched.

## Ticket scanning (Gemini)

Ticket photos are read by Google's Gemini API (free tier, `gemini-3.5-flash-lite`,
falling back to `gemini-3.5-flash` when busy). Gemini also picks a product category
for each line from the app's list; your own corrections still take priority.
The photo is sent to Google, which may use free-tier data to improve its models;
the app asks for consent before the first scan.

The API key is never in the browser bundle:

- **Production:** the same Apps Script relay calls Gemini. In the script editor,
  *Project Settings → Script properties*, add `GEMINI_API_KEY`.
  Scanning needs Google sign-in.
- **Local dev:** put `GEMINI_API_KEY=...` (no `VITE_` prefix) in `.env.local`;
  `npm run dev` proxies `/gemini-dev` to Gemini and adds the key server-side.

If a photo can't be read (offline, Gemini busy, quota used up), it is kept in this
browser's IndexedDB and listed on the Receipts page to read later. Waiting photos
can be deleted one by one or all at once, are removed after 30 days and on sign-out,
and at most 20 are kept.

## Roadmap

1. Skeleton with local storage ✅
2. Google sign-in + Google Sheets storage ✅
3. Receipt photo + Gemini reading ✅
4. Bank API pull ✅ (comdirect; other banks through Enable Banking, not yet tried with a real account)
5. Profiles and dashboard
