import { expect, fillLogin, logIn, newName, test } from './helpers.js';

const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const alert = (page) => page.getByRole('alert');

test('register, stay signed in, log out and log in', async ({ page, context, accounts, expectedStatuses }) => {
  expectedStatuses.push(400);
  const account = accounts.track(newName(), '4821');

  await page.goto('/');
  await page.getByRole('link', { name: 'Create a new account' }).click();
  await expect(page.getByText('A forgotten PIN cannot be recovered')).toBeVisible();
  for (const label of ['4-digit PIN', 'PIN again']) {
    const pin = page.getByLabel(label);
    await expect(pin).toHaveAttribute('type', 'password');
    await expect(pin).toHaveAttribute('inputmode', 'numeric');
    await expect(pin).toHaveAttribute('maxlength', '4');
  }
  await page.getByLabel('Username').fill(account.name);
  await page.getByLabel('4-digit PIN').fill(account.pin);
  await page.getByLabel('PIN again').fill('0000');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(alert(page)).toHaveText('The two PINs do not match.');
  await page.getByLabel('PIN again').fill(account.pin);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(heading(page, 'Today')).toBeVisible();

  const [cookie] = await context.cookies();
  expect(cookie).toMatchObject({ name: '__Host-session', httpOnly: true, secure: true, sameSite: 'Strict' });
  expect(await page.evaluate(() => document.cookie)).toBe('');

  await page.reload();
  await expect(heading(page, 'Today')).toBeVisible();

  await page.getByRole('link', { name: 'Account' }).click();
  await expect(heading(page, `Signed in as ${account.name}`)).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(heading(page, 'Log in')).toBeVisible();
  await page.reload();
  await expect(heading(page, 'Log in')).toBeVisible();

  // Usernames are not case sensitive.
  await fillLogin(page, account.name.toUpperCase(), account.pin);
  await expect(heading(page, 'Today')).toBeVisible();
});

test('usernames are unique and both fields are validated', { tag: '@api' }, async ({ accounts }) => {
  const account = await accounts.create();
  const api = await accounts.client();
  const register = async (username, pin = '1234') => {
    const response = await api.post('/api/account/register', { data: { username, pin, pinConfirm: pin } });
    return [response.status(), (await response.json()).error];
  };
  expect(await register(account.name.toUpperCase())).toEqual([409, 'That username is already taken.']);
  for (const bad of ['ab', 'a'.repeat(21), 'has space', 'semi;colon']) {
    expect((await register(bad))[0], bad).toBe(400);
  }
  for (const bad of ['123', '12345', 'abcd']) {
    expect((await register('test_validpinname', bad))[0], bad).toBe(400);
  }
  await api.dispose();
});

test('five wrong PINs lock the account', async ({ page, accounts, expectedStatuses }) => {
  expectedStatuses.push(401, 423);
  const account = await accounts.create();

  await page.goto('/');
  const answers = page.locator('#actions [role=alert]');
  for (let attempt = 1; attempt <= 5; attempt++) {
    const reply = page.waitForResponse('**/api/account/login');
    await fillLogin(page, account.name, '9999');
    expect((await reply).status()).toBe(attempt < 5 ? 401 : 423);
    await expect(answers).toHaveText(
      attempt < 5 ? 'Wrong username or PIN.' : /locked for 15 minutes/,
    );
  }
  // Even the right PIN is refused while locked.
  const reply = page.waitForResponse('**/api/account/login');
  await fillLogin(page, account.name, account.pin);
  expect((await reply).status()).toBe(423);
  await expect(answers).toHaveText(/locked for 15 minutes/);
  await expect(heading(page, 'Log in')).toBeVisible();
});

test('parallel guesses cannot get round the lockout', { tag: '@api' }, async ({ accounts }) => {
  const account = await accounts.create();
  const api = await accounts.client();
  const responses = await Promise.all(
    Array.from({ length: 8 }, () =>
      api.post('/api/account/login', { data: { username: account.name, pin: '0000' } }),
    ),
  );
  const statuses = responses.map((response) => response.status());
  expect(statuses.filter((status) => status === 401)).toHaveLength(4);
  expect(statuses.filter((status) => status === 423)).toHaveLength(4);
  await api.dispose();
});

test('change PIN', async ({ page, accounts, expectedStatuses }) => {
  expectedStatuses.push(400, 401, 403);
  const account = await accounts.create('1111');
  await logIn(page, account);
  await page.getByRole('link', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Change PIN' }).click();

  const save = async (current, next, again) => {
    await page.getByLabel('Current PIN').fill(current);
    await page.getByLabel('New PIN', { exact: true }).fill(next);
    await page.getByLabel('New PIN again').fill(again);
    await page.getByRole('button', { name: 'Save' }).click();
  };
  await save('1111', '2222', '3333');
  await expect(alert(page)).toHaveText('The two PINs do not match.');
  await save('0000', '2222', '2222');
  await expect(alert(page)).toHaveText('Wrong current PIN.');
  await save('1111', '2222', '2222');
  await expect(page.getByText('Your PIN has been changed.')).toBeVisible();
  account.pin = '2222';

  // Other devices are signed out.
  expect((await (await account.api.get('/api/account')).json()).user).toBeNull();

  await page.getByRole('button', { name: 'Log out' }).click();
  await fillLogin(page, account.name, '1111');
  await expect(alert(page)).toHaveText('Wrong username or PIN.');
  await fillLogin(page, account.name, '2222');
  await expect(heading(page, 'Today')).toBeVisible();
});

test('five wrong current PINs sign the session out', { tag: '@api' }, async ({ accounts }) => {
  const account = await accounts.create();
  const other = await accounts.client();
  await other.post('/api/account/login', { data: { username: account.name, pin: account.pin } });

  const guess = () => other.delete('/api/account', { data: { pin: '0000' } });
  for (let attempt = 1; attempt <= 4; attempt++) expect((await guess()).status()).toBe(403);
  expect((await guess()).status()).toBe(401);
  expect((await (await other.get('/api/account')).json()).user).toBeNull();
  const again = await other.post('/api/account/login', { data: { username: account.name, pin: account.pin } });
  expect(again.status()).toBe(423);
  await other.dispose();
});

test('delete account', async ({ page, accounts, expectedStatuses }) => {
  expectedStatuses.push(401, 403);
  const account = await accounts.create();
  await logIn(page, account);
  await page.getByRole('link', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByLabel('Current PIN').fill('0000');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(alert(page)).toHaveText('Wrong current PIN.');
  await page.getByLabel('Current PIN').fill(account.pin);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByText('Your account has been deleted.')).toBeVisible();
  account.deleted = true;

  await fillLogin(page, account.name, account.pin);
  await expect(alert(page)).toHaveText('Wrong username or PIN.');
});
