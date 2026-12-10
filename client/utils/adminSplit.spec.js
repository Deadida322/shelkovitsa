import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file) => readFileSync(resolve(process.cwd(), file), 'utf8');

describe('граница бандла админки', () => {
    it('вкладки админки подключаются отдельными чанками', () => {
        const page = read('pages/admin.vue');
        expect(page).toContain("layout: 'admin'");
        expect(page).toContain('defineAsyncComponent');
        expect(page).not.toMatch(/import\s+\w+\s+from\s+'@\/components\/admin/);
    });

    it('общий сканер компонентов пропускает папку admin', () => {
        expect(read('nuxt.config.ts')).toContain("'**/admin/**'");
    });

    it('layout витрины не импортирует экраны админки', () => {
        expect(read('layouts/default.vue')).not.toContain('components/admin');
    });
});
