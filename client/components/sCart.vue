<script setup>
import { useCartStore, useFiltersStore, useMappingStore } from '#imports';
import { watch } from 'vue';
import { cartLineMax } from '~/utils/cartItems';
import { formatRub } from '~/utils/money';

const cartStore = useCartStore();
const filtersStore = useFiltersStore();
const mapps = useMappingStore();
const opened = ref(false);
const config = useRuntimeConfig();
const base = config.public.apiBase;
const { $api } = useNuxtApp();
const toggle = () => (opened.value = !opened.value);

function onAmountChange(index, amount) {
    const item = cartStore.cart[index];
    if (!item || item.amount === amount) return;
    item.amount = amount;
    cartStore.syncCart();
}

function onRemove(index) {
    cartStore.removeItem(index);
}

async function refreshStock() {
    let changed = false;
    await Promise.all(
        cartStore.cart.map(async (item) => {
            const productArticleId = Number(item.id);
            if (!productArticleId || !item.productColorId || !item.productSizeId) return;
            try {
                const product = await $api('/api/product', {
                    query: {
                        productArticleId,
                        productColorId: item.productColorId,
                        productSizeId: item.productSizeId,
                    },
                });
                if (typeof product?.amount !== 'number') return;
                item.maxAmount = product.amount;
                if (product.amount >= 1 && item.amount > product.amount) {
                    item.amount = product.amount;
                    changed = true;
                }
            } catch {
                // Остаток не обновился — плюс не поднимется выше уже выбранного
            }
        }),
    );
    if (changed) cartStore.syncCart();
}

watch(opened, (isOpened) => {
    if (isOpened) refreshStock();
});

function handleImageError(event) {
    console.error('Ошибка загрузки изображения в корзине:', event.target.src);
}

function goToCheckout() {
    if (!cartStore.cart.length) {
        return;
    }
    navigateTo('/deliver');
    opened.value = false;
}

function clearCart() {
    if (!cartStore.cart.length) {
        return;
    }
    cartStore.clearCart();
}
</script>

<template>
    <div
        class="s-cart"
        :class="{
            's-cart_opened': opened,
        }"
    >
        <div class="s-cart__header header" @click="toggle">
            <v-badge :content="cartStore.cart.length">
                <v-icon>mdi-cart-outline</v-icon>
            </v-badge>
            <div class="header__text">
                <div class="header__title">ВАША КОРЗИНА</div>
                <div class="header__icon aling-self-end">
                    <v-icon v-if="opened">mdi-chevron-down</v-icon>
                    <v-icon v-else>mdi-chevron-up</v-icon>
                </div>
            </div>
        </div>
        <div class="s-cart__body">
            <template v-if="cartStore.cart.length">
                <div
                    v-for="(item, index) in cartStore.cart"
                    :key="item.productId || index"
                    class="s-cart__item cart-item"
                >
                    <v-img
                        max-width="64px"
                        height="64px"
                        cover
                        width="64px"
                        class="cart-item__image"
                        :rounded="8"
                        :src="`${base}/static/${item.logo}`"
                        @error="handleImageError"
                    />
                    <div class="cart-item__text">
                        <div v-if="item.id" class="cart-item__title">
                            <Nuxt-link :to="`/catalog/${item.id}`">
                                {{ item.name }}
                            </Nuxt-link>
                        </div>
                        <div v-else class="cart-item__title">
                            {{ item.name }}
                        </div>
                        <div class="cart-item__subtitle">
                            {{ mapps.colors[item.productColorId] }} /
                            {{ mapps.sizes[item.productSizeId] }}
                        </div>
                    </div>
                    <div class="cart-item__actions text-center">
                        <div class="cart-item__count align-center">
                            <s-count-input
                                :model-value="item.amount"
                                removable
                                :max="cartLineMax(item)"
                                @update:model-value="onAmountChange(index, $event)"
                                @remove="onRemove(index)"
                            />
                        </div>
                        <div class="cart-item__price mt-2">
                            <span>{{ formatRub(item.price * item.amount) }}</span>
                        </div>
                    </div>
                </div>
            </template>
            <template v-else>
                Добавьте
                <nuxt-link class="link" :to="{ path: '/catalog', query: filtersStore.toQuery() }">
                    товары
                </nuxt-link>
                в корзину
            </template>
        </div>
        <div class="s-cart__actions d-flex justify-end pt-4">
            <vs-button type="flat" :disabled="!cartStore.cart.length" @click="clearCart">
                Очистить
            </vs-button>
            <vs-button :disabled="!cartStore.cart.length" @click="goToCheckout">Заказать</vs-button>
        </div>
    </div>
</template>

<style scoped lang="scss">
.link {
    color: $primary;
}

.s-cart {
    display: flex;
    position: fixed;
    z-index: 1000;
    bottom: 0;
    right: 20px;
    width: 400px;
    box-shadow: 0px 0px 6px 0px rgba(34, 60, 80, 0.2);
    background-color: white;
    border-radius: 12px 12px 0px 0;
    padding: 20px;
    flex-direction: column;
    transition: 0.3s all ease-in;
    transform: translateY(calc(100% - 60px));

    @media screen and (max-width: 1200px) {
        width: 400px;
    }

    @media screen and (max-width: 800px) {
        padding: 14px 12px;
        transform: translateY(calc(100% - 56px));
        right: 0;
        left: 0;
        width: auto;
    }

    &_opened {
        transform: translate(0);
    }

    &__item {
        margin-bottom: 20px;
        display: flex;
        justify-content: flex-start;
        align-items: center;
    }

    &__body {
        padding-top: 20px;
        max-height: 300px;
        overflow-y: auto;
    }
}

.header {
    display: flex;
    gap: 20px;
    width: 100%;
    cursor: pointer;

    &__text {
        display: flex;
        width: 100%;
        justify-content: space-between;
    }
}

.cart-item {
    gap: 12px;

    &__image {
        border-radius: 8px;
    }

    &__subtitle {
        margin-top: 4px;
        color: #6c5151;
        font-size: 10px;
    }

    &__text {
        width: 100%;
    }

    &__count {
        display: flex;
        gap: 4px;
    }

    &__price {
        white-space: nowrap;

        span {
            color: $primary;
            white-space: nowrap;
        }
    }
}

::v-deep(.count__input) {
    width: 40px !important;
}
</style>
