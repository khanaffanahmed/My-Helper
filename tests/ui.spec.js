// Layout checks on every screen, plus a screenshot of each one in screenshots/<device>/.
import { expect, logIn, screenshot, test } from './helpers.js';

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString('en-CA');

async function seed(account) {
  const rows = [
    ['grocery', { name: 'Full cream milk', quantity: '2 litres', needed_date: day(0) }],
    ['grocery', { name: 'Brown bread', quantity: '1 loaf', needed_date: day(-2) }],
    ['grocery', { name: 'Bananas', quantity: '6', needed_date: day(0), bought: true }],
    ['appointments', { title: 'Dentist check-up', date: day(0), time: '14:30', location: 'High Street Clinic', notes: 'Bring the insurance card' }],
    ['appointments', { title: 'School pick-up', date: day(0), time: '15:15' }],
    ['tasks', { title: 'Take the bins out', due_date: day(0) }],
    ['tasks', { title: 'Pay the water bill', due_date: day(-1) }],
    ['tasks', { title: 'Sort the garage' }],
    ['medicine', { name: 'Paracetamol', quantity: '12 tablets', expiry_date: day(-10) }],
    ['medicine', { name: 'Cough syrup', quantity: '1 bottle', expiry_date: day(14), notes: 'Shake before use' }],
    ['medicine', { name: 'Plasters', quantity: '1 box', expiry_date: day(400) }],
    ...Array.from({ length: 8 }, (_, i) => ['grocery', { name: `Pantry item ${i + 1}`, needed_date: day(3) }]),
  ];
  for (const [feature, data] of rows) {
    expect((await account.api.post(`/api/${feature}`, { data })).status()).toBe(201);
  }
}

/** No sideways scrolling, 44px touch targets, and nothing covered by the action bar or navigation. */
async function checkLayout(page, screen) {
  const problems = await page.evaluate(() => {
    const found = [];
    const main = document.querySelector('main');
    if (document.documentElement.scrollWidth > innerWidth || main.scrollWidth > main.clientWidth) found.push('sideways scrolling');

    for (const node of document.querySelectorAll('a[href], button, textarea, input, label.check')) {
      if (node.matches('input[type=checkbox]')) continue; // its label is the touch target
      const box = node.getBoundingClientRect();
      if (!box.width) continue;
      if (box.width < 43.5 || box.height < 43.5) {
        found.push(`small target: ${node.textContent || node.id} ${box.width.toFixed(0)}x${box.height.toFixed(0)}`);
      }
      if (box.left < 0 || box.right > innerWidth + 0.5) found.push(`off screen: ${node.textContent || node.id}`);
    }

    const actions = document.querySelector('#actions').getBoundingClientRect();
    const nav = document.querySelector('#nav');
    const floor = nav.hidden ? innerHeight : nav.getBoundingClientRect().top;
    if (actions.bottom > floor + 0.5) found.push('action bar is behind the navigation');
    if (main.getBoundingClientRect().bottom > actions.top + 0.5 && actions.height) found.push('content is behind the action bar');

    // The very last thing on the page can be scrolled fully into view.
    main.scrollTop = main.scrollHeight;
    const last = document.querySelector('#view .screen')?.lastElementChild?.getBoundingClientRect();
    if (last && last.bottom > main.getBoundingClientRect().bottom + 0.5) found.push('last item cannot be reached');
    main.scrollTop = 0;
    return found;
  });
  expect(problems, screen).toEqual([]);
}

for (const [size, viewport] of [
  ['phone', null], // the device profile's own size
  ['360px', { width: 360, height: 740 }],
  ['430px', { width: 430, height: 932 }],
  ['desktop', { width: 1280, height: 800 }],
]) {
  test(`every screen fits and every bottom button works (${size})`, async ({ page, user: account, consoleCheck }, testInfo) => {
    if (viewport) await page.setViewportSize(viewport);
    const nav = page.getByRole('navigation').getByRole('link');
    const shot = async (name) => {
      await checkLayout(page, name);
      await screenshot(page, consoleCheck, `screenshots/${testInfo.project.name}/${size}/${name}.png`);
    };

    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
    await shot('01-login');
    await page.getByRole('link', { name: 'Create a new account' }).click();
    await expect(page.getByLabel('PIN again')).toBeVisible();
    await shot('02-register');

    await page.goto('/#/');
    await logIn(page, account);
    await expect(page.getByText('Nothing to buy today')).toBeVisible();
    await shot('03-home-empty');
    await seed(account);
    await page.reload();
    await expect(page.locator('.home-card li').filter({ hasText: 'Paracetamol' })).toBeVisible();
    await shot('04-home');

    await expect(nav).toHaveText(['Home', 'Grocery', 'Calendar', 'Tasks', 'Medicine']);
    const screens = [
      ['Grocery', 'Grocery List', 'Add item', 'Full cream milk'],
      ['Calendar', 'Appointments', 'Add appointment', 'Dentist check-up'],
      ['Tasks', 'Tasks', 'Add task', 'Take the bins out'],
      ['Medicine', 'Medicine Cabinet', 'Add medicine', 'Cough syrup'],
    ];
    let number = 5;
    for (const [tab, title, addLabel, item] of screens) {
      await nav.filter({ hasText: tab }).click();
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(nav.filter({ hasText: tab })).toHaveAttribute('aria-current', '');
      await expect(page.getByRole('listitem').filter({ hasText: item })).toBeVisible();
      await shot(`${String(number++).padStart(2, '0')}-${tab.toLowerCase()}`);
      await page.getByRole('button', { name: addLabel }).click();
      await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
      await shot(`${String(number++).padStart(2, '0')}-${tab.toLowerCase()}-form`);
      // Tapping the current tab leaves the form.
      await nav.filter({ hasText: tab }).click();
      await expect(page.getByRole('button', { name: addLabel })).toBeVisible();
    }

    await nav.filter({ hasText: 'Home' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.getByRole('link', { name: 'Account' }).click();
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    await shot('13-account');
    await page.getByRole('button', { name: 'Change PIN' }).click();
    await shot('14-change-pin');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Delete account' }).click();
    await shot('15-delete-account');
  });
}
