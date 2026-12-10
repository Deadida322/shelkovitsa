<script setup>
import useVuelidate from '@vuelidate/core';
import {
    email as emailFunc,
    helpers,
    minLength as minLengthFunc,
    required as requiredFunc,
} from '@vuelidate/validators';
import useComponentValue from '~/composables/componentValue';

defineOptions({ inheritAttrs: false });

const props = defineProps({
    modelValue: {
        required: true,
        default: '',
        type: [String, Number],
    },
    required: {
        type: Boolean,
        default: false,
    },
    icon: {
        type: String,
        default: '',
    },
    email: {
        type: Boolean,
        default: false,
    },
    customRules: {
        type: Object,
        default: () => {},
    },
    minLength: {
        type: Number,
        required: false,
    },
});

const emit = defineEmits(['update:model-value']);
const attrs = useAttrs();
const { modelValue, required, icon, email, customRules, minLength } = toRefs(props);
const passwordVisible = ref(false);
const isPassword = computed(() => attrs.type === 'password');
const componentValue = useComponentValue({ modelValue, emit });

const rules = computed(() => ({
    ...customRules.value,
    required: required.value ? helpers.withMessage('Укажите поле', requiredFunc) : true,
    email: email.value ? helpers.withMessage('Неверный формат почты', emailFunc) : true,
    minLength: minLength.value
        ? helpers.withMessage(`Минимум ${minLength.value} символов`, minLengthFunc(minLength))
        : true,
}));

const $v = useVuelidate(rules, componentValue);
const computedErrors = computed(() =>
    $v.value.$dirty ? $v.value.$errors?.[0]?.$message : undefined,
);

function onBlur() {
    $v.value.$touch();
    $v.value.$validate();
}

function onInput() {
    if ($v.value.$dirty) {
        $v.value.$validate();
    }
}
const inputState = computed(() => (computedErrors.value ? 'danger' : undefined));

const vsInputAttrs = computed(() => {
    const result = { ...attrs };
    for (const key of ['color', 'state']) {
        const value = result[key];
        if (value === '' || value == null) {
            delete result[key];
        }
    }
    if (isPassword.value) {
        result.type = passwordVisible.value ? 'text' : 'password';
    }
    return result;
});

function togglePassword() {
    passwordVisible.value = !passwordVisible.value;
}
</script>

<template>
    <div class="s-input-field">
        <vs-input
            v-model="componentValue"
            class="s-input"
            :class="{ 's-input--password': isPassword }"
            :state="inputState"
            placeholder="Ваш логин"
            v-bind="vsInputAttrs"
            @blur="onBlur"
            @input="onInput"
        >
            <template v-if="icon" #icon>
                <v-icon>{{ `mdi-${icon}` }}</v-icon>
            </template>
            <template v-if="computedErrors" #message-danger>
                {{ computedErrors }}
            </template>
        </vs-input>
        <button
            v-if="isPassword"
            type="button"
            class="s-input-field__eye"
            :aria-label="passwordVisible ? 'Скрыть пароль' : 'Показать пароль'"
            :title="passwordVisible ? 'Скрыть пароль' : 'Показать пароль'"
            @mousedown.prevent
            @click="togglePassword"
        >
            <v-icon size="small">
                {{ passwordVisible ? 'mdi-eye-off-outline' : 'mdi-eye-outline' }}
            </v-icon>
        </button>
    </div>
</template>

<style lang="scss" scoped>
.s-input-field {
    position: relative;
    width: 100%;
}

.s-input--password :deep(.vs-input__original) {
    padding-right: 36px;
}

.s-input-field__eye {
    position: absolute;
    top: 0;
    right: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 38px;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
    opacity: 0.65;

    &:hover {
        opacity: 1;
    }
}
</style>
