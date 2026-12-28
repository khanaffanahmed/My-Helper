// Shared test fixtures. Only accounts named test_<timestamp> are ever created, and they are deleted afterwards.
import { test as base, expect } from '@playwright/test';
import { FEATURES } from '../public/features/config.js';

export { expect };

let counter = 0;
export const newName = () => `test_${Date.now()}${'abcdefghijklmnopqrstuvwxyz'[counter++ % 26]}`;

export const test = base.extend({
  // HTTP statuses a test triggers on purpose; the browser logs those as console errors.
  expectedStatuses: async ({}, use) => use([]),

  // One account per device, reused to stay well within the site's registration limit.
  sharedAccount: [
    async ({ playwright }, use, workerInfo) => {
      const { baseURL, extraHTTPHeaders } = workerInfo.project.use;
      const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders });
      const account = { name: newName(), pin: '1234', api };
      const response = await api.post('/api/account/register', {
        data: { username: account.name, pin: account.pin, pinConfirm: account.pin },
      });
      expect(response.status(), await response.text()).toBe(201);
      await use(account);
      const removed = await api.delete('/api/account', { data: { pin: account.pin } });
      expect(removed.status(), `delete ${account.name}`).toBe(200);
      await api.dispose();
    },
    { scope: 'worker' },
  ],

  // The shared account, emptied. Tests that change or delete an account use `accounts.create()` instead.
  user: async ({ sharedAccount }, use) => {
    for (const feature of FEATURES) {
      for (const row of await (await sharedAccount.api.get(`/api/${feature}`)).json()) {
        await sharedAccount.api.delete(`/api/${feature}/${row.id}`);
      }
    }
    await use(sharedAccount);
  },

  consoleCheck: [
    // Depends on `accounts` so that errors are checked before the accounts are deleted.
    async ({ page, expectedStatuses, accounts: _ }, use) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
      await use(errors);
      const unexpected = errors.filter(
        (text) => !expectedStatuses.some((status) => text.includes(`status of ${status}`)),
      );
      expect(unexpected, 'console errors').toEqual([]);
    },
    { auto: true },
  ],

  accounts: async ({ playwright, baseURL, extraHTTPHeaders }, use) => {
    const created = [];
    const client = async () => playwright.request.newContext({ baseURL, extraHTTPHeaders });

    const helper = {
      client,
      /** Remembers an account so that it is deleted after the test. */
      track(name, pin) {
        const account = { name, pin, api: null, deleted: false };
        created.push(account);
        return account;
      },
      /** Registers through the API. `account.api` is a signed-in client. */
      async create(pin = '1234') {
        const account = helper.track(newName(), pin);
        account.api = await client();
        const response = await account.api.post('/api/account/register', {
          data: { username: account.name, pin, pinConfirm: pin },
        });
        expect(response.status(), await response.text()).toBe(201);
        return account;
      },
    };

    await use(helper);

    const leftOver = [];
    for (const account of created.filter((each) => !each.deleted)) {
      const remove = () => account.api.delete('/api/account', { data: { pin: account.pin } });
      account.api ??= await client();
      let response = await remove();
      if (response.status() === 401) {
        await account.api.post('/api/account/login', { data: { username: account.name, pin: account.pin } });
        response = await remove();
      }
      if (!response.ok()) leftOver.push(`${account.name}: ${response.status()}`);
      await account.api.dispose();
    }
    expect(leftOver, 'test accounts that could not be deleted').toEqual([]);
  },
});

/** `errors` is the `consoleCheck` fixture. */
export async function screenshot(page, errors, path) {
  const before = errors.length;
  await page.screenshot({ path });
  await page.evaluate(() => 0); // let any message from the screenshot arrive
  // To take a screenshot in WebKit, Playwright adds a stylesheet, which the app's security policy blocks.
  const fromScreenshot = errors.splice(before).filter((text) => !text.startsWith('Refused to apply a stylesheet'));
  errors.push(...fromScreenshot);
}

export async function fillLogin(page, name, pin) {
  await page.getByLabel('Username').fill(name);
  await page.getByLabel('4-digit PIN').fill(pin);
  await page.getByRole('button', { name: 'Log in' }).click();
}

export async function logIn(page, account) {
  await page.goto('/');
  await fillLogin(page, account.name, account.pin);
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}
