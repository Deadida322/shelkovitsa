import { expect, test } from '@playwright/test';
import { installMockApi } from './helpers/mockApi';

test('signin: невалидный логин не пускает в админку (negative)', async ({ page }) => {
    await installMockApi(page, { role: 'guest', loginMode: 'invalid' });
    await page.goto('/signin');

    await page.getByRole('textbox', { name: /Ваш логин/i }).fill('admin@shelkovitsa.local');
    await page.getByRole('textbox', { name: /Введите пароль/i }).fill('wrong-password');
    await page.getByRole('button', { name: 'Отправить' }).click();

    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.getByText('Авторизация')).toBeVisible();
});

test('signin: админ входит и попадает в /admin (positive)', async ({ page }) => {
    await installMockApi(page, { role: 'admin', loginMode: 'success-admin' });
    await page.goto('/signin');

    await page.getByRole('textbox', { name: /Ваш логин/i }).fill('admin@shelkovitsa.local');
    await page.getByRole('textbox', { name: /Введите пароль/i }).fill('admin12345');
    await page.getByRole('button', { name: 'Отправить' }).click();

    await expect(page).toHaveURL(/\/admin(\?.*)?$/);
    await expect(page.getByRole('heading', { name: 'Администрирование продуктов' })).toBeVisible();
});

test('signin: покупатель после входа попадает на главную (positive)', async ({ page }) => {
    await installMockApi(page, { role: 'user', loginMode: 'success-user' });
    await page.goto('/signin');

    await page.getByRole('textbox', { name: /Ваш логин/i }).fill('user@shelkovitsa.local');
    await page.getByRole('textbox', { name: /Введите пароль/i }).fill('user-pass');
    await page.getByRole('button', { name: 'Отправить' }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page).not.toHaveURL(/\/account/);
    await expect(page.getByRole('heading', { name: 'Наши преимущества' })).toBeVisible();
});

test('recover: без token показывает форму запроса ссылки (positive)', async ({ page }) => {
    await installMockApi(page, { role: 'guest' });
    await page.goto('/recover');

    await expect(page.getByText('Забыли пароль?')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Отправить ссылку' })).toBeVisible();
});

test('recover: с token показывает форму смены пароля (positive)', async ({ page }) => {
    await installMockApi(page, { role: 'guest' });
    await page.goto('/recover?token=valid-token');

    await expect(page.getByRole('button', { name: 'Сохранить пароль' })).toBeVisible();
});
