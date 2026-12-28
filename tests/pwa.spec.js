// Installable app: manifest, icons, service worker, offline message.
import { expect, logIn, test } from './helpers.js';

const FEATURE_IDS = ['grocery', 'appointments', 'tasks', 'medicine'];

test('manifest and icons make the app installable', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/manifest.webmanifest');
  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: 'JARVIS the Helper', display: 'standalone', start_url: '/' });
  expect(manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose}`)).toEqual([
    '192x192 any',
    '512x512 any',
    '512x512 maskable',
  ]);

  const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  for (const [src, size] of [...manifest.icons.map((i) => [i.src, parseInt(i.sizes, 10)]), [appleIcon, 180]]) {
    const icon = await request.get(src);
    expect(icon.headers()['content-type'], src).toBe('image/png');
    expect((await icon.body()).readUInt32BE(16), `${src} width`).toBe(size);
  }
  expect((await request.get('/HomeSweetHome.webp')).headers()['content-type']).toBe('image/webp');
});

test('the service worker caches app files and never API responses', async ({ page, request, user }) => {
  const sw = await request.get('/sw.js');
  expect(sw.headers()['cache-control']).toContain('no-cache');
  expect(await sw.text()).not.toMatch(/__VERSION__|__FEATURES__/);

  await logIn(page, user);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the service worker, so API calls pass through it
  await expect(page.getByText('Nothing to buy today')).toBeVisible();

  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const requests = await (await caches.open(names[0])).keys();
    return { names, paths: requests.map((each) => new URL(each.url).pathname) };
  });
  expect(cached.names).toHaveLength(1);
  expect(cached.names[0]).toMatch(/^jarvis-.+/);
  expect(cached.paths.filter((path) => path.startsWith('/api/'))).toEqual([]);
  expect(cached.paths).toEqual(
    expect.arrayContaining([
      '/',
      '/app.js',
      '/styles.css',
      '/HomeSweetHome.webp',
      ...FEATURE_IDS.flatMap((id) => [`/features/${id}/screen.js`, `/features/${id}/card.js`]),
    ]),
  );
});

test('a clear message is shown when offline', async ({ page, context, user, consoleCheck, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright only emulates offline service workers in Chromium');
  await logIn(page, user);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.getByText('Nothing to buy today')).toBeVisible();

  await context.setOffline(true);
  await expect(page.locator('#offline')).toContainText('You are offline');
  await page.getByRole('navigation').getByRole('link', { name: 'Tasks' }).click();
  await expect(page.getByRole('alert')).toContainText('You are offline');

  // Opening the app with no connection still shows the app and explains why it is empty.
  await page.reload();
  await expect(page.locator('#offline')).toContainText('You are offline');
  await expect(page.getByRole('alert')).toContainText('Cannot reach JARVIS');
  await page.screenshot({ path: `screenshots/${test.info().project.name}/offline.png` });

  await context.setOffline(false);
  await expect(page.locator('#offline')).toBeHidden();
  await expect(page.getByRole('heading', { level: 2, name: 'Signed in' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add task' })).toBeVisible();

  // The failed requests made while offline are expected.
  const unexpected = consoleCheck.filter((text) => !text.includes('ERR_INTERNET_DISCONNECTED'));
  consoleCheck.splice(0, consoleCheck.length, ...unexpected);
});
