# MyAppSpot

A place for personal apps. They run in your browser and keep your data in your own Google Drive,
in one spreadsheet per app. There are two so far:

- **[FinanceSpot](#financespot-features):** your expenses, bank accounts, budgets and receipts.
- **[FitSpot](#fitspot-features):** your training, weight and diet.

![MyAppSpot's start page, with an icon for FinanceSpot and one for FitSpot](docs/images/home.png)

MyAppSpot opens on this page; the button with the app's name, at the top of the menu, changes between them.
In *Settings*, below the icons, you choose the language and which apps you use. An app you turn off is hidden
and its spreadsheet is not opened, but its data stays. These settings are the same on all your devices.

**Install it** to open it from its own icon, in its own window:

- **Android:** in Chrome, menu → *Add to Home screen* → *Install*.
- **iPhone and iPad:** in Safari, *Share* → *Add to Home Screen*.
- **Computer:** in Chrome or Edge, the install button in the address bar.

It is the same app and updates itself. You may have to sign in again in the installed one, and on an iPhone it does
not share the data saved in Safari without signing in.

There is no server: you fork it, connect your own Google project, and GitHub Pages hosts it for free.

<sub>All screenshots show the app's built-in sample data.</sub>

## FinanceSpot features

![Overview with spending, income, budgets and charts](docs/images/overview.png)

- **Overview:** spending, income and what you saved, for a month or any range of months, with
  charts, top merchants and the change from the previous period.
- **Bank sync:** pull transactions from comdirect's own API, or from other European banks through
  [Enable Banking](#enable-banking). Pulling again does not add duplicates.
- **Receipt scanning:** photograph a supermarket ticket and Google Gemini reads it line by line.
  Tickets are matched to the card payment at your bank, so a purchase counts once.
- **Shopping:** what you spend on groceries by product, category and store, and the bottle deposit
  (Pfand) you have yet to get back.
- **Automatic categories:** new transactions follow earlier ones with the same text, then your
  rules, then keywords. You can preview a rule's effect on past transactions before applying it.
- **Budgets:** weekly or monthly limits, for one category or for everything, with a warning
  before you reach them.
- **Accounts:** bank accounts and cash. Transfers between your own accounts are not spending, and
  refunds lower it.
- **Investments:** where your average monthly savings (income minus expenses) could lead in 5 to 30 years, at
  three example yearly returns: 2%, 5% and 7%. A portfolio of stocks, bonds and funds is still to come. Money you
  put into savings or investments has its own category, which does not count as spending.
- **Phone and desktop**, in English, Catalan and Spanish.

| Transactions | Shopping |
| --- | --- |
| ![List of transactions with their categories](docs/images/transactions.png) | ![Grocery spending by category](docs/images/shopping.png) |
| **Budgets** | **On a phone** |
| ![Budgets and how much of each is used](docs/images/budgets.png) | <img src="docs/images/phone-transactions.png" alt="Transactions on a phone" width="260"> |

## FitSpot features

- **Routine:** start from a split (Push/Pull/Legs, Upper/Lower, Full body or your own) and choose how often to
  rest. Rest days only go in between the workouts, so the routine is not tied to weekdays. Everything can be edited.
- **Weekly calendar:** what to train each day. On a training day you can rest and
  move the routine by a day, or skip the workout and leave the other days as they are. If you missed one, the app
  asks whether to do it today or skip it.
- **Doing a workout:** one weight per exercise and a button for each set, next to what you did last time.
- **Progress:** a small chart in Training of how the weight of an exercise goes from day to day; choose which one.
- **Health:** your weight over a month, three months, a year or all of it, how fast it changes, and how far
  your goal is. With a body composition scale, also body fat, muscle, water and more. Weights are typed in, or
  imported from Zepp Life's own data export (the CSV file in its `BODY` folder), or pulled from [Zepp Life](#zepp-life) with a button; only new ones are added.
- **Diet:** calories and macros a day to lose, maintain or gain weight, worked out from your latest weight, height, age,
  sex and activity (Mifflin-St Jeor times an activity factor, suggested from your routine), or from your own numbers.
  Add the foods you eat from your own list, change the amounts, and see at once what is left to reach the target.
  **Presets** fill in a whole day in one go: a chicken, a cod and a salmon meal to start from, with rice or pasta, and your own.
- **Offline:** once you have opened the app signed in on a device, FitSpot works there without a connection.
  Changes wait on the device and go to your spreadsheet the next time you are online and signed in. If the
  same thing was changed in two places, the one sent last stays. Signing out removes the copy from the
  device, except an unfinished workout and changes not sent yet.

| Training | Routine |
| --- | --- |
| ![The week's workouts and today's exercises](docs/images/fit-training.png) | ![Editing the workouts and rest days of a routine](docs/images/fit-routine.png) |
| **Health** | **Diet** |
| ![Weight over three months and the goal](docs/images/fit-health.png) | ![Calories and macros left today, and the foods eaten](docs/images/fit-diet.png) |

## Where your data goes

- **Your spreadsheets:** in a `MyAppSpot` folder in your Drive, one per app and one for the settings. An app's
  spreadsheet is only opened when you go to that app, so each works without the others. The app can only see
  Drive files it created itself, not the rest of your Drive.
- **Bank logins:** never saved. comdirect's are asked for at each pull; with Enable Banking you log
  in on your bank's page, and your transactions pass through that provider.
- **Ticket photos:** sent to Google Gemini, only after you agree. They are not kept once read.

### Editing the spreadsheets

Each tab is a table with the names of its columns in the first row. You can correct data by hand; reload the
app afterwards, as it reads a file only when it opens it.

- A new row needs an `id` of its own. Money is in cents: `-1250` is −12.50.
- The app checks every row against a schema: the right columns, numbers, dates and known values. It leaves out
  the rows it cannot use, says which they are and why, and never changes or deletes them.

Each file also has a hidden version number, `version` in `maxispot/bootstrap/files.ts`. Raise it with a change that
an older version of the app would misread. A page or phone that still runs the older one then asks to be reloaded,
and saves nothing to the file. This is checked when a file is opened, not in a page that already has it open.

## Try it

With [Node.js](https://nodejs.org) 22 or later:

```sh
npm install
npm run dev     # http://localhost:5173
```

It opens with sample data and needs no setup.

## Set up your own

Steps 1 to 3 give you the app with your own spreadsheet. Steps 4 and 5 add bank sync and
receipt scanning, and can wait.

### 1. Fork and turn on GitHub Pages

1. Fork this repository and name it `<your-user>.github.io`. With another name, set `base` in
   `vite.config.ts` to `/<name>/`, including upper and lower case, and add it to the addresses below.
2. In your fork, *Settings → Pages → Source*: choose **GitHub Actions**.
3. Open the *Actions* tab and enable workflows, which GitHub turns off in new forks.

Your app will be at `https://<your-user>.github.io/`.

### 2. Google sign-in

In the [Google Cloud Console](https://console.cloud.google.com):

1. Create a project and enable the **Google Sheets API** and the **Google Drive API**. For step 4,
   also enable the **Apps Script API**.
2. Set up the OAuth consent screen (*Google Auth Platform*) as **External** and add yourself as a
   test user.
3. Add the scopes `openid`, `email`, `profile` and `.../auth/drive.file`. For step 4, also add
   `https://www.googleapis.com/auth/script.external_request`.
4. Create an **OAuth client ID** of type *Web application* with these authorised JavaScript
   origins, without a path or final `/`:
   - `https://<your-user>.github.io`
   - `http://localhost:5173`, to run it on your computer

**Who can sign in:** while the consent screen is in *Testing*, only the test users you add, up to
100. They stay on the list, but their approval expires after 7 days; they then approve access again
the next time they sign in. This includes you.

If you publish it (*In production*), anyone with a Google account can sign in, and approvals no longer
expire after 7 days. If Google shows its "unverified app" warning, only 100 new users in total can
join until it has verified your app. For yourself and a few people, *Testing* is simplest.

Each person's data goes to spreadsheets in their own Drive. Their requests to the Google Sheets API
count towards your Cloud project's limits, which are free and enough for a few people.

### 3. Add the client ID and deploy

1. In your fork, *Settings → Secrets and variables → Actions → Variables*, add `GOOGLE_CLIENT_ID`
   with the client ID. It is public, so it is a variable and not a secret.
2. *Actions → Deploy to GitHub Pages → Run workflow*. Later, every push to `main` deploys.
3. Open your app and sign in. Google may warn that the app is not verified: it is your own
   project, so continue.

The first sign-in creates a `MyAppSpot` folder in your Drive with `MyAppSpot - Settings`. `MyAppSpot - Finance`
and `MyAppSpot - Fit` are added the first time you open each app. You can rename or move them, as the app finds
them by a hidden mark, but do not rename their tabs or columns (see [Editing the spreadsheets](#editing-the-spreadsheets)). Google sign-ins last about an hour; after that
the app asks you to reconnect.

**If you used it when there was one `ExpenSpot` spreadsheet:** that file becomes `MyAppSpot - Finance` the next time
you open FinanceSpot, with its data as it was. If you had moved or renamed it, it stays that way. The first time you
open FitSpot, its tabs are copied to `MyAppSpot - Fit` and compared. The old ones stay in the first file as a
backup and are not used any more; delete them when you have checked the new ones. Close MyAppSpot on all your
devices first, because one that still has the old version would go on saving to the old tabs.

### 4. Create the relay (optional)

Some banks refuse requests from a browser, and the Gemini key must stay out of the page. Both go
through a small script in your own Google account, which forwards requests and stores no
transactions or photos.

1. Clone your fork, run `npm install`, and then:

   ```sh
   npm run relay:create
   ```

   It asks you to sign in, with the **same Google account** you use in the app. Then it creates the
   script, uploads the code, deploys it and saves its IDs in `.env.local`. On the way it stops
   twice for things only you can do, with the links: turning on the Apps Script API, and linking
   the script to your Cloud project. If you stop halfway, run it again to go on.
2. In your fork, add the deployment ID it shows as the Actions variable `COMDIRECT_SCRIPT_ID`. All
   the relay's features use it, not only comdirect. Run the deploy workflow again.
3. In the script's *Project Settings → Script properties*, add what you want to use:

   | Feature | Script properties |
   | --- | --- |
   | Receipt scanning | `GEMINI_API_KEY`, see [step 5](#5-turn-on-receipt-scanning-optional) |
   | comdirect (optional) | `COMDIRECT_CLIENT_ID` and `COMDIRECT_CLIENT_SECRET`, to not type them at each pull |
   | Other banks | `ENABLE_BANKING_APP_ID` and `ENABLE_BANKING_PRIVATE_KEY`, see [Enable Banking](#enable-banking) |
   | Weights from Zepp Life | `ZEPP_USER_ID` and `ZEPP_APP_TOKEN`, see [Zepp Life](#zepp-life) |

4. In the app, sign out and in again to grant the new permission.

Later changes to the relay's code can be deployed for you when you push: see
[Deploying the relay](#deploying-the-relay).

<details>
<summary>Creating the relay by hand instead</summary>

1. Create a project at [script.google.com](https://script.google.com) with the **same Google
   account** you use in the app.
2. Replace the contents of `Code.gs` with [`apps-script/Relay.gs`](apps-script/Relay.gs).
3. In *Project Settings*, tick *Show "appsscript.json" manifest file in editor*, then replace that
   file's contents with [`apps-script/appsscript.json`](apps-script/appsscript.json).
4. Also in *Project Settings*, under *Google Cloud Platform (GCP) Project*, change the project to
   the one you made for [Google sign-in](#2-google-sign-in), using its **project number**.
5. *Deploy → New deployment → API Executable*, with access for **only myself**. Copy the
   **deployment ID**.

Then go on with point 2 above. To update the relay from your PC later, also put both IDs in
`.env.local`, as in [Deploying the relay](#deploying-the-relay).

</details>

**If Google refuses to run the relay**, check that you signed in with the account that owns the
script, that the script uses the same Cloud project as the client ID, that the Apps Script API is
enabled there, and that it is deployed as an *API Executable*.

**Only you can use your relay**, also when others can sign in to your app: `access` is `MYSELF` in
`apps-script/appsscript.json`. With `ANYONE`, everyone who can sign in could use it, with your keys
and limits, and their bank logins would pass through your script. Never combine `ANYONE` with a
published consent screen.

### 5. Turn on receipt scanning (optional)

Google's Gemini reads the ticket photos, on its free tier. This needs the relay from step 4.

1. Create an API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. In your Apps Script project, *Project Settings → Script properties*, add it as `GEMINI_API_KEY`.
   Never put it in the GitHub variables or in the code.
3. In the app, sign in, go to *Receipts → Add a ticket* and take or choose a photo. The first time,
   it asks you to agree to send photos to Google, which may use free-tier data to improve its models.

See [Ticket scanning](#ticket-scanning-gemini) for the models used and what happens when a photo
can't be read.

### Running it on your computer

Copy `.env.example` to `.env.local` and fill in what you use:

| Variable | What it is |
| --- | --- |
| `VITE_GOOGLE_CLIENT_ID` | The client ID from step 2 |
| `VITE_COMDIRECT_SCRIPT_ID` | The relay's deployment ID from step 4 |
| `APPS_SCRIPT_ID` | The relay's script ID, only for `npm run relay:deploy` |
| `GEMINI_API_KEY` | Reads tickets without the relay, only in `npm run dev` |

## Bank sync

In *Accounts*, add your bank account and choose its connection, then use *Pull transactions*.

For **comdirect** you need its API access (a `client_id` and `client_secret`). Your Zugangsnummer
and PIN are typed at each pull and never stored, and every login needs a TAN.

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

   On macOS and Linux write `-subj "/CN=ExpenSpot"`, with one slash.

2. Register at <https://enablebanking.com> and add a *production* application. Choose to provide
   your own key and upload `enablebanking-public.crt`, never the `.pem`. The redirect URL is
   your app's address, `https://<your-user>.github.io/`, exactly like that, with the final `/`.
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

### Zepp Life

**Pull from Zepp Life** in *Health* fetches the weigh-ins of your scale. It uses the API of Zepp's own app,
which is not an official one: it can stop working at any time. Importing the export file does not depend on it.
It needs the relay, and the relay only reads weight records.

You need a computer for this, as phone browsers do not show cookies:

1. In Chrome or Edge, open <https://user.huami.com/privacy2/index.html#/>, choose *Export data* and sign in the
   same way as in the Zepp Life app (with Xiaomi, if you use that there). You do not need to export anything;
   do not choose any option that deletes data.
2. Open the developer tools (F12) → *Application* → *Cookies* → the `huami.com` site, and copy the values of
   `userid` and `apptoken`.
3. In the relay's *Script properties*, add them as `ZEPP_USER_ID` and `ZEPP_APP_TOKEN`.
4. Deploy the relay if the live one does not have the Zepp code yet: see [Deploying the relay](#deploying-the-relay).

The token gives access to your whole Zepp account, so keep it only there. It expires after some weeks; the app
then asks for a new one, and you repeat steps 1 to 3. If the pull finds nothing although you have weigh-ins,
your account may be on another server: add its name as `ZEPP_HOST`, such as `api-mifit-us3.zepp.com`.

A weigh-in you delete in FitSpot does not come back with the next pull.

The pull has only been tested with made-up answers so far, so compare the first one with Zepp Life.

**Without the token**, importing the export file works today. These other ways are not built, only looked into:

- **iPhone:** Zepp Life can send weights to Apple Health, and a Shortcut could pass them on to FitSpot.
- **Android:** an extra app could copy weights from Health Connect to Google Sheets. It is not confirmed that
  Zepp Life, unlike the newer Zepp app, writes to Health Connect.
- **Bluetooth, straight from the scale:** not on an iPhone, and it depends on the scale's model.
- **A window in the app to paste the token**, which would save opening the script properties each time.

Mi Fitness's own transfer from Zepp Life is an arrangement between the two companies that this app cannot use.

### Deploying the relay

`npm run relay:create` makes the relay the first time ([step 4](#4-create-the-relay-optional)).
After that it is updated from your PC; no Google login is stored on GitHub.

- `git config core.hooksPath .githooks` turns on the pre-push hook (once per clone), which deploys
  the relay when you push a change to it.
- `npm run relay:deploy` deploys it at any time. It opens the browser to sign in, shows what will
  change on the live script and asks first.

If you created the relay by hand, or on another computer, first turn on the Apps Script API at
<https://script.google.com/home/usersettings>. Then set `APPS_SCRIPT_ID` in `.env.local` (Apps Script →
*Project Settings* → Script ID), next to the deployment ID in `VITE_COMDIRECT_SCRIPT_ID`.

Every deploy asks you to sign in, only for access to Apps Script projects and deployments.
The login is kept in a temporary folder, and when the deploy ends, or fails, the access is
cancelled at Google.

With the hook on, a push to `main` that changes `apps-script/` deploys the relay first;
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
  *Project Settings → Script properties*, add `GEMINI_API_KEY`
  (create one in [Google AI Studio](https://aistudio.google.com/apikey)).
  Scanning needs Google sign-in.
- **Local dev:** put `GEMINI_API_KEY=...` (no `VITE_` prefix) in `.env.local`;
  `npm run dev` proxies `/gemini-dev` to Gemini and adds the key server-side.

**If Google retires these models**, scanning fails with "Gemini refused the request", saying that the
model is not found. Pick a current one from [Google's list](https://ai.google.dev/gemini-api/docs/models) and
add its name (it starts with `gemini-`) as the script property `GEMINI_MODEL`. The relay then uses only
that model, at once and without a new deployment. Remove the property to go back to the app's own choice.
It has no effect in `npm run dev` with a local key.

If a photo can't be read (offline, Gemini busy, quota used up), it is kept in this
browser's IndexedDB and listed on the Receipts page to read later. Waiting photos
can be deleted one by one or all at once, are removed after 30 days and on sign-out,
and at most 20 are kept.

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
- **Transfer:** moved between your own accounts, or into savings and investments (the built-in
  "Savings & investments" category); neither spending nor income.

Money in without a category counts as income.

## Languages

English (the default), Catalan and Spanish; the choice is in the sidebar and is kept
per device. The texts are in the `ui/i18n/` folder of `src/shared`, `src/financespot` and
`src/fitspot`: `en.ts` defines them and the type checker reports anything missing in the
others. To add a language, list it in `src/shared/ui/i18n/i18n.ts` and write its file in
all three.

- Saved data never depends on the language. Built-in category names and "Receipt <store>"
  descriptions are saved in English and translated when shown; a category you rename keeps your name.
- Below the UI, errors a user may see are `AppError`s with a code, which the
  UI translates. Each app has its own (`domain/expenseError.ts`, `domain/fitError.ts`).

## Development

```sh
npm run dev           # sample data, or your own after signing in
npm run dev:sheet     # downloaded copies of your spreadsheets
npm test
npm run build         # output in dist/, served at /
npm run relay:create  # make the relay, the first time
npm run relay:deploy  # update the live relay
npm run banks:update  # refresh the list of banks
```

### Testing with your own data

In Google Sheets, open `MyAppSpot - Finance`, choose *File → Download → Microsoft Excel (.xlsx)* and
save it with that name in the project folder (git ignores it). Do the same with `MyAppSpot - Fit`; one
of them is enough to start. `npm run dev:sheet` then runs the app on those copies. Google sign-in is
off in this mode, so your real spreadsheets are never touched; edits stay in memory and are gone on
reload. Download the files again to get newer data.

## Architecture

```
src/
  financespot/ Expenses, banks, tickets and budgets
  fitspot/     Training, health and diet
  shared/      What both apps use: the UI kit, Google sign-in and Sheets, stores, languages
  maxispot/    What joins them into one site: main.tsx, app switcher, account, settings, files
```

`financespot` and `fitspot` never import each other, and `shared` imports neither; only
`maxispot` knows both. `src/boundaries.test.ts` checks this. Inside, each app has the same layers:

```
domain/              Pure model and rules (Expense, Category... or Routine, WeighIn...)
application/
  ports/in.ts        Use cases offered to the UI (driving ports)
  ports/out.ts       What the app needs from outside (driven ports)
  services/          Use-case implementations, depend only on ports
adapters/            Driven adapters: bank connectors, ticket reading, Zepp Life, device storage...
ui/                  React UI (driving adapter); ExpenseApp.tsx / FitApp.tsx has its menu and pages
bootstrap/           Composition root: wires adapters to ports; stores.ts names what is saved where
```

Rules: `domain` imports only the base error in `shared/domain`; `application` imports only
`domain` and ports; adapters implement ports; only `bootstrap` knows concrete adapters.
What a row of each tab must look like is in each app's `bootstrap/schemas.ts`. The compiler compares it with the
record it is for, so a property added to one and not to the other is an error.
`maxispot/bootstrap/files.ts` knows every spreadsheet, and `useApps.ts` opens an app's own when it is needed.
A new app gets its own file there and an entry in `maxispot/domain/apps.ts`; it is on until someone turns it off.

### Adding a connection

Most banks need no code: they are reached through Enable Banking (see below). For a bank's
own API, implement `BankConnector` in `src/financespot/adapters/<bank>/` and register it in
`src/financespot/bootstrap/createExpenseServices.ts`, then offer it in `connectionsOf`
(`src/financespot/domain/account.ts`). Import, de-duplication, category inheritance and the
"last pulled" state are handled by `BankImportService`.

## License

[MIT](LICENSE): use, change and share it freely, as long as the copyright notice stays. It comes without warranty.
