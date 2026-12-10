<script setup>
const authStore = useAuthStore();

await authStore.getMe();
</script>

<template>
    <div class="shelkovitsa-main">
        <s-header />
        <div class="shelkovitsa-body">
            <div class="shelkovitsa-body__main">
                <slot />
            </div>
        </div>
        <s-footer class="mt-12" />
    </div>
</template>

<style lang="scss">
.shelkovitsa-main {
    overflow-x: clip;
    max-width: 100%;
}

.shelkovitsa-body {
    min-height: calc(100vh - 400px);
    margin-top: 100px;
    padding: 0 160px;
    display: flex;
    gap: 40px;
    width: 100%;
    max-width: 100%;
    box-sizing: border-box;

    @media screen and (max-width: 1200px) {
        padding: 0 8px;
    }

    &__main {
        width: 100%;
    }
}
</style>
