import { expect, newName, test } from './helpers.js';

// Local only: on the live site this would block the tester's own IP address.
test.skip(({ baseURL }) => new URL(baseURL).hostname !== 'localhost', 'per-IP limits are only tested locally');

test('repeated log-ins and registrations from one IP address are limited', async ({ playwright, baseURL, accounts }) => {
  const extraHTTPHeaders = { 'CF-Connecting-IP': `10.99.${Date.now() % 250}.${Math.floor(Math.random() * 250)}` };
  const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders });

  const logins = [];
  for (let attempt = 0; attempt < 31; attempt++) {
    const response = await api.post('/api/account/login', { data: { username: 'test_nobody', pin: '0000' } });
    logins.push(response.status());
  }
  expect(logins).toEqual([...Array(30).fill(401), 429]);

  const name = newName();
  accounts.track(name, '1234');
  const statuses = [];
  for (let attempt = 0; attempt < 31; attempt++) {
    // The first registers; the rest hit "username taken" and still count.
    const response = await api.post('/api/account/register', { data: { username: name, pin: '1234', pinConfirm: '1234' } });
    statuses.push(response.status());
  }
  expect(statuses).toEqual([201, ...Array(29).fill(409), 429]);
  await api.dispose();
});
