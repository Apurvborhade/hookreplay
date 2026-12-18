import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { BASE_URL } from '../playwright.config.js';
import { createShop } from '../../demo-shop/src/shop.js';

const PASSWORD = 'browser-test-password';

async function register(page: Page) {
  await page.goto('/register');
  await page.getByLabel('Email').fill(`${crypto.randomUUID()}@example.com`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Endpoints', exact: true })).toBeVisible();
}

/** Creates an endpoint, opens it and returns its webhook URL. */
async function createEndpoint(page: Page) {
  await page.getByLabel('Name').fill('Payments');
  await page.getByRole('button', { name: 'Create endpoint' }).click();
  const url = await page.getByLabel('Webhook URL for Payments').inputValue();
  await page.getByRole('link', { name: 'Payments' }).click();
  await expect(page.getByText(/No webhooks yet/)).toBeVisible();
  return url;
}

let shop: Server | undefined;
async function startShop() {
  shop = createShop({ hookReplayUrl: BASE_URL }).listen(0);
  await new Promise((resolve) => shop!.once('listening', resolve));
  return `http://localhost:${(shop.address() as AddressInfo).port}`;
}

test.afterEach(() => {
  shop?.closeAllConnections();
  shop?.close();
  shop = undefined;
});

test('register, capture a webhook, inspect it and replay it', async ({ page, request }) => {
  await register(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();

  const hookUrl = await createEndpoint(page);
  const shopUrl = await startShop();
  const payment = { event: 'payment.captured', orderId: 42, amount: 50_000, currency: 'INR' };
  expect((await request.post(`${hookUrl}?source=test`, { data: payment })).status()).toBe(200);

  await page.getByRole('link', { name: /POST/ }).click(); // it appeared without a refresh
  await expect(page.getByText('source=test')).toBeVisible();
  await expect(page.locator('pre[aria-label="Body"]')).toHaveText(JSON.stringify(payment));

  await page.getByLabel('Target URL').fill(`${shopUrl}/webhook`);
  await page.getByRole('button', { name: 'Replay' }).click();
  await expect(page.getByText('Succeeded')).toBeVisible();
  const state = await (await request.get(`${shopUrl}/api/state`)).json();
  expect(state.order.status).toBe('PAID');

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
});

test('an unpaid order becomes paid when the broken shop is fixed', async ({ page, context }) => {
  await register(page);
  const hookUrl = await createEndpoint(page);
  const shopUrl = await startShop();
  await page.getByLabel('Forward new webhooks automatically').check();
  await page.getByLabel('Forward URL').fill(`${shopUrl}/webhook`);
  await page.getByRole('button', { name: 'Save forwarding' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();

  const shopPage = await context.newPage();
  await shopPage.goto(shopUrl);
  await shopPage.getByLabel(/Paste the endpoint/).fill(hookUrl);
  await shopPage.getByRole('button', { name: 'Break the shop' }).click();
  await shopPage.getByRole('button', { name: 'Pay ₹500' }).click();
  await expect(shopPage.getByText(/attempt 1: Failed/)).toBeVisible();
  await expect(shopPage.getByText('UNPAID')).toBeVisible();

  await page.getByRole('link', { name: /POST/ }).click();
  await expect(page.getByText('Retrying')).toBeVisible();

  await shopPage.getByRole('button', { name: 'Fix the shop' }).click();
  await expect(shopPage.getByText('PAID', { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('Succeeded')).toBeVisible();
  await expect(page.getByText(/Attempt 2: status 200/)).toBeVisible();
});

test('every page is accessible and fits a phone', async ({ page, request }) => {
  await page.setViewportSize({ width: 375, height: 812 });

  async function check(title: RegExp) {
    await expect(page).toHaveTitle(title);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
    const overflows = () => document.documentElement.scrollWidth > window.innerWidth;
    expect(await page.evaluate(overflows)).toBe(false);
  }

  await page.goto('/login');
  await check(/^Log in/);
  await page.goto('/register');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Enter your email address.')).toBeVisible();
  await check(/^Create an account/);

  await register(page);
  await check(/^Endpoints/);
  const hookUrl = await createEndpoint(page);
  await expect(page.getByRole('main')).toBeFocused();
  await check(/^Payments/);

  await request.post(hookUrl, { data: { order: 42, note: 'x'.repeat(200) } });
  await page.getByRole('link', { name: /POST/ }).click();
  await page.getByLabel('Target URL').fill('http://localhost:1/');
  await page.getByRole('button', { name: 'Replay' }).click();
  await expect(page.getByText('Retrying')).toBeVisible();
  await check(/^POST webhook/);

  const shopUrl = await startShop();
  await page.goto(shopUrl);
  await expect(page.getByText('UNPAID')).toBeVisible();
  await check(/^Demo shop/);
});
