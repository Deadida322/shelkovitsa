<script setup>
import AccountOrdersList from '@/components/account/OrdersList.vue';
import { helpers } from '@vuelidate/validators';
import { VsNotification } from 'vuesax-alpha';
import { FIO_MESSAGE, isValidFio, normalizeFio } from '~/utils/fio';
import { normalizeRuPhone } from '~/utils/phone';

definePageMeta({
    middleware: ['user'],
});

const { $api } = useNuxtApp();
const authStore = useAuthStore();
const route = useRoute();
const router = useRouter();

const tabs = ['orders', 'profile'];
const tab = ref(tabs.includes(String(route.query.tab)) ? String(route.query.tab) : 'orders');

const profile = ref({
    mail: '',
    fio: '',
    tel: '',
});
const profileLoading = ref(false);

const passwordForm = ref({
    currentPassword: '',
    password: '',
    rePassword: '',
});
const passwordLoading = ref(false);
const passwordFormKey = ref(0);

const fioValidation = computed(() => ({
    fioFormat: helpers.withMessage(FIO_MESSAGE, (value) => !value || isValidFio(value)),
}));
const telOptionalValidation = computed(() => ({
    telOptional: helpers.withMessage('Некорректный номер телефона', (value) => {
        if (!value) return true;
        const digits = String(value).replace(/\D/g, '');
        if (digits.length <= 1) return true;
        return digits.length === 11 && digits.startsWith('7');
    }),
}));
const newPasswordValidation = computed(() => ({
    notSame: helpers.withMessage(
        'Новый пароль совпадает с текущим',
        (value) => !value || value !== passwordForm.value.currentPassword,
    ),
}));
const rePasswordValidation = computed(() => ({
    match: helpers.withMessage(
        'Пароли не совпадают',
        (value) => !value || passwordForm.value.password === value,
    ),
}));

function syncProfileFromUser() {
    const u = authStore.user || {};
    profile.value = {
        mail: u.mail || '',
        fio: u.fio || '',
        tel: u.tel || '',
    };
}

function onFioBlur() {
    if (typeof profile.value.fio === 'string') {
        profile.value.fio = normalizeFio(profile.value.fio);
    }
}

async function saveProfile() {
    if (typeof profile.value.fio === 'string') {
        profile.value.fio = normalizeFio(profile.value.fio);
    }
    const digits = String(profile.value.tel ?? '').replace(/\D/g, '');
    const body = { fio: profile.value.fio };
    // Пустая маска «+7 (» — не номер. Поле не шлём, на сервере сохранится null.
    if (digits.length > 1) {
        body.tel = normalizeRuPhone(profile.value.tel);
    }
    profileLoading.value = true;
    try {
        const res = await $api('/api/auth/profile', {
            method: 'PATCH',
            body,
        });
        if (res) {
            authStore.user = { ...authStore.user, ...res };
        }
        syncProfileFromUser();
        VsNotification({
            title: 'Сохранено',
            content: 'Профиль обновлён',
            position: 'bottom-center',
            border: 'success',
            duration: 2000,
        });
    } catch (err) {
        const message =
            err?.response?._data?.error?.message ||
            (Array.isArray(err?.data?.error?.message)
                ? err.data.error.message.map((m) => m.message || m).join('; ')
                : null) ||
            'Не удалось сохранить профиль';
        VsNotification({
            title: 'Ошибка!',
            content: typeof message === 'string' ? message : 'Не удалось сохранить профиль',
            position: 'bottom-center',
            border: 'danger',
        });
    } finally {
        profileLoading.value = false;
    }
}

async function changePassword() {
    passwordLoading.value = true;
    try {
        await $api('/api/auth/change-password', {
            method: 'POST',
            body: { ...passwordForm.value },
        });
        passwordForm.value = { currentPassword: '', password: '', rePassword: '' };
        passwordFormKey.value += 1;
        VsNotification({
            title: 'Сохранено',
            content: 'Пароль изменён',
            position: 'bottom-center',
            border: 'success',
            duration: 2000,
        });
    } catch (err) {
        const raw = err?.response?._data?.error?.message;
        const message = Array.isArray(raw)
            ? raw.map((m) => m.message || m).join('; ')
            : raw || 'Не удалось сменить пароль';
        VsNotification({
            title: 'Ошибка!',
            content: message,
            position: 'bottom-center',
            border: 'danger',
        });
    } finally {
        passwordLoading.value = false;
    }
}

watch(tab, (value) => {
    if (route.query.tab === value || (value === 'orders' && !route.query.tab)) {
        return;
    }
    router.replace({
        query: {
            ...route.query,
            tab: value === 'orders' ? undefined : value,
        },
    });
});

watch(
    () => route.query.tab,
    (value) => {
        const next = tabs.includes(String(value)) ? String(value) : 'orders';
        if (tab.value !== next) {
            tab.value = next;
        }
    },
);

onMounted(() => {
    syncProfileFromUser();
});

watch(
    () => authStore.user,
    () => {
        if (!profileLoading.value) {
            syncProfileFromUser();
        }
    },
);

useHead({
    title: 'Личный кабинет - Шелковица',
    meta: [
        {
            name: 'description',
            content: 'Личный кабинет: профиль и заказы интернет-магазина «Шелковица».',
        },
        { name: 'robots', content: 'noindex, nofollow' },
    ],
});
</script>

<template>
    <div class="account-page">
        <h1 class="text-h6 mb-4">Личный кабинет</h1>

        <v-tabs v-model="tab" align-tabs="start" color="red-accent-4" class="mb-6">
            <v-tab value="orders">Заказы</v-tab>
            <v-tab value="profile">Профиль</v-tab>
        </v-tabs>

        <AccountOrdersList v-if="tab === 'orders'" />

        <div v-else class="account-page__profile">
            <div class="account-page__card">
                <div class="text-h6 mb-4">Мои данные</div>
                <s-form button-label="Сохранить" :loading="profileLoading" @submit="saveProfile">
                    <div class="account-page__form">
                        <div class="account-page__mail">
                            <div class="account-page__mail-label">Email</div>
                            <div class="account-page__mail-value">{{ profile.mail || '—' }}</div>
                        </div>
                        <s-input
                            v-model="profile.fio"
                            class="s-input"
                            required
                            placeholder="Фамилия и имя"
                            icon="account-outline"
                            :custom-rules="fioValidation"
                            @blur="onFioBlur"
                        />
                        <s-input
                            v-model="profile.tel"
                            v-maska="'+7 (###) ###-##-##'"
                            class="s-input"
                            type="phone"
                            placeholder="Номер телефона (необязательно)"
                            icon="phone"
                            :custom-rules="telOptionalValidation"
                        />
                    </div>
                </s-form>
            </div>

            <div class="account-page__card">
                <div class="text-h6 mb-4">Смена пароля</div>
                <s-form
                    :key="passwordFormKey"
                    button-label="Сменить пароль"
                    :loading="passwordLoading"
                    @submit="changePassword"
                >
                    <div class="account-page__form">
                        <s-input
                            v-model="passwordForm.currentPassword"
                            class="s-input"
                            placeholder="Текущий пароль"
                            type="password"
                            icon="lock-outline"
                            required
                        />
                        <s-input
                            v-model="passwordForm.password"
                            class="s-input"
                            placeholder="Новый пароль"
                            type="password"
                            icon="lock-outline"
                            required
                            :min-length="8"
                            :custom-rules="newPasswordValidation"
                        />
                        <s-input
                            v-model="passwordForm.rePassword"
                            class="s-input"
                            placeholder="Повторите новый пароль"
                            type="password"
                            icon="lock-outline"
                            required
                            :min-length="8"
                            :custom-rules="rePasswordValidation"
                        />
                    </div>
                </s-form>
            </div>
        </div>
    </div>
</template>

<style lang="scss">
.account-page {
    width: 100%;

    &__profile {
        display: flex;
        flex-direction: column;
        gap: 24px;
        max-width: 600px;
    }

    &__card {
        box-shadow: 0px 4px 6px 0px rgba(34, 60, 80, 0.2);
        border-radius: 12px;
        padding: 20px;
        background: #fff;
    }

    &__form {
        display: flex;
        flex-direction: column;
        gap: 20px;
    }

    &__mail {
        padding: 4px 0 2px;
    }

    &__mail-label {
        font-size: 12px;
        opacity: 0.65;
        margin-bottom: 4px;
    }

    &__mail-value {
        font-size: 15px;
        word-break: break-all;
    }

    .actions {
        margin-top: 20px;
        display: flex;
        justify-content: flex-end;
    }
}
</style>
