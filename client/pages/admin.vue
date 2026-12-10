<script setup>
definePageMeta({
    middleware: ['auth'],
    layout: 'admin',
});

const route = useRoute();
const router = useRouter();
const tabs = ['products', 'orders', 'categories'];
const tab = ref(tabs.includes(route.query.tab) ? route.query.tab : 'products');
const panels = {
    products: defineAsyncComponent(() => import('@/components/admin/products.vue')),
    categories: defineAsyncComponent(() => import('@/components/admin/categories.vue')),
    orders: defineAsyncComponent(() => import('@/components/admin/orders.vue')),
};
const activePanel = computed(() => panels[tab.value]);

watch(tab, (value) => {
    if (route.query.tab === value) {
        return;
    }
    router.replace({
        query: {
            ...route.query,
            tab: value === 'products' ? undefined : value,
        },
    });
});

watch(
    () => route.query.tab,
    (value) => {
        const next = tabs.includes(value) ? value : 'products';
        if (tab.value !== next) {
            tab.value = next;
        }
    },
);

watch(
    () => route.query.articleId,
    (value) => {
        if (value && tab.value !== 'products') {
            tab.value = 'products';
        }
    },
    { immediate: true },
);
</script>

<template>
    <div class="admin-page">
        <h2 class="text-h6 mt-4">Администрирование продуктов</h2>
        <v-card class="v-card mt-4">
            <v-tabs v-model="tab" align-tabs="start" color="red-accent-4">
                <v-tab value="products">Продукты</v-tab>
                <v-tab value="categories">Категории</v-tab>
                <v-tab value="orders">Заказы</v-tab>
            </v-tabs>
            <v-card-text>
                <component :is="activePanel" />
            </v-card-text>
        </v-card>
    </div>
</template>

<style lang="scss" scoped>
.about-page {
    @media screen and (max-width: 600px) {
        margin-top: -80px;
    }

    &__advantages {
        display: flex;
        flex-direction: column;
        gap: 24px;
    }
}
</style>
