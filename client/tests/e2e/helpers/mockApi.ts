import type { Page, Route } from '@playwright/test';

type Role = 'guest' | 'user' | 'admin';

interface MockOptions {
    role?: Role;
    loginMode?: 'success-admin' | 'success-user' | 'invalid';
    orders?: Array<{
        id: number;
        fio: string;
        tel: string;
        mail: string;
        price: number;
        description?: string;
        region?: string;
        address?: string;
        status: 'create' | 'in_work' | 'payment' | 'delivery' | 'close' | 'cancelled';
        deliveryType?: { id: number; name: string };
        orderProducts?: Array<{
            id: number;
            amount: number;
            price: number;
            product?: {
                productArticle?: { id: number; name: string; price: number };
                productSize?: { name: string };
                productColor?: { name: string };
            };
        }>;
    }>;
}

const catalogItems = [
    { id: 201, name: 'Комплект Базовый', price: 199000, productFiles: [] },
    { id: 202, name: 'Комплект Премиум', price: 299000, productFiles: [] },
];

const adminProducts = [
    {
        id: 201,
        article: 'PM-TEST-001',
        name: 'Комплект Премиум',
        brand: 'MilaVitsa',
        price: 299000,
        totalAmount: 4,
        isVisible: true,
        is_deleted: false,
    },
];

function json(route: Route, body: unknown, status = 200) {
    return route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
    });
}

export async function installMockApi(page: Page, options: MockOptions = {}) {
    const role = options.role ?? 'guest';
    const loginMode = options.loginMode ?? 'invalid';
    const orderTransitions: Record<string, string[]> = {
        create: ['in_work', 'cancelled'],
        in_work: ['payment', 'cancelled'],
        payment: ['delivery', 'cancelled'],
        delivery: ['close', 'cancelled'],
        close: [],
        cancelled: ['create', 'in_work', 'payment', 'delivery'],
    };
    const orders =
        options.orders?.map((item) => ({
            description: '',
            region: 'Москва',
            address: 'Тестовый адрес',
            deliveryType: { id: 1, name: 'Курьер' },
            orderProducts: [
                {
                    id: item.id * 10,
                    amount: 1,
                    price: 199000,
                    product: {
                        productArticle: { id: 201, name: 'Комплект Премиум', price: 299000 },
                        productSize: { name: '44' },
                        productColor: { name: 'Черный' },
                    },
                },
            ],
            ...item,
        })) ?? [];

    let profileState = {
        id: 2,
        mail: 'user@shelkovitsa.local',
        fio: 'Тест Пользователь',
        tel: '+79991234567',
        isAdmin: false as boolean,
    };

    await page.route('**/api/**', async (route) => {
        const request = route.request();
        const method = request.method();
        const url = new URL(request.url());
        const path = url.pathname;
        const query = url.searchParams;

        // Layout-level boot requests
        if (path === '/api/auth/me') {
            if (role === 'admin') {
                return json(route, {
                    id: 1,
                    mail: 'admin@shelkovitsa.local',
                    fio: 'Админ Тестов',
                    tel: null,
                    isAdmin: true,
                });
            }
            if (role === 'user') {
                return json(route, profileState);
            }
            return json(route, { error: { message: 'Unauthorized' } }, 401);
        }
        if (path === '/api/auth/profile' && method === 'PATCH') {
            if (role === 'guest') {
                return json(route, { error: { message: 'Unauthorized' } }, 401);
            }
            const payload = request.postDataJSON() as { fio?: string; tel?: string | null };
            profileState = {
                ...profileState,
                fio: payload.fio ?? profileState.fio,
                tel: payload.tel === undefined ? profileState.tel : payload.tel,
                isAdmin: role === 'admin',
                mail: role === 'admin' ? 'admin@shelkovitsa.local' : profileState.mail,
                id: role === 'admin' ? 1 : 2,
            };
            return json(route, profileState);
        }
        if (path === '/api/auth/change-password' && method === 'POST') {
            if (role === 'guest') {
                return json(route, { error: { message: 'Unauthorized' } }, 401);
            }
            const payload = request.postDataJSON() as {
                currentPassword?: string;
                password?: string;
                rePassword?: string;
            };
            if (payload.currentPassword !== 'user-pass') {
                return json(route, { error: { message: 'Неверный текущий пароль' } }, 400);
            }
            if (payload.password !== payload.rePassword) {
                return json(route, { error: { message: 'Пароли не совпадают' } }, 400);
            }
            return json(route, { ok: true }, 201);
        }
        if (path === '/api/order' && method === 'GET') {
            if (role === 'guest') {
                return json(route, { error: { message: 'Unauthorized' } }, 401);
            }
            const scope = query.get('scope') || 'active';
            const completed = new Set(['close', 'cancelled']);
            const filtered = orders.filter((order) =>
                scope === 'completed' ? completed.has(order.status) : !completed.has(order.status),
            );
            return json(route, { data: filtered, count: filtered.length });
        }
        if (path === '/api/user/basket') {
            return method === 'PUT'
                ? json(route, { items: [], version: 1 })
                : json(route, { items: [], version: 0 });
        }
        if (path === '/api/product-category') {
            return json(route, [
                {
                    id: 10,
                    name: 'Женское белье',
                    productSubcategories: [
                        { id: 11, name: 'Бюстгальтеры' },
                        { id: 12, name: 'Трусы' },
                    ],
                },
            ]);
        }
        if (path === '/api/product-color') {
            return json(route, [{ id: 1, name: 'Черный' }]);
        }
        if (path === '/api/product-size') {
            return json(route, [{ id: 44, name: '44' }]);
        }
        if (path === '/api/delivery-type') {
            return json(route, [{ id: 1, name: 'Курьер' }]);
        }

        // Public storefront
        if (path === '/api/product-article/popular') {
            return json(route, [
                { id: 101, name: 'Популярный комплект A', price: 199000, productFiles: [] },
                { id: 102, name: 'Популярный комплект B', price: 229000, productFiles: [] },
                { id: 103, name: 'Популярный комплект C', price: 249000, productFiles: [] },
            ]);
        }
        if (path === '/api/product-article/filters') {
            return json(route, {
                brands: [{ name: 'MilaVitsa', count: 2 }],
                sizes: [{ id: 44, name: '44', count: 1 }],
                price: { min: 199000, max: 299000 },
            });
        }
        if (path === '/api/product-article') {
            const q = (query.get('query') || '').toLowerCase();
            const filtered = catalogItems.filter((item) =>
                q ? item.name.toLowerCase().includes(q) : true,
            );
            return json(route, { data: filtered, count: filtered.length });
        }
        if (path === '/api/product-article/999999') {
            return json(route, { error: { message: 'Not found' } }, 404);
        }

        // Auth pages
        if (path === '/api/auth/login' && method === 'POST') {
            if (loginMode === 'success-admin') {
                return json(route, { id: 1, mail: 'admin@shelkovitsa.local', isAdmin: true });
            }
            if (loginMode === 'success-user') {
                return json(route, { id: 2, mail: 'user@shelkovitsa.local', isAdmin: false });
            }
            return json(route, { error: { message: 'Неверный логин или пароль' } }, 401);
        }
        if (path === '/api/auth/forgot' && method === 'POST') {
            return json(route, { ok: true });
        }
        if (path === '/api/auth/reset' && method === 'POST') {
            const payload = request.postDataJSON() as { token?: string };
            if (payload?.token === 'valid-token') {
                return json(route, { ok: true });
            }
            return json(route, { error: { message: 'Ссылка недействительна' } }, 400);
        }

        // Admin pages
        if (path === '/api/admin/product-category') {
            return json(route, [
                {
                    id: 10,
                    name: 'Женское белье',
                    productSubcategories: [{ id: 11, name: 'Бюстгальтеры' }],
                },
            ]);
        }
        if (path === '/api/admin/product-article/filters') {
            return json(route, { brands: [{ name: 'MilaVitsa' }] });
        }
        if (path === '/api/admin/product-article') {
            const q = (query.get('query') || '').toLowerCase();
            const filtered = adminProducts.filter((item) =>
                q ? item.name.toLowerCase().includes(q) : true,
            );
            return json(route, { data: filtered, count: filtered.length });
        }
        if (method === 'GET' && path.startsWith('/api/admin/order')) {
            const q = (query.get('query') || '').toLowerCase();
            const statusFilter = query.get('status');
            const deliveryTypeId = query.get('deliveryTypeId');
            const filtered = orders.filter((order) => {
                const matchQuery =
                    !q ||
                    order.fio.toLowerCase().includes(q) ||
                    order.tel.toLowerCase().includes(q) ||
                    order.mail.toLowerCase().includes(q);
                const matchStatus = !statusFilter || order.status === statusFilter;
                const matchDelivery =
                    !deliveryTypeId || String(order.deliveryType?.id ?? '') === deliveryTypeId;
                return matchQuery && matchStatus && matchDelivery;
            });
            return json(route, { data: filtered, count: filtered.length });
        }
        if (path.startsWith('/api/admin/order/') && method === 'PATCH') {
            const orderId = Number(path.split('/').pop());
            const payload = request.postDataJSON() as { status?: string };
            const order = orders.find((item) => item.id === orderId);
            if (!order) {
                return json(route, { error: { message: 'Order not found' } }, 404);
            }
            const nextStatus = payload?.status;
            const allowed = new Set([order.status, ...(orderTransitions[order.status] ?? [])]);
            if (!nextStatus || !allowed.has(nextStatus)) {
                return json(route, { error: { message: 'Invalid status transition' } }, 422);
            }
            order.status = nextStatus as typeof order.status;
            return json(route, order);
        }

        // Fail fast on unmocked API to keep tests deterministic
        return json(route, { error: { message: `Unmocked API: ${method} ${path}` } }, 500);
    });
}
