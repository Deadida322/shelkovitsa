import { describe, expect, it } from 'vitest';
import { cartLineMax, combineWithLatest, insertCartItem } from './cartItems';

const serverItem = { productId: 1, amount: 1, name: 'Уже в корзине' };
const added = { productId: 2, amount: 1, name: 'Новый' };

describe('combineWithLatest', () => {
    it('кладёт новый товар поверх актуальной корзины', () => {
        expect(combineWithLatest([serverItem], added)).toEqual([serverItem, added]);
    });

    it('после оформленного заказа в пустой корзине остаётся только новый товар', () => {
        expect(combineWithLatest([], added)).toEqual([added]);
    });

    it('тот же товар увеличивает количество, а не заменяет строку', () => {
        expect(
            combineWithLatest([{ productId: 5, amount: 2, name: 'Трусы' }], {
                productId: 5,
                amount: 1,
                name: 'Трусы',
            }),
        ).toEqual([{ productId: 5, amount: 3, name: 'Трусы' }]);
    });

    it('сохраняет добавления, которые ещё стоят в очереди', () => {
        const queued = { productId: 3, amount: 1, name: 'Третий' };
        expect(combineWithLatest([serverItem], added, [queued])).toEqual([
            serverItem,
            added,
            queued,
        ]);
    });
});

describe('cartLineMax', () => {
    it('не даёт выбрать больше остатка', () => {
        expect(cartLineMax({ amount: 1, maxAmount: 2 })).toBe(2);
    });

    it('без остатка не поднимает потолок до тысячи', () => {
        expect(cartLineMax({ amount: 1 })).toBe(1);
        expect(cartLineMax({ amount: 1, maxAmount: 0 })).toBe(0);
    });
});

describe('insertCartItem', () => {
    it('не меняет исходный массив', () => {
        const items = [serverItem];
        insertCartItem(items, added);
        expect(items).toEqual([serverItem]);
    });
});
