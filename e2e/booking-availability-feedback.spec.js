const { test, expect } = require('@playwright/test');
const { firstServiceId, registerCustomer, resetAll, safeBody } = require('./utils');

const start = '2031-01-02';
const end = '2031-01-21';

test.beforeEach(async ({ request }) => resetAll(request));

test('choosing dates shows open space and checks the last day for all selected dogs', async ({ page, request }) => {
  const customer = await registerCustomer(request, { dog_name: '' });
  const serviceId = await firstServiceId(request);
  const { capacity } = await (await request.get(`/api/bookings/availability?date=${end}`)).json();
  const held = await request.post('/api/bookings', {
    data: { owner_name: 'Local Test', email: 'capacity@test.local', dog_name: 'Rex', dog_count: capacity - 1,
      service_id: serviceId, start_date: end, end_date: end }
  });
  expect(held.status(), await safeBody(held)).toBe(201);

  await page.goto('/my-bookings');
  await page.locator('#loginEmail').fill(customer.email);
  await page.locator('#loginPassword').fill(customer.password);
  await page.locator('#loginBtn').click();
  const firstDate = page.locator('#bookDateStart');
  await firstDate.fill(start);
  await page.locator('#bookDateEnd').fill(end);
  const status = page.locator('#availabilityAlert');
  await expect(status).toContainText('At least one dog place is available');

  await page.locator('#bookExtraDogNames').fill('Scout, Fern');
  await expect(status).toContainText(/not enough room|fewer places|isn’t enough room/i);
  await expect(status).toContainText(/Jan 21|2031-01-21/);
  await expect(page.locator('#bookBtn')).toBeDisabled();

  await page.locator('#bookExtraDogNames').fill('Scout');
  await expect(status).toContainText('Space is available for 1 dog');
  await expect(page.locator('#bookBtn')).toBeEnabled();
  expect((await (await request.get(`/api/bookings/availability?date=${end}`)).json()).count).toBe(capacity - 1);
});

test('range availability rejects invalid and overlong stays', async ({ request }) => {
  const response = await request.get('/api/bookings/availability/range?start_date=2031-02-30');
  expect(response.status()).toBe(400);
  const overlong = await request.get('/api/bookings/availability/range?start_date=2031-01-01&end_date=2033-01-01');
  expect(overlong.status()).toBe(400);
  const sameDay = await request.get('/api/bookings/availability/range?start_date=2031-01-01');
  expect(await sameDay.json()).toEqual({ available: true, conflict: null });
});
