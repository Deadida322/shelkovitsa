import { ref, useAuthStore, useCookie } from '#imports';

import { defineStore } from 'pinia';
import { combineWithLatest, insertCartItem } from '~/utils/cartItems';

export const useCartStore = defineStore('cart', () => {
    // cart_v2: цены в копейках; старая cookie `cart` с рублями сбрасываем
    const cartCookie = useCookie('cart_v2', {
        default: () => [],
    });
    const legacyCartCookie = useCookie('cart');

    const cart = ref([]);
    const basketVersion = ref(0);
    const isDisabled = ref(false);

    const applyBasket = (payload) => {
        cart.value = Array.isArray(payload?.items) ? payload.items : [];
        basketVersion.value = Number(payload?.version) || 0;
    };

    const requestBasket = async (items, version) => {
        const { $api } = useNuxtApp();
        try {
            const saved = await $api('/api/user/basket', {
                method: 'PUT',
                body: { items, version },
            });
            return {
                ok: true,
                items: Array.isArray(saved?.items) ? saved.items : [],
                version: Number(saved?.version) || 0,
            };
        } catch (error) {
            const status = error?.status ?? error?.statusCode ?? error?.response?.status;
            const data = error?.data?.error ?? error?.response?._data?.error;
            if (status === 409 && Array.isArray(data?.items)) {
                return { ok: false, items: data.items, version: Number(data.version) || 0 };
            }
            throw error;
        }
    };

    const putBasket = async (items) => {
        const result = await requestBasket(items, basketVersion.value);
        applyBasket(result);
        return result.ok;
    };

    // Добавления одного таба идут по очереди. 409 не отменяет клик:
    // берём корзину сервера и кладём на неё этот товар.
    const pendingAdditions = [];
    let drainingAdditions = false;

    const syncAddition = async (item) => {
        const auth = useAuthStore();
        if (!auth.isLoggedIn) {
            cartCookie.value = cart.value;
            return;
        }

        let payload = cart.value.map((entry) => ({ ...entry }));
        for (let attempt = 0; attempt < 3; attempt++) {
            const result = await requestBasket(payload, basketVersion.value);
            if (result.ok) {
                basketVersion.value = result.version;
                if (!pendingAdditions.length) {
                    cart.value = result.items;
                }
                return;
            }
            payload = combineWithLatest(result.items, item);
            cart.value = combineWithLatest(result.items, item, pendingAdditions);
            basketVersion.value = result.version;
        }
    };

    const drainAdditions = async () => {
        if (drainingAdditions) return;
        drainingAdditions = true;
        try {
            while (pendingAdditions.length) {
                const item = pendingAdditions.shift();
                await syncAddition(item);
            }
        } catch (error) {
            console.error('Failed to sync cart with backend:', error);
        } finally {
            drainingAdditions = false;
            if (pendingAdditions.length) {
                void drainAdditions();
            }
        }
    };

    const clearLegacyCartCookie = () => {
        if (legacyCartCookie.value == null) {
            return;
        }
        // useCookie на SSR может отдавать readonly Ref — не трогаем .value на сервере
        if (import.meta.server) {
            return;
        }
        legacyCartCookie.value = null;
    };

    // auth только внутри методов: не создаём auth store в setup cart (readonly / цикл с api)
    const initializeCart = async () => {
        clearLegacyCartCookie();
        const auth = useAuthStore();
        if (auth.isLoggedIn) {
            try {
                const { $api } = useNuxtApp();
                applyBasket(await $api('/api/user/basket'));
            } catch (error) {
                console.error('Failed to fetch cart from backend:', error);
                cart.value = [];
                basketVersion.value = 0;
            }
        } else {
            cart.value = Array.isArray(cartCookie.value) ? cartCookie.value : [];
        }
    };

    const syncCart = async () => {
        const auth = useAuthStore();
        if (auth.isLoggedIn) {
            try {
                await putBasket(cart.value);
            } catch (error) {
                console.error('Failed to sync cart with backend:', error);
            }
        } else {
            cartCookie.value = cart.value.map((entry) => ({ ...entry }));
        }
    };

    const updateCart = (item) => {
        cart.value = insertCartItem(cart.value, item);
        pendingAdditions.push(item);
        void drainAdditions();
    };

    const removeItem = (idx) => {
        cart.value.splice(idx, 1);
        syncCart();
    };

    const clearCart = async () => {
        cart.value = [];
        cartCookie.value = [];
        clearLegacyCartCookie();
        await syncCart();
    };

    const mergeCartWithBackend = async () => {
        const auth = useAuthStore();
        if (auth.isLoggedIn && cartCookie.value?.length > 0) {
            try {
                const { $api } = useNuxtApp();
                applyBasket(await $api('/api/user/basket'));
                const mergedCart = [...cart.value];

                cartCookie.value.forEach((cookieItem) => {
                    const existsInBackend = mergedCart.some(
                        (backendItem) => backendItem.productId === cookieItem.productId,
                    );
                    if (!existsInBackend) {
                        mergedCart.push(cookieItem);
                    }
                });

                cart.value = mergedCart;
                let saved = await putBasket(mergedCart);
                if (!saved) {
                    const again = [...cart.value];
                    cartCookie.value.forEach((cookieItem) => {
                        const exists = again.some(
                            (item) => item.productId === cookieItem.productId,
                        );
                        if (!exists) again.push(cookieItem);
                    });
                    cart.value = again;
                    saved = await putBasket(again);
                }
                if (saved) cartCookie.value = [];
            } catch (error) {
                console.error('Failed to merge cart with backend:', error);
            }
        }
    };

    return {
        cart,
        initializeCart,
        updateCart,
        clearCart,
        removeItem,
        syncCart,
        mergeCartWithBackend,
        isDisabled,
    };
});
