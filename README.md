# JARVIS the Helper

A mobile web app (PWA) that helps you keep on top of household chores: a grocery list, appointments,
tasks and a medicine cabinet, with a summary of today on the Home screen.

This repository is a template: you can run your own copy on your own GitHub and Cloudflare accounts.

## Launch your own copy (students start here)

It takes about 20 minutes. You need two free accounts, [GitHub](https://github.com) and
[Cloudflare](https://dash.cloudflare.com/sign-up). **You do not need to edit any files, create an API
token or set up a database yourself.**

Do steps 1 to 3, then choose **Option A** (GitHub Copilot guides you) or **Option B** (by hand).

### Step 1: Make your own repository

1. At the top of this repository on GitHub, click **Use this template** → **Create a new repository**.
   (If there is no such button, click **Fork**.)
2. Give it a name and click **Create repository**.

✅ The page address now starts with **your** GitHub username.

### Step 2: Set up Cloudflare

1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up).
2. Open the email from Cloudflare and **click the link to confirm your address**. Deploying fails without this.
3. In the dashboard, click **Workers & Pages**. If it asks for a `workers.dev` subdomain, choose one.
   It becomes part of your app's address.

### Step 3: Open a Codespace

In **your** repository, click **Code** → **Codespaces** → **Create codespace on main**. Wait until
the editor and its terminal appear.

### Option A: Let GitHub Copilot do it (recommended)

1. Open **Copilot Chat** (the chat icon at the top of the editor) and choose **Agent** mode.
2. Type `/deploy-to-cloudflare` and press Enter.
3. When Copilot asks to run a command, read it and click **Allow**.
4. Follow what it tells you. It stops when you need to click something in your browser.

Copilot follows [the deploy skill](.github/skills/deploy-to-cloudflare/SKILL.md). If `/deploy-to-cloudflare`
is not offered, type: *"Read .github/skills/deploy-to-cloudflare/SKILL.md and follow it."*

### Option B: Do it yourself

#### Step 4: Sign in to Cloudflare

In the Codespace terminal, run:

```sh
npm install
npx wrangler login --device --browser=false
```

Open the web address it shows, enter the code, and click **Allow**. You have 5 minutes.

✅ The terminal says `Successfully logged in`.

#### Step 5: Deploy

```sh
npm run deploy
```

This creates your database and its tables, creates a secret called `PIN_PEPPER`, and publishes the app.

✅ Near the end you see your address, like `https://jarvis-the-helper.your-subdomain.workers.dev`.
Open it and create an account. A brand-new address can take a few minutes to start working.

#### Step 6: Deploy automatically when you push

**A. Connect your repository** (in the Cloudflare dashboard)

1. Go to **Workers & Pages** → **jarvis-the-helper** → **Settings** → **Build** → **Connect**.
2. Choose GitHub, allow Cloudflare to see your repository, and select it.
3. Use these settings, then save:

| Setting | Value |
| --- | --- |
| Git branch | `main` |
| Build command | leave empty |
| **Deploy command** | **`npm run deploy`** (replace `npx wrangler deploy`; note it is `npm`, not `npx`) |
| Root directory | `/` |
| Builds for non-production branches | off |

You do not need to add any build variables or secrets.

**B. Let the build use your database** (without this, builds fail)

1. On the same **Build** settings, note the name of the **API token**.
2. Click your profile icon → **My Profile** → **API Tokens**.
3. Find that token, click **⋯** → **Edit**.
4. Under **Permissions**, click **+ Add more** and choose **Account** → **D1** → **Edit**.
5. Click **Continue to summary** → **Update token**.

#### Step 7: Check it works

1. In `public/styles.css`, change the colour after `--primary:` to `#6a1b9a` and save.
2. In the terminal, run:

```sh
git add public/styles.css
git commit -m "Change the button colour"
git push
```

3. In Cloudflare, open **jarvis-the-helper** → **Deployments** → **View build history**.

✅ The newest build succeeds, and after reloading your app the buttons are purple.

### If something goes wrong

To see why a build failed, open it in **View build history** and read the last lines of its log.
You can also paste those lines into Copilot Chat.

| What you see | What to do |
| --- | --- |
| `You are not signed in`, or `set a CLOUDFLARE_API_TOKEN` | Do Step 4 again. You do not need a token. |
| `verify your email` | Click the link in Cloudflare's email, then deploy again. |
| `workers.dev subdomain` | Choose one in **Workers & Pages**, then deploy again. |
| The sign-in code expired | Run `npx wrangler login --device --browser=false` again. |
| `More than one account` | Run `export CLOUDFLARE_ACCOUNT_ID=your-account-id` (shown in **Workers & Pages**), then deploy again. |
| `could not determine executable to run` | The deploy command says `npx run deploy`. Change it to `npm run deploy`. |
| `Authentication error` or `not authorized` in a build | Do Step 6B, on the token named in your build settings. |
| `required secrets have not been set` | The deploy command is not `npm run deploy`. |
| The Worker name does not match | Connect the repository to the Worker named `jarvis-the-helper`. |
| `requires at least Node.js` | Use a Codespace. In a build, remove any `NODE_VERSION` build variable. |

If automatic builds still fail, `npm run deploy` in your Codespace always updates your app by hand.

### About `PIN_PEPPER`

It is a secret that every PIN is checked against. `npm run deploy` creates it once and then leaves it
alone. **Do not change or delete it**, or nobody can log in. If it is lost after accounts exist, the
deploy stops and says so. You can set a new one with
`openssl rand -hex 32 | npx wrangler secret put PIN_PEPPER`, but existing PINs will no longer work.

### When you are finished

`npx wrangler logout` removes the Codespace's access to your Cloudflare account.

To delete your app and **all its data**:

```sh
npx wrangler delete
npx wrangler d1 delete jarvis-home
```

## Install it on your phone

- **Android (Chrome):** open your app's address, then menu ⋮ → **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** open your app's address, then **Share** → **Add to Home Screen**.

A forgotten PIN cannot be recovered: there is no email or phone number to reset it with.

## How it is built

| Part | What it is |
| --- | --- |
| `src/` | The Cloudflare Worker: accounts, API routing and shared helpers |
| `public/` | The app itself (plain HTML, CSS and JavaScript), served as Static Assets |
| `public/features/` | One folder per feature, plus `config.js`, the list of enabled features |
| `migrations/` | SQL files that create the D1 database tables |
| `scripts/deploy.js` | What `npm run deploy` does |
| `tests/` | Playwright tests |

## Set up for development

You need Node.js 22.19 or newer (a Codespace has it).

```sh
npm install
npx playwright install --with-deps chromium webkit
npm run dev        # http://localhost:8787
```

`npm run dev` creates `.dev.vars` (a random local `PIN_PEPPER`, never committed) and applies the
database migrations to a local copy. Restart it after adding a migration.

## Testing

```sh
npm test                                                             # against a local copy
LIVE_URL=https://jarvis-the-helper.your-subdomain.workers.dev npm run test:live   # against your live app
```

The live tests run on Android and iPhone profiles. They only create accounts named `test_<timestamp>`
and delete them afterwards. Screenshots of every screen are saved in `screenshots/`. The per-IP rate
limits are only tested locally, because testing them live would block your own connection. The site
allows 30 registrations per hour and 30 failed log-ins per 15 minutes from one address, so **leave an
hour between full live runs**, or they may fail with "Too many attempts". Server-only tests (tagged
`@api`) run on the Android profile only.

## Changing features

Each feature is a folder in `public/features/` with three files:

- `screen.js`: its screen, plus the label and icon for the bottom button
- `card.js`: its summary card on the Home screen
- `routes.js`: its API (runs on the server and is never sent to the phone)

The file `public/features/config.js` lists the features that are switched on. The bottom buttons, the
API and the Home cards are all built from that list, in that order.

### Disable a feature

Delete its name from the list in `config.js`, then commit and push. It disappears from the app.
**Nothing is deleted from the database**: put the name back and the data is there again.

### Add a feature

1. Copy the `tasks` folder to a new folder, for example `public/features/bills/`, and change the three
   files to suit. In `routes.js`, name your new table and list its fields.
2. Add a new SQL file in `migrations/` with the next number, for example `0006_bills.sql`. Copy
   `0004_tasks.sql`, and keep the `user_id ... ON DELETE CASCADE` line so that deleting an account also
   deletes this data.
3. Add `'bills'` to the list in `config.js`.
4. Run `npm run dev`, try it, then commit and push.

The bottom bar has room for Home and about five or six features.

### Remove a feature

Delete its name from `config.js` and delete its folder. Leave its file in `migrations/` and its data
in the database.

After adding, removing or disabling a feature, update the tests that expect the four current ones.

### Database rules

Migrations only ever add things. Never edit a migration that has been deployed, and never write one
that drops or empties a table. To change something, add a new numbered file.

## Security in brief

- PINs are stored only as HMAC-SHA-256 hashes with a per-user salt and the `PIN_PEPPER` secret.
- Five wrong PINs lock an account for 15 minutes; each IP address is also rate limited.
- Sessions are random tokens in `HttpOnly`, `Secure`, `SameSite=Strict` cookies, lasting 30 days.
- Every database query is limited to the signed-in user.
- A 4-digit PIN is short. Do not store anything here that would be harmful if someone guessed it.

