<script setup>
const props = defineProps({
    modelValue: {
        type: Number,
        default: 1,
    },
    label: {
        type: String,
        default: '',
    },
    max: {
        type: Number,
        default: 1000,
    },
    // В корзине на количестве 1 минус становится удалением строки
    removable: {
        type: Boolean,
        default: false,
    },
});

const emit = defineEmits(['update:model-value', 'remove']);

const count = computed({
    get: () => props.modelValue,
    set: (val) => emit('update:model-value', val > props.max ? props.max : val),
});

const isRemove = computed(() => props.removable && props.modelValue <= 1);

function decrease() {
    if (isRemove.value) {
        emit('remove');
        return;
    }
    if (props.modelValue > 1) {
        count.value = props.modelValue - 1;
    }
}
</script>

<template>
    <div class="s-count">
        <div v-if="label" class="s-count__label">
            {{ label }}
        </div>
        <div class="s-count-input">
            <vs-button
                size="small"
                class="s-count-input__less"
                :disabled="!isRemove && count <= 1"
                :aria-label="isRemove ? 'Удалить товар' : 'Уменьшить количество'"
                @click="decrease"
            >
                <i
                    v-if="isRemove"
                    class="mdi-delete-outline mdi v-icon notranslate s-count-input__remove"
                />
                <span v-else class="s-count-input__glyph">−</span>
            </vs-button>
            <vs-input
                v-model="count"
                class="s-count-input__input"
                type="number"
                width="20px"
                readonly
            />
            <vs-button
                size="small"
                class="s-count-input__more"
                :disabled="count >= max"
                aria-label="Увеличить количество"
                @click="count < max ? (count += 1) : void 0"
            >
                <span class="s-count-input__glyph">+</span>
            </vs-button>
        </div>
    </div>
</template>

<style lang="scss" scoped>
.s-count-input {
    display: flex;
    gap: 4px;
    align-items: center;
    position: relative;
    margin-left: 10px;
    margin-right: 10px;

    ::v-deep(.s-count-input__input) {
        width: 60px !important;
        padding-left: 22px;
        padding-right: 10px;
    }

    // Один и тот же квадрат у «−», «+» и удаления, иначе круг скачет при смене знака
    :deep(.s-count-input__less.vs-button__size--small),
    :deep(.s-count-input__more.vs-button__size--small) {
        width: 28px;
        height: 28px;
        min-width: 28px;
    }

    :deep(.s-count-input__less.vs-button__size--small .vs-button__content),
    :deep(.s-count-input__more.vs-button__size--small .vs-button__content) {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        line-height: 1;
    }

    :deep(.s-count-input__glyph) {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        font-size: 18px;
        line-height: 18px;
    }

    &__less {
        position: absolute;
        top: 50%;
        left: 0;
        transform: translate(-50%, -50%);
    }

    &__more {
        position: absolute;
        top: 50%;
        right: 0;
        transform: translate(35%, -50%);
    }

    &__remove {
        width: 20px;
        height: 20px;
        min-width: 20px;
        font-size: 20px;

        &::before {
            font-size: 20px;
            line-height: 20px;
            width: 20px;
            height: 20px;
        }
    }
}

.s-count {
    display: flex;
    gap: 4px;
    align-items: center;
}
</style>
