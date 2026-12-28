// Create, read, update and delete in each feature, with a reload to prove the data was saved.
import { expect, logIn, test } from './helpers.js';

const openTab = (page, name) => page.getByRole('navigation').getByRole('link', { name }).click();
const button = (page, name) => page.getByRole('button', { name, exact: true });
const row = (page, title) => page.getByRole('listitem').filter({ hasText: title });

test.beforeEach(async ({ page, user }) => {
  await logIn(page, user);
  page.on('dialog', (dialog) => dialog.accept());
});

test('grocery list', async ({ page, expectedStatuses }) => {
  expectedStatuses.push(400); // saving an empty item on purpose
  await openTab(page, 'Grocery');
  await expect(page.getByText('Your grocery list is empty.')).toBeVisible();

  await button(page, 'Add item').click();
  await expect(page.getByLabel('Date needed')).toHaveValue(await page.evaluate(() => new Date().toLocaleDateString('en-CA')));
  await button(page, 'Save').click();
  await expect(page.getByRole('alert')).toHaveText('Item is required.');
  await page.getByLabel('Item').fill('Milk <b>not bold</b>');
  await page.getByLabel('Quantity').fill('2 litres');
  await button(page, 'Save').click();
  await expect(row(page, 'Milk <b>not bold</b>')).toContainText('Quantity: 2 litres');

  await row(page, 'Milk').getByRole('button').click();
  await page.getByLabel('Item').fill('Oat milk');
  await button(page, 'Save').click();
  await expect(row(page, 'Oat milk')).toBeVisible(); // saved before reloading
  await page.reload();
  await expect(row(page, 'Oat milk')).toBeVisible();

  await button(page, 'Add item').click();
  await page.getByLabel('Item').fill('Eggs');
  await button(page, 'Save').click();
  await page.getByLabel('Bought: Eggs').check();
  await expect(row(page, 'Eggs')).toHaveClass(/done/);
  await page.reload();
  await expect(page.getByLabel('Bought: Eggs')).toBeChecked();
  await button(page, 'Clear bought').click();
  await expect(row(page, 'Eggs')).toHaveCount(0);
  await expect(row(page, 'Oat milk')).toBeVisible();

  await row(page, 'Oat milk').getByRole('button').click();
  await button(page, 'Delete').click();
  await expect(page.getByText('Your grocery list is empty.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Your grocery list is empty.')).toBeVisible();
});

test.describe('on a slow connection', () => {
  test.use({ serviceWorkers: 'block' }); // so the test can delay requests

  test('Save stays off until the list is back, so a second tap cannot add a duplicate', async ({ page }) => {
    await openTab(page, 'Grocery');
    await button(page, 'Add item').click();
    await page.getByLabel('Item').fill('Rice');
    await page.route('**/api/grocery', async (route) => {
      if (route.request().method() === 'GET') await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.continue();
    });
    const saved = page.waitForResponse((response) => response.request().method() === 'POST');
    await button(page, 'Save').click();
    await saved;
    await expect(button(page, 'Save')).toBeDisabled({ timeout: 1000 });
    await expect(row(page, 'Rice')).toHaveCount(1);
  });
});

test('appointments and calendar', async ({ page }) => {
  const field = (label) => page.getByLabel(label, { exact: true });
  const day = (date) => page.locator(`[data-date="${date}"]`);
  const now = await page.evaluate(() => new Date().toLocaleDateString('en-CA'));
  const nextMonth = await page.evaluate(() => {
    const date = new Date();
    return new Date(date.getFullYear(), date.getMonth() + 1, 15).toLocaleDateString('en-CA');
  });
  const add = async (title, time) => {
    await button(page, 'Add appointment').click();
    await field('Title').fill(title);
    await field('Time').fill(time);
    await button(page, 'Save').click();
    await expect(row(page, title)).toBeVisible();
  };

  await openTab(page, 'Calendar');
  await expect(day(now)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.dot')).toHaveCount(0);

  await button(page, 'Add appointment').click();
  await expect(field('Date')).toHaveValue(now);
  await field('Title').fill('Dentist');
  await field('Time').fill('14:30');
  await field('Location').fill('High Street');
  await field('Notes').fill('Bring the card');
  await button(page, 'Save').click();
  await expect(row(page, 'Dentist')).toContainText('14:30 · High Street');
  await expect(row(page, 'Dentist')).toContainText('Bring the card');
  await add('Breakfast club', '08:00');
  await expect(page.getByRole('listitem').first()).toContainText('Breakfast club');
  await expect(day(now).locator('.dot')).toHaveCount(1);

  await page.getByRole('button', { name: 'Next month' }).click();
  await day(nextMonth).click();
  await add('Vet visit', '10:00');
  await expect(day(nextMonth).locator('.dot')).toHaveCount(1);
  await expect(row(page, 'Dentist')).toHaveCount(0);

  await row(page, 'Vet visit').getByRole('button').click();
  await field('Title').fill('Vet check-up');
  await button(page, 'Save').click();
  await expect(row(page, 'Vet check-up')).toBeVisible();
  await page.reload();
  await expect(row(page, 'Dentist')).toBeVisible();
  await page.getByRole('button', { name: 'Next month' }).click();
  await day(nextMonth).click();
  await row(page, 'Vet check-up').getByRole('button').click();
  await button(page, 'Delete').click();
  await expect(page.getByText('Nothing booked on this day.')).toBeVisible();
  await expect(day(nextMonth).locator('.dot')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(day(nextMonth).locator('.dot')).toHaveCount(0);
});

test('tasks', async ({ page }) => {
  await openTab(page, 'Tasks');
  await expect(page.getByText('No tasks yet.')).toBeVisible();

  await button(page, 'Add task').click();
  await page.getByLabel('Title').fill('Water the plants');
  await button(page, 'Save').click();
  await expect(row(page, 'Water the plants')).toContainText('No due date');

  await row(page, 'Water').getByRole('button').click();
  await page.getByLabel('Title').fill('Water the garden');
  await page.getByLabel('Due date (optional)').fill('2020-01-31');
  await button(page, 'Save').click();
  await expect(row(page, 'Water the garden')).toContainText('Overdue');

  await page.getByLabel('Done: Water the garden').check();
  await expect(row(page, 'Water the garden')).toHaveClass(/done/);
  await page.reload();
  await expect(page.getByLabel('Done: Water the garden')).toBeChecked();
  await page.getByLabel('Done: Water the garden').uncheck();
  await expect(row(page, 'Water the garden')).not.toHaveClass(/done/);

  await row(page, 'Water').getByRole('button').click();
  await button(page, 'Delete').click();
  await expect(page.getByText('No tasks yet.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('No tasks yet.')).toBeVisible();
});

test('medicine cabinet', async ({ page }) => {
  const inDays = (days) =>
    page.evaluate((offset) => {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      return date.toLocaleDateString('en-CA');
    }, days);
  const add = async (name, days) => {
    await button(page, 'Add medicine').click();
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Quantity').fill('10 tablets');
    await page.getByLabel('Expiry date').fill(await inDays(days));
    await button(page, 'Save').click();
    await expect(row(page, name)).toBeVisible();
  };

  await openTab(page, 'Medicine');
  await expect(page.getByText('Your medicine cabinet is empty.')).toBeVisible();
  await add('Fine later', 31);
  await add('Long gone', -1);
  await add('Last day soon', 30);
  await add('Runs out today', 0);

  // Soonest expiry first, each with a text label as well as a colour.
  const rows = page.getByRole('listitem');
  await expect(rows).toHaveText([/Long gone.*Expired/s, /Runs out today.*within 30 days/s, /Last day soon.*within 30 days/s, /Fine later.*OK/s]);
  await expect(row(page, 'Long gone').locator('.tag')).toHaveClass(/tag-red/);
  await expect(row(page, 'Runs out today').locator('.tag')).toHaveClass(/tag-amber/);
  await expect(row(page, 'Fine later').locator('.tag')).toHaveClass(/tag-green/);

  await row(page, 'Fine later').getByRole('button').click();
  await page.getByLabel('Notes').fill('Keep in the fridge');
  await button(page, 'Save').click();
  await expect(row(page, 'Fine later')).toContainText('Keep in the fridge');
  await page.reload();
  await expect(row(page, 'Fine later')).toContainText('Keep in the fridge');

  await row(page, 'Long gone').getByRole('button').click();
  await button(page, 'Delete').click();
  await expect(rows).toHaveCount(3);
  await page.reload();
  await expect(rows).toHaveCount(3);
  await expect(row(page, 'Long gone')).toHaveCount(0);
});
