# JARVIS the Helper: project requirements

A Progressive Web App that helps people manage household chores.
Keep it simple: small codebase, few dependencies, no features that were not asked for.

The app is already built. To deploy a copy of it, follow
[the deploy-to-cloudflare skill](skills/deploy-to-cloudflare/SKILL.md). The requirements below apply
to any change.

## How to work
- Work in phases: (1) setup and first deploy, (2) accounts, (3) one feature at a time, (4) PWA, (5) testing on the live site.
- Test and commit after each phase. Run commands and fix errors yourself.
- Stop and ask the owner only when something must be done by hand (for example in the Cloudflare dashboard). Give exact steps.
- Check current official Cloudflare and Playwright docs before writing configuration.

## Tech stack
- One Cloudflare Worker with Static Assets (not Cloudflare Pages).
- Cloudflare D1 database, with SQL migration files.
- Plain HTML, CSS and JavaScript (ES modules). No frontend framework.
- Wrangler for local development and deployment.
- `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` come from the environment. Never print or commit secrets.

## Layout and design
- Mobile first, designed for 360 to 430 px wide. On desktop, show a centred phone-width column.
- Fixed bottom navigation with 5 buttons (icon and label): Home, Grocery, Calendar, Tasks, Medicine.
- Main action buttons (Add, Save) sit near the bottom, within thumb reach, above the navigation.
- Touch targets at least 44 px. Respect iPhone safe areas. No sideways scrolling.
- Background image `public/HomeSweetHome.webp`
  (from https://aiwebcontent.blob.core.windows.net/training/HomeSweetHome.webp), served by the app.
- Semi-transparent overlay over the image (start at 80% white) and solid or near-solid cards, so all text and buttons are easy to read.

## Accounts
- Register with a username and a 4-digit PIN only. No email or phone number.
- Usernames are unique, case-insensitive, 3 to 20 letters, numbers or underscores.
- PIN fields open the numeric keypad (`inputmode="numeric"`, `maxlength="4"`, masked). Ask for the PIN twice at registration.
- Never store the PIN as text. Store an HMAC-SHA-256 of it using a per-user salt and a server secret (`PIN_PEPPER`, a Worker secret).
- Lock an account for 15 minutes after 5 wrong PINs, and limit repeated attempts and registrations from one IP address.
- Sessions use a random token in an HttpOnly, Secure, SameSite=Strict cookie. Include Log out, Change PIN and Delete account.
- Every API query must be limited to the signed-in user. One user must never read or change another user's data.
- Tell users at registration that a forgotten PIN cannot be recovered.

## Features (all need create, read, update, delete)
1. Grocery List: item, quantity, date needed (default today), tick off as bought, clear bought items.
2. Appointments: title, date, time, location, notes. Month calendar with dots on days that have appointments; tap a day to see and add them.
3. Tasks: title, optional due date, mark done.
4. Medicine Cabinet: name, quantity, expiry date, notes. Show Expired (red), Expires within 30 days (amber), OK (green), with text labels as well as colour. Sort by soonest expiry.

## Home page
A summary of today, with each card opening its feature:
- Groceries still to buy today (including overdue).
- Today's appointments, in time order.
- Tasks due today and overdue.
- Medicines expired or expiring within 30 days.

Show a friendly message when a card is empty.
"Today" means the date on the user's phone, not the server's UTC date.

## Easy to add or remove features
- Each feature lives in its own folder (screen, API routes, home summary card).
- One config file lists the enabled features. Navigation, routes and home cards are built from it.
- Disabling a feature hides it without deleting its data.
- The README explains in plain English how to add, remove or disable a feature.

## PWA
- Web app manifest, icons (192, 512 and maskable), service worker, installable on Android and iPhone.
- Cache only the app files and background image. Never cache API responses. Show a clear message when offline.
- Users must get the new version after each deployment.

## Automatic deployment
- Create the D1 database, apply migrations, set `PIN_PEPPER` and do the first deploy.
- Guide the owner to connect the GitHub repo to Cloudflare Workers Builds, so every push to `main` deploys automatically.
- The deploy step must apply new D1 migrations before deploying. Check that the build token has permission to do this.
- Migrations must never wipe existing data.
- Prove it works: push a small visible change and confirm it appears on the live URL.

## Testing on the live site
- Use Playwright (and the Playwright MCP browser tools if available) with a mobile device profile.
  Test the live Cloudflare URL, not only localhost.
- Use dummy accounts named `test_<timestamp>` and delete them when finished. Never touch real accounts.
- Click through the app like a real user and check:
  - Register, log out, log in, wrong PIN, lockout, change PIN, delete account.
  - Create, read, update and delete in all four features, and data still there after reload.
  - Home summary matches the data, including overdue and expiring items.
  - A second dummy user cannot see or change the first user's data, including by calling the API directly.
  - Every bottom button works, nothing is hidden behind the navigation, no console errors.
  - Manifest and service worker load correctly.
- Tests live in the repo with an `npm run test:live` script.
  Save screenshots of each screen and review them for readability over the background. Fix what fails and re-test.

## Done means
The live URL works, all tests pass, pushes to `main` deploy automatically, and the README covers setup, testing and changing features.
Finish with the live URL, a test results summary and anything that could not be verified.
