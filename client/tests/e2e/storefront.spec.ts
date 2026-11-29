import { expect, test } from '@playwright/test';
import { installMockApi } from './helpers/mockApi';

test('главная отображает ключевые блоки и CTA каталога', async ({ page }) => {
    await installMockApi(page);
    await page.goto('/');

    await expect(page.getByText('SHELKOVITSA').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Наши преимущества' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Перейти в каталог' })).toBeVisible();
});

test('поиск в каталоге обновляет query и результат', async ({ page }) => {
    await installMockApi(page);
    await page.goto('/catalog');

    const search = page.getByRole('textbox').first();
    await expect(search).toBeVisible();
    const filteredRequest = page.waitForRequest(
        (request) =>
            request.url().includes('/api/product-article?') &&
            request.url().includes('query=%D0%9F%D1%80%D0%B5%D0%BC%D0%B8%D1%83%D0%BC'),
    );
    await search.click();
    await search.type('Премиум');
    await filteredRequest;
    await expect
        .poll(() => new URL(page.url()).searchParams.get('q'))
        .toBe('Премиум');
    await expect(page.getByText('Комплект Премиум')).toBeVisible();
});

test('карточка товара с 404 показывает сообщение о недоступности', async ({ page }) => {
    await installMockApi(page);

    await page.goto('/catalog/999999');
    await expect(page.getByText('Товар недоступен')).toBeVisible();
    await expect(page.getByText('Посмотрите другие позиции в каталоге.')).toBeVisible();
});
