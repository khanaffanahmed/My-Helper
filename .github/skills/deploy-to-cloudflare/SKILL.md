---
name: deploy-to-cloudflare
description: Launch this app (JARVIS the Helper) on the user's own Cloudflare account, step by step, and turn on automatic deployment from their GitHub repository. Use when asked to deploy, launch, publish or host the app, to set up Workers Builds, or when a Cloudflare deploy or build fails.
---

# Deploy JARVIS the Helper to Cloudflare

You are helping a student put **their own copy** of this app online, probably for the first time.
Do the steps in order. Run every command yourself. Stop only where a step says **ASK THE STUDENT**.
Explain each step in one or two plain sentences, and confirm each check passed before moving on.

The student does not need to edit any file, create any API token, or create the database by hand.

## Rules

- Never ask for a password or API token in the chat, and never print secrets.
- Never change app code, `wrangler.jsonc` or a migration to make a deploy work.
- Never add a `database_id` to `wrangler.jsonc`: the database is found by name in the student's account.
- Never set, change or delete `PIN_PEPPER`. `npm run deploy` creates it once.
- Never run `wrangler delete` or `wrangler d1 delete` unless the student asks to remove their app.
- Never use wrangler's `--temporary` option.
- Deploy only with `npm run deploy`, never `npx wrangler deploy`.

## Step 0: Check where you are

```sh
node -v
gh repo view --json nameWithOwner,viewerPermission
```

- Node must be **22.19 or newer**. A Codespace already has this.
- `viewerPermission` must be `ADMIN` or `WRITE`. If not, they opened someone else's repository.
  **ASK THE STUDENT** to click **Use this template** → **Create a new repository**, then open a
  Codespace in their new repository. Stop here until they do.

## Step 1: Cloudflare account

**ASK THE STUDENT** to confirm all three, and give them these steps if not:

1. They have a Cloudflare account ([sign up](https://dash.cloudflare.com/sign-up), free).
2. They clicked the link in Cloudflare's email to **confirm their email address**.
3. In the dashboard they opened **Workers & Pages** and, if asked, chose a `workers.dev` subdomain.

## Step 2: Install

```sh
npm install
```

It must end without `npm error`. Warnings are fine.

## Step 3: Sign in

```sh
npx wrangler whoami
```

If it shows their email address, ask them to confirm it is the right account, then go to Step 4.

Otherwise run this in a terminal you can read while it is still running (it waits for the student):

```sh
npx wrangler login --device --browser=false
```

It prints a web address and a short code. **ASK THE STUDENT**, quoting both exactly:

1. Open the address.
2. Enter the code.
3. Sign in if asked, then click **Allow**.

The code lasts 5 minutes. Wait for `Successfully logged in`, then run `npx wrangler whoami` to confirm.
If the code expired, run the login command again.

If `whoami` lists more than one account, ask which one, then use
`export CLOUDFLARE_ACCOUNT_ID=<its id>` in the same terminal as Step 4.

## Step 4: Deploy

```sh
npm run deploy
```

This takes a minute or two. It creates the database (first time only), applies migrations, creates
`PIN_PEPPER` (first time only) and publishes the app.

- If it asks to register a `workers.dev` subdomain, ask the student what name they want.
- **Success** looks like a line with `https://jarvis-the-helper.<subdomain>.workers.dev` followed by
  `Current Version ID`. Save that address; it is referred to below as `APP_URL`.
- **Failure** ends with `Deploy stopped`. Read the lines above it and use the table at the bottom.
  It is safe to run `npm run deploy` again after fixing the problem.

## Step 5: Check the app is up

```sh
curl -s APP_URL/api/account
```

It must print `{"user":null}`. A brand-new `workers.dev` address can take a few minutes to start
working, so if it fails, retry every 30 seconds for up to 5 minutes before treating it as an error.

Give the student the address and tell them:

- Open it and create an account with a username and a 4-digit PIN. A forgotten PIN cannot be recovered.
- Android (Chrome): menu ⋮ → **Install app**. iPhone (Safari): **Share** → **Add to Home Screen**.

## Step 6: Turn on automatic deployment

Only the student can do this, in the Cloudflare dashboard. **ASK THE STUDENT** to follow these steps.
Give them all of them, exactly, and wait until they say they are done.

**A. Connect the repository**

1. Open [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **jarvis-the-helper**.
2. Open **Settings**, find **Build**, and click **Connect**.
3. Choose GitHub, allow Cloudflare to access the repository if asked, and select their repository.
4. Set these values, then save:
   - Git branch: `main`
   - Build command: **empty**
   - Deploy command: **`npm run deploy`** (replace the suggested `npx wrangler deploy`;
     it is `npm`, not `npx`)
   - Root directory: `/`
   - Builds for non-production branches: **off**

**B. Allow the build to use the database** (without this the build fails)

1. On the same Build settings, note the name of the **API token**.
2. Click the profile icon (top right) → **My Profile** → **API Tokens**.
3. Find that token → **⋯** → **Edit**.
4. Under **Permissions**, click **+ Add more**: **Account** → **D1** → **Edit**.
5. **Continue to summary** → **Update token**.

No build variables or secrets are needed. If a build already failed before B was done, that is expected.

## Step 7: Prove that a push deploys

**ASK THE STUDENT** whether you may make a small visible change and push it, for example a new button
colour. If they agree:

1. Change the value of `--primary` in `public/styles.css` to another dark colour such as `#6a1b9a`.
2. Commit and push:

   ```sh
   git add public/styles.css
   git commit -m "Change the button colour"
   git push
   ```

3. Check the build every 30 seconds until it is `completed` (usually 1 to 3 minutes):

   ```sh
   gh api "repos/{owner}/{repo}/commits/$(git rev-parse HEAD)/check-runs" --jq '.check_runs[] | "\(.name): \(.status) \(.conclusion)"'
   ```

4. On `success`, confirm with `curl -s APP_URL/styles.css | grep -- "--primary:"`, then ask the student
   to reload the app.

If no check appears after 3 minutes, the repository is not connected: repeat Step 6A.

## If something fails

For a failed **build**, you cannot read its log yourself. **ASK THE STUDENT** to open
**Workers & Pages** → **jarvis-the-helper** → **Deployments** → **View build history**, open the failed
build and paste its last 20 lines.

| Message | Cause and fix |
| --- | --- |
| `You are not signed in`, or `set a CLOUDFLARE_API_TOKEN` | Do Step 3. Do not create a token. |
| `verify your email` (code 10034) | They must click the link in Cloudflare's email, then deploy again. |
| `workers.dev subdomain` (code 10063) | Choose one in **Workers & Pages**, then deploy again. |
| `More than one account` | `export CLOUDFLARE_ACCOUNT_ID=<id>`, then deploy again. |
| `could not determine executable to run` | Deploy command is `npx run deploy`. It must be `npm run deploy`. |
| `Authentication error` or `not authorized` in a build | Do Step 6B. Check it is the token named in the build settings. |
| `required secrets have not been set` | The deploy command is not `npm run deploy`. |
| `name ... must match the name of your Worker` | The Worker must be called `jarvis-the-helper`. Connect the repository to that Worker. |
| `requires at least Node.js` | Use a Codespace. In a build, remove any `NODE_VERSION` build variable. |
| `PIN_PEPPER is missing but accounts already exist` | Stop. Explain the "About PIN_PEPPER" section of the README and let them decide. |

If the build still fails after these, run `npm run deploy` in the Codespace so their app is up to date,
and tell them automatic deployment is not working yet. Never say it works unless Step 7 succeeded.

## Finish

Report: the app address, whether Step 7 succeeded, and anything not done. Then offer to run
`npx wrangler logout`, which removes this Codespace's access to their Cloudflare account.
