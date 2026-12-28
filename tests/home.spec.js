// The Home summary must use the date on the phone, not the server's UTC date.
import { expect, logIn, test } from './helpers.js';

// Pick a time zone whose date is different from the UTC date right now.
test.use({ timezoneId: new Date().getUTCHours() >= 12 ? 'Pacific/Kiritimati' : 'Etc/GMT+12' });

const card = (page, feature) => page.locator(`.home-card[data-feature="${feature}"]`);

test('empty cards show a friendly message and open their feature', async ({ page, user }) => {
  await logIn(page, user);
  await expect(card(page, 'grocery')).toContainText('Nothing to buy today');
  await expect(card(page, 'appointments')).toContainText('No appointments today');
  await expect(card(page, 'tasks')).toContainText('No tasks due');
  await expect(card(page, 'medicine')).toContainText('No medicines expired or expiring soon');

  for (const [feature, title] of [
    ['grocery', 'Grocery List'],
    ['appointments', 'Appointments'],
    ['tasks', 'Tasks'],
    ['medicine', 'Medicine Cabinet'],
  ]) {
    await card(page, feature).click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: 'Home' }).click();
    await expect(card(page, 'medicine')).toContainText('No medicines expired');
  }
});

test('summary matches the data, including overdue and expiring items', async ({ page, user: account }) => {
  await logIn(page, account);

  const [now, utcDate] = await page.evaluate(() => [
    new Date().toLocaleDateString('en-CA'),
    new Date().toISOString().slice(0, 10),
  ]);
  expect(now).not.toBe(utcDate);
  const day = (offset) => {
    const date = new Date(`${now}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };

  const add = async (feature, data) => {
    const response = await account.api.post(`/api/${feature}`, { data });
    expect(response.status(), await response.text()).toBe(201);
  };
  await add('grocery', { name: 'Bread today', needed_date: day(0) });
  await add('grocery', { name: 'Butter overdue', needed_date: day(-1) });
  await add('grocery', { name: 'Jam tomorrow', needed_date: day(1) });
  await add('grocery', { name: 'Tea already bought', needed_date: day(0), bought: true });
  await add('appointments', { title: 'Afternoon call', date: day(0), time: '15:00' });
  await add('appointments', { title: 'Morning walk', date: day(0), time: '07:15', location: 'Park' });
  await add('appointments', { title: 'Tomorrow thing', date: day(1), time: '09:00' });
  await add('tasks', { title: 'Due today', due_date: day(0) });
  await add('tasks', { title: 'Late one', due_date: day(-3) });
  await add('tasks', { title: 'Future one', due_date: day(1) });
  await add('tasks', { title: 'Someday' });
  await add('tasks', { title: 'Finished', due_date: day(-1), done: true });
  await add('medicine', { name: 'Old syrup', expiry_date: day(-1) });
  await add('medicine', { name: 'Soon tablets', expiry_date: day(30) });
  await add('medicine', { name: 'Fresh plasters', expiry_date: day(31) });

  await page.reload();
  const lines = (feature) => card(page, feature).getByRole('listitem');
  await expect(lines('grocery')).toHaveText([/^Butter overdue.*Overdue$/, /^Bread today$/]);
  await expect(lines('appointments')).toHaveText([/^07:15 Morning walk.*Park$/, /^15:00 Afternoon call$/]);
  await expect(lines('tasks')).toHaveText([/^Late one.*Overdue$/, /^Due today$/]);
  await expect(lines('medicine')).toHaveText([/^Old syrup.*Expired$/, /^Soon tablets.*Expires within 30 days$/]);
});
