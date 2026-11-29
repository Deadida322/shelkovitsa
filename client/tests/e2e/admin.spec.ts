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

    await expect(page.getByRole('heading', { name: 'Администрирование продуктов' })).toBeVisible();
    await page.getByRole('tab', { name: 'Заказы' }).click();
    await expect(page).toHaveURL(/tab=orders/);
    await expect(page.getByText('Найдено: 0')).toBeVisible();
});

test('admin/products: поиск по несуществующему товару даёт пустой результат (negative)', async ({
    page,
}) => {
    await installMockApi(page, { role: 'admin' });
    await page.goto('/admin');

    const search = page
        .getByRole('textbox', { name: /Поиск по артикулу, названию, бренду/ })
        .first();
    await expect(search).toBeVisible();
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
    await page.goto('/admin?tab=orders');

    await expect(page.getByText('Иван Петров')).toBeVisible();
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
    await page.goto('/admin?tab=orders');

    const patchRequest = page.waitForRequest(
        (request) =>
            request.method() === 'PATCH' &&
            request.url().includes('/api/admin/order/777') &&
            request.postData()?.includes('"status":"in_work"'),
    );

    const orderRow = page.locator('tr', { hasText: 'Мария Смирнова' }).first();
    await expect(orderRow).toBeVisible();
    await orderRow.locator('.v-select').first().click();
    await page.getByRole('option', { name: 'В работе' }).click();
    await patchRequest;
    await expect(orderRow.getByText('В работе')).toBeVisible();
});
