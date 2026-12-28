// One user must never see or change another user's data, even by calling the API directly.
import { expect, logIn, test } from './helpers.js';

const FEATURES = {
  grocery: { name: 'Private milk', needed_date: '2030-01-01', bought: true },
  appointments: { title: 'Private visit', date: '2030-01-01', time: '10:00' },
  tasks: { title: 'Private task', due_date: '2020-01-01' },
  medicine: { name: 'Private pills', expiry_date: '2020-01-01' },
};

test('a second user cannot see or change the first user’s data', async ({ page, accounts, user: alice }) => {
  const bob = await accounts.create('5678');
  const saved = {};
  for (const [feature, data] of Object.entries(FEATURES)) {
    saved[feature] = await (await alice.api.post(`/api/${feature}`, { data })).json();
  }

  for (const feature of Object.keys(FEATURES)) {
    const url = `/api/${feature}/${saved[feature].id}`;
    expect(await (await bob.api.get(`/api/${feature}`)).json(), feature).toEqual([]);
    expect((await bob.api.get(url)).status(), `read ${feature}`).toBe(404);
    expect((await bob.api.patch(url, { data: FEATURES[feature] })).status(), `change ${feature}`).toBe(404);
    expect((await bob.api.delete(url)).status(), `delete ${feature}`).toBe(404);
    // A forged owner is ignored: the row belongs to whoever is signed in.
    await bob.api.post(`/api/${feature}`, { data: { ...FEATURES[feature], user_id: 1, id: saved[feature].id } });
  }
  await bob.api.delete('/api/grocery/bought');

  for (const feature of Object.keys(FEATURES)) {
    expect(await (await alice.api.get(`/api/${feature}`)).json(), feature).toEqual([saved[feature]]);
  }

  // Bob's screens show only Bob's own rows.
  for (const feature of Object.keys(FEATURES)) {
    for (const row of await (await bob.api.get(`/api/${feature}`)).json()) {
      await bob.api.delete(`/api/${feature}/${row.id}`);
    }
  }
  await logIn(page, bob);
  await expect(page.getByText('Private')).toHaveCount(0);
  for (const [name, message] of [
    ['Grocery', 'Your grocery list is empty.'],
    ['Calendar', 'Nothing booked on this day.'],
    ['Tasks', 'No tasks yet.'],
    ['Medicine', 'Your medicine cabinet is empty.'],
  ]) {
    await page.getByRole('navigation').getByRole('link', { name }).click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByText('Private')).toHaveCount(0);
  }
});

test('the API refuses visitors who are not signed in and requests from other sites', { tag: '@api' }, async ({ accounts, user: account }) => {
  const anonymous = await accounts.client();
  for (const feature of Object.keys(FEATURES)) {
    expect((await anonymous.get(`/api/${feature}`)).status(), feature).toBe(401);
    expect((await anonymous.post(`/api/${feature}`, { data: FEATURES[feature] })).status(), feature).toBe(401);
    expect((await anonymous.delete(`/api/${feature}/1`)).status(), feature).toBe(401);
  }
  const forged = await anonymous.get('/api/grocery', { headers: { Cookie: `__Host-session=${'0'.repeat(64)}` } });
  expect(forged.status()).toBe(401);

  const crossSite = await account.api.post('/api/tasks', {
    data: { title: 'x' },
    headers: { Origin: 'https://evil.example' },
  });
  expect(crossSite.status()).toBe(403);
  const formPost = await account.api.post('/api/tasks', { form: { title: 'x' } });
  expect(formPost.status()).toBe(415);
  const badDate = await account.api.post('/api/tasks', { data: { title: 'x', due_date: '2026-02-30' } });
  expect(badDate.status()).toBe(400);
  await anonymous.dispose();
});

test('server code is not published', { tag: '@api' }, async ({ request }) => {
  for (const path of ['/features/grocery/routes.js', '/src/auth.js', '/.dev.vars', '/wrangler.jsonc']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});
