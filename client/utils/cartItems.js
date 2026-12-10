/** Добавляет позицию. Тот же productId увеличивает amount, новый — дописывается в конец. */
export function insertCartItem(items, item) {
    const next = items.map((entry) => ({ ...entry }));
    const index = next.findIndex((entry) => entry.productId === item.productId);
    if (index === -1) {
        next.push({ ...item });
        return next;
    }
    next[index] = {
        ...next[index],
        ...item,
        amount: next[index].amount + item.amount,
    };
    return next;
}

/**
 * Актуальная корзина с сервера плюс добавление, которое не успело сохраниться,
 * плюс добавления, которые пользователь уже нажал, но запрос ещё не отправил.
 */
/** Сколько можно выставить в окне корзины: известный остаток, иначе не выше уже выбранного. */
export function cartLineMax(item) {
    const max = Number(item?.maxAmount);
    if (Number.isFinite(max) && max >= 0) return max;
    const amount = Number(item?.amount);
    return Number.isFinite(amount) && amount >= 1 ? amount : 1;
}

export function combineWithLatest(serverItems, item, queued = []) {
    return queued.reduce(
        (acc, queuedItem) => insertCartItem(acc, queuedItem),
        insertCartItem(serverItems ?? [], item),
    );
}
