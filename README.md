# ExpenSpot

Static personal expense tracker (React + TypeScript), built with a hexagonal architecture.

## Run

```sh
npm install
npm run dev     # http://localhost:5173
npm test
npm run build   # output in dist/, served at /expenspot/
```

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
    out/               Storage, OCR, bank connectors... (driven adapters)
  bootstrap/container.ts  Composition root: wires adapters to ports
```

Rules: `domain` imports nothing; `application` imports only `domain`; adapters
implement ports; only `bootstrap` knows concrete adapters.

### Adding a bank

Implement `BankConnector` in `src/adapters/out/<bank>/` and register it in
`bootstrap/container.ts`. Import, de-duplication, category inheritance and the
"last pulled" state are handled by `BankImportService`.

## Google sign-in

Signed-in users' data lives in a `ExpenSpot` spreadsheet in their own Drive (tabs
`Profile`, `Expenses`, `ReceiptLines`, `ReceiptCorrections`, `BankSync`, `BankTransactions`). There is no backend:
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

## Roadmap

1. Skeleton with local storage ✅
2. Google sign-in + Google Sheets storage ✅
3. Receipt photo + OCR + supermarket parsers
4. Bank API pull ✅ (auto-categorisation to come)
5. Profiles and dashboard
