import { defineStore } from 'pinia';

export const useMappingStore = defineStore('mapping', () => {
    const colors = ref({});
    const sizes = ref({});
    const plainColors = ref([]);
    const plainSizes = ref([]);
    const { $api } = useNuxtApp();
    const getColors = () => {
        $api('/api/product-color')
            .then((res) => {
                plainColors.value = Array.isArray(res) ? res : [];
                const map = {};
                plainColors.value.forEach((item) => (map[item.id] = item.name));
                colors.value = map;
            })
            .catch(() => {
                plainColors.value = [];
                colors.value = {};
            });
    };

    const getSizes = () => {
        $api('/api/product-size')
            .then((res) => {
                plainSizes.value = Array.isArray(res) ? res : [];
                const map = {};
                plainSizes.value.forEach((item) => (map[item.id] = item.name));
                sizes.value = map;
            })
            .catch(() => {
                plainSizes.value = [];
                sizes.value = {};
            });
    };

    return {
        sizes,
        colors,
        plainColors,
        plainSizes,
        getColors,
        getSizes,
    };
});
