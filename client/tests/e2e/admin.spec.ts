import { Buffer } from 'node:buffer';
import { expect, test } from '@playwright/test';
import { installMockApi } from './helpers/mockApi';

test('admin: гость перенаправляется на /signin (negative)', async ({ page }) => {
    await installMockApi(page, { role: 'guest' });
    await page.goto('/admin');

    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.getByText('Авторизация')).toBeVisible();
});

test('admin: не-админ перенаправляется на главную (negative)', async ({ page }) => {
    await installMockApi(page, { role: 'user' });
    await page.goto('/admin');

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText('SHELKOVITSA').first()).toBeVisible();
});

test('admin: админ видит страницу и может переключать вкладки (positive)', async ({ page }) => {
    await installMockApi(page, { role: 'admin' });
    await page.goto('/admin');

    await expect(page.getByRole('tab', { name: 'Продукты' })).toBeVisible({ timeout: 15000 });
    await page.getByRole('tab', { name: 'Заказы' }).click();
    await expect(page).toHaveURL(/tab=orders/);
    await expect(page.locator('.admin-orders__meta')).toHaveText(/Найдено:/);
});

test('admin/products: поиск по несуществующему товару даёт пустой результат (negative)', async ({
    page,
}) => {
    await installMockApi(page, { role: 'admin' });
    await page.goto('/admin');

    await expect(page.getByRole('tab', { name: 'Продукты' })).toBeVisible({ timeout: 15000 });
    const search = page.locator('.admin-products__search input').first();
    await expect(search).toBeVisible({ timeout: 15000 });
    await search.fill('неттакоготовара');
    await page.waitForRequest(
        (request) =>
            request.url().includes('/api/admin/product-article?') &&
            request
                .url()
                .includes(
                    'query=%D0%BD%D0%B5%D1%82%D1%82%D0%B0%D0%BA%D0%BE%D0%B3%D0%BE%D1%82%D0%BE%D0%B2%D0%B0%D1%80%D0%B0',
                ),
    );

    await expect(page.getByText('Ничего не найдено — измените или сбросьте фильтры')).toBeVisible();
});

test('admin/orders: терминальный статус блокирует изменение (negative)', async ({ page }) => {
    await installMockApi(page, {
        role: 'admin',
        orders: [
            {
                id: 501,
                fio: 'Иван Петров',
                tel: '+79990001122',
                mail: 'ivan@example.com',
                price: 299000,
                status: 'close',
            },
        ],
    });
    await page.goto('/admin');
    await page.getByRole('tab', { name: 'Заказы' }).click();
    await expect(page.locator('.admin-orders__meta')).toHaveText('Найдено: 1', { timeout: 15000 });
    await expect(page.getByText('Иван Петров')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.admin-orders__status-select--terminal')).toHaveCount(1);
});

test('admin/orders: статус меняется по допустимому переходу create -> in_work (positive)', async ({
    page,
}) => {
    await installMockApi(page, {
        role: 'admin',
        orders: [
            {
                id: 777,
                fio: 'Мария Смирнова',
                tel: '+79990003344',
                mail: 'maria@example.com',
                price: 199000,
                status: 'create',
            },
        ],
    });
    await page.goto('/admin');
    await page.getByRole('tab', { name: 'Заказы' }).click();
    await expect(page.locator('.admin-orders__meta')).toHaveText('Найдено: 1', { timeout: 15000 });

    const patchRequest = page.waitForRequest(
        (request) =>
            request.method() === 'PATCH' &&
            request.url().includes('/api/admin/order/777') &&
            request.postData()?.includes('"status":"in_work"'),
    );

    const orderRow = page.locator('tr', { hasText: 'Мария Смирнова' }).first();
    await expect(orderRow).toBeVisible({ timeout: 15000 });
    await orderRow.locator('.v-select').first().click();
    await page.getByRole('option', { name: 'В работе' }).click();
    await patchRequest;
    await expect(orderRow.getByText('В работе')).toBeVisible();
});

test('admin/products: проверка файла показывает повтор и не пишет каталог', async ({ page }) => {
    await installMockApi(page, { role: 'admin' });
    const writes: string[] = [];
    await page.route('**/api/admin/product-article/import**', async (route) => {
        const url = route.request().url();
        if (url.includes('dryRun=true')) {
            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                    dryRun: true,
                    accepted: 1,
                    rejected: 2,
                    wouldClearCatalog: false,
                    positions: [],
                    errors: [
                        {
                            row: 2,
                            message:
                                'Строка 2: Позиция повторяется в строках 2, 3. Остатки не складываются',
                        },
                        {
                            row: 3,
                            message:
                                'Строка 3: Позиция повторяется в строках 2, 3. Остатки не складываются',
                        },
                    ],
                }),
            });
        }
        writes.push(url);
        return route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: { message: 'write' } }),
        });
    });

    await page.goto('/admin');
    await expect(page.getByRole('tab', { name: 'Продукты' })).toBeVisible({ timeout: 15000 });
    await page.locator('input[type="file"]').setInputFiles({
        name: 'catalog.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: Buffer.from('preview'),
    });
    await page.getByRole('button', { name: 'Проверить' }).click();
    await expect(page.getByText('Примется строк: 1. Ошибок: 2.')).toBeVisible();
    await expect(page.getByText(/Остатки не складываются/).first()).toBeVisible();
    expect(writes).toEqual([]);
});
