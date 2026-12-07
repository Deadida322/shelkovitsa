<script setup>
/** Совместимость со старыми ссылками; редирект в nuxt.config → /account?tab=orders */
definePageMeta({
    middleware: ['user'],
});
</script>

<template>
    <div />
</template>
