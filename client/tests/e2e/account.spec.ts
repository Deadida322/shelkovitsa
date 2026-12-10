import { expect, test } from '@playwright/test';
import { installMockApi } from './helpers/mockApi';

test('account: гость уходит на /signin (negative)', async ({ page }) => {
    await installMockApi(page, { role: 'guest' });
    await page.goto('/account');

    await expect(page).toHaveURL(/\/signin$/);
});

test('account: у гостя в меню нет кабинета (negative)', async ({ page }) => {
    await installMockApi(page, { role: 'guest' });
    await page.goto('/');

    await expect(page.getByRole('button', { name: 'Войти' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'КАБИНЕТ' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Кабинет' })).toHaveCount(0);
});

test('account: по умолчанию открыты заказы, вкладка первая (positive)', async ({ page }) => {
    await installMockApi(page, {
        role: 'user',
        orders: [
            {
                id: 501,
                fio: 'Тест',
                tel: '+79991234567',
                mail: 'user@shelkovitsa.local',
                price: 199000,
                status: 'create',
            },
        ],
    });
    await page.goto('/account');

    const tabs = page.getByRole('tab');
    await expect(tabs.nth(0)).toHaveText('Заказы');
    await expect(tabs.nth(1)).toHaveText('Профиль');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('№ 501')).toBeVisible();
});

test('account: профиль сохраняется (positive)', async ({ page }) => {
    await installMockApi(page, { role: 'user' });
    await page.goto('/account?tab=profile');

    await expect(page.getByText('Личный кабинет')).toBeVisible();
    await expect(page.getByText('user@shelkovitsa.local')).toBeVisible();

    const fio = page.getByRole('textbox', { name: /Фамилия и имя/i });
    await fio.fill('Иванов Иван');
    const patch = page.waitForResponse(
        (res) => res.url().includes('/api/auth/profile') && res.request().method() === 'PATCH',
    );
    await page.getByRole('button', { name: 'Сохранить' }).click();
    await expect(patch).resolves.toBeTruthy();
    await expect(fio).toHaveValue(/Иванов Иван/);
});

test('account: неверный текущий пароль не проходит (negative)', async ({ page }) => {
    await installMockApi(page, { role: 'user' });
    await page.goto('/account?tab=profile');

    await page.getByRole('textbox', { name: 'Текущий пароль' }).fill('wrong-pass');
    await page.getByRole('textbox', { name: 'Новый пароль', exact: true }).fill('new-pass-12');
    await page.getByRole('textbox', { name: 'Повторите новый пароль' }).fill('new-pass-12');
    await page.getByRole('button', { name: 'Сменить пароль' }).click();

    await expect(page.getByText('Неверный текущий пароль')).toBeVisible();
});

test('account: тот же пароль не уходит на сервер (negative)', async ({ page }) => {
    await installMockApi(page, { role: 'user' });
    await page.goto('/account?tab=profile');

    let changeCalls = 0;
    page.on('request', (request) => {
        if (request.url().includes('/api/auth/change-password')) {
            changeCalls += 1;
        }
    });

    await page.getByRole('textbox', { name: 'Текущий пароль' }).fill('user-pass');
    await page.getByRole('textbox', { name: 'Новый пароль', exact: true }).fill('user-pass');
    await page.getByRole('textbox', { name: 'Повторите новый пароль' }).fill('user-pass');
    await page.getByRole('button', { name: 'Сменить пароль' }).click();

    await expect(page.getByText('Новый пароль совпадает с текущим')).toBeVisible();
    expect(changeCalls).toBe(0);
});

test('account: после смены пароля форма чистая (positive)', async ({ page }) => {
    await installMockApi(page, { role: 'user' });
    await page.goto('/account?tab=profile');

    await page.getByRole('textbox', { name: 'Текущий пароль' }).fill('user-pass');
    await page.getByRole('textbox', { name: 'Новый пароль', exact: true }).fill('new-pass-12');
    await page.getByRole('textbox', { name: 'Повторите новый пароль' }).fill('new-pass-12');
    await page.getByRole('button', { name: 'Сменить пароль' }).click();

    await expect(page.getByText('Пароль изменён')).toBeVisible();
    await expect(page.getByText('Укажите поле')).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Текущий пароль' })).toHaveValue('');
});

test('account: вкладка заказов показывает список (positive)', async ({ page }) => {
    await installMockApi(page, {
        role: 'user',
        orders: [
            {
                id: 501,
                fio: 'Тест',
                tel: '+79991234567',
                mail: 'user@shelkovitsa.local',
                price: 199000,
                status: 'create',
            },
        ],
    });
    await page.goto('/account?tab=orders');

    await expect(page.getByRole('tab', { name: 'Заказы' })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    await expect(page.getByText('№ 501')).toBeVisible();
});

test('orders: редирект в кабинет на вкладку заказов', async ({ page }) => {
    await installMockApi(page, { role: 'user' });
    await page.goto('/orders');

    await expect(page).toHaveURL(/\/account\?tab=orders/);
    await expect(page.getByRole('tab', { name: 'Заказы' })).toHaveAttribute(
        'aria-selected',
        'true',
    );
});
