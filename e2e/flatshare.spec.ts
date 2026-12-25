import { expect, test, type Browser, type Page } from '@playwright/test';

// Unique per run and per project, so runs never collide in the shared database.
const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function signUp(browser: Browser, name: string, project: string): Promise<Page> {
  const context = await browser.newContext({ locale: 'en-GB' });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'New here? Create an account' }).click();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email').fill(`${name.toLowerCase()}-${project}-${run}@example.com`);
  await page.getByLabel('Password').fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'My WGs' })).toBeVisible();
  return page;
}

async function addExpense(page: Page, description: string, amount: string) {
  await page.getByRole('button', { name: 'Add expense' }).click();
  const form = page.getByRole('form', { name: 'Add expense' });
  await form.getByLabel('Description').fill(description);
  await form.getByLabel(/^Amount/).fill(amount);
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
}

test('two flatmates share expenses live, settle up, and keep working offline', async ({
  browser,
}, info) => {
  const anna = await signUp(browser, 'Anna', info.project.name);
  const ben = await signUp(browser, 'Ben', info.project.name);

  // Anna creates the WG and invites Ben.
  await anna.getByPlaceholder('WG name').fill('Weserstraße 12');
  await anna.getByRole('button', { name: 'Create' }).click();
  await expect(anna.getByRole('heading', { name: /Weserstraße 12/ })).toBeVisible();
  await anna.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await anna.getByRole('button', { name: 'Invite flatmates' }).click();
  const link = (await anna.locator('.note').innerText()).match(/https?:\/\/\S+\/join\/[\w-]+/)![0];

  await ben.goto(link);
  await ben.getByRole('button', { name: 'Join WG' }).click();
  await expect(ben.getByText('Live')).toBeVisible();

  // Anna sees Ben join without reloading, then adds the groceries; Ben's balance updates live.
  await expect(anna.getByText(/Members: Anna, Ben/)).toBeVisible();
  await addExpense(anna, 'Groceries', '30,00');
  await expect(ben.locator('.expenses').getByText('Groceries', { exact: true })).toBeVisible();
  await expect(ben.getByText(/Ben \(you\) pays Anna/)).toContainText('€15.00');

  // Ben settles up with one click; both see everyone even.
  await ben.getByRole('button', { name: 'Mark as paid' }).click();
  await expect(ben.getByText('Everyone is even.')).toBeVisible();
  await expect(anna.getByText('Everyone is even.')).toBeVisible();

  // Ben loses signal in the supermarket and adds bread anyway.
  await ben.context().setOffline(true);
  await expect(ben.getByText(/You are offline/)).toBeVisible();
  await addExpense(ben, 'Bread', '3,50');
  await expect(ben.getByText(/syncs when you are back online/)).toBeVisible();

  // Back online: the queued expense syncs, and Anna gets it live.
  await ben.context().setOffline(false);
  await expect(ben.getByText(/syncs when you are back online/)).toBeHidden();
  await expect(anna.locator('.expenses').getByText('Bread', { exact: true })).toBeVisible();
  await expect(anna.getByText(/Anna \(you\) pays Ben/)).toContainText('€1.75');
});

test('switches to German and remembers it', async ({ browser }, info) => {
  const page = await signUp(browser, 'Cem', info.project.name);
  await page.getByRole('combobox', { name: 'Language' }).selectOption('de');
  await expect(page.getByRole('heading', { name: 'Meine WGs' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Meine WGs' })).toBeVisible();
});

test('rotates chores and ticks one off', async ({ browser }, info) => {
  const page = await signUp(browser, 'Dana', info.project.name);
  await page.getByPlaceholder('WG name').fill('Chore WG');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByPlaceholder('Chore, e.g. Kitchen').fill('Kitchen');
  await page.getByRole('button', { name: 'Add chore' }).click();
  const chore = page.locator('.chores li', { hasText: 'Kitchen' });
  await expect(chore).toContainText('Dana (you)');
  await chore.getByRole('checkbox').click();
  await expect(chore).toContainText('Done by Dana (you)');
});
