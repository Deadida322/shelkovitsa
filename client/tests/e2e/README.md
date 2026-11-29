# Playwright e2e

Запуск из `client/`:

```bash
npx playwright install chromium
npm run test:e2e
```

Отладка в headed-режиме:

```bash
npm run test:e2e:headed
```

Тесты используют мокирование API (`/api/**`), поэтому не требуют отдельно поднятого backend.

Покрытие:
- `storefront.spec.ts` — витрина/каталог (позитивные и негативные сценарии)
- `auth.spec.ts` — вход и восстановление пароля
- `admin.spec.ts` — доступ в админку, роли, вкладки, фильтры, статусы заказов (terminal/transition)
