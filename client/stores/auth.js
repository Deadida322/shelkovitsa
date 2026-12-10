import { useCartStore } from '#imports';
import { defineStore } from 'pinia';

export const useAuthStore = defineStore('auth', () => {
    const user = useCookie('user');
    // unknown — /me ещё не ответил; guest / user — ответ уже есть
    const status = ref('unknown');
    const isLoggedIn = computed(() => status.value === 'user' && Boolean(user.value?.mail));

    // $api есть после плагина. Стор не ходит в сеть в setup, поэтому цикла с cart нет.
    function api() {
        return useNuxtApp().$api;
    }

    function applyUser(res) {
        if (res?.mail) {
            user.value = { ...res };
            status.value = 'user';
            return;
        }
        user.value = null;
        status.value = 'guest';
    }

    const login = async (body) => {
        const res = await api()('/api/auth/login', { method: 'POST', body });
        applyUser(res);
        if (res.isAdmin) {
            navigateTo({ path: '/admin' });
        } else {
            navigateTo({ path: '/account' });
            useCartStore().mergeCartWithBackend();
        }
    };

    const getMe = async () => {
        try {
            const opts = {};
            if (import.meta.server) {
                const { cookie } = useRequestHeaders(['cookie']);
                if (cookie) {
                    opts.headers = { cookie };
                }
            }
            applyUser(await api()('/api/auth/me', opts));
        } catch {
            user.value = null;
            status.value = 'guest';
        }
    };

    const clearUser = () => {
        user.value = null;
        status.value = 'guest';
    };

    const logout = async () => {
        await api()('/api/auth/logout', { method: 'POST' }).catch(() => {});
        clearUser();
        useCartStore().initializeCart();
        await navigateTo('/');
    };

    return {
        user,
        status,
        isLoggedIn,
        login,
        getMe,
        clearUser,
        logout,
    };
});
