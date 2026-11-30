import { createElement, table } from './openstead-ui.js';

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const usd = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });
const allowances = [
    ['cpu', 'Reserved CPU', ' vCPU'],
    ['memoryMb', 'Reserved memory', ' MiB'],
    ['storageGb', 'Persistent storage', ' GB'],
    ['alwaysOnServices', 'Always-on services', ''],
    ['buildMinutes', 'Monthly build minutes', ' min'],
    ['freeInstanceHours', 'Monthly Hobby runtime', ' hours'],
];
const planDetails = [...allowances, ['seats', 'Seats', ''], ['logDays', 'Log retention', ' days']];
const format = (amount, unit) => typeof amount === 'number' && Number.isFinite(amount)
    ? number.format(amount) + unit : '—';

export function openBillingDestination(value, kind) {
    const url = new URL(value);
    const hostname = kind === 'checkout' ? 'checkout.stripe.com' : 'billing.stripe.com';
    if (url.origin !== 'https://' + hostname || url.username || url.password) {
        throw new Error('Stripe returned an invalid billing link.');
    }
    location.assign(url.href);
}

export function renderBilling(root, billing, pending, actions) {
    const select = key => root.querySelector('[data-billing-' + key + ']');
    if (billing.billingModel !== 'hobby_pro') throw new Error('Hobby and Pro billing is unavailable.');
    const paidUntil = billing.paidUntil && new Date(billing.paidUntil).toLocaleDateString();
    let subscription = billing.plan === 'pro' ? 'Openstead Pro is active.' : 'You’re on Hobby.';
    if (billing.legacyPaymentPending) {
        subscription += ' An earlier payment needs review before you can upgrade.';
    } else if (pending && billing.plan !== 'pro') {
        subscription = 'Stripe is confirming your payment. This page will refresh shortly.';
    } else if (billing.cancelAtPeriodEnd && billing.plan === 'pro' && paidUntil) {
        subscription = 'Pro ends on ' + paidUntil + '. Your plan then returns to Hobby.';
    } else if (['past_due', 'unpaid'].includes(billing.status)) {
        subscription += ' A payment is outstanding. Update your payment method in Stripe.';
    } else if (billing.plan === 'pro' && paidUntil) {
        subscription += ' Paid through ' + paidUntil + '.';
    } else if (!billing.checkoutAvailable && !billing.portalAvailable) {
        subscription += ' Stripe checkout is currently unavailable.';
    }
    select('subscription').textContent = subscription;
    select('sandbox').hidden = billing.mode !== 'sandbox';

    for (const id of ['hobby', 'pro']) {
        const plan = billing.plans.find(item => item.id === id);
        const card = root.querySelector(`[data-billing-plan="${id}"]`);
        card.querySelector('[data-billing-current]').hidden = billing.plan !== id;
        card.querySelector('[data-billing-price]').textContent = plan.monthlyPrice === null
            ? 'Unavailable' : usd.format(Number(plan.monthlyPrice));
        const rows = planDetails.filter(([key]) => typeof plan[key] === 'number').map(([key, label, unit]) => {
            const row = createElement('div', null, 'flex flex-wrap items-center justify-between gap-2 py-2 text-[12px]');
            row.append(createElement('dt', label, 'text-neutral-500 dark:text-fg-dim'), createElement('dd', format(plan[key], unit), 'font-medium'));
            return row;
        });
        card.querySelector('[data-billing-allowances]').replaceChildren(...rows);
    }
    const checkout = select('checkout');
    checkout.hidden = billing.plan === 'pro' || !billing.checkoutAvailable || pending;
    checkout.onclick = actions.checkout;
    const portal = select('portal');
    portal.hidden = !billing.portalAvailable;
    portal.onclick = actions.portal;

    select('usage').replaceChildren(table(['Resource', 'Used', 'Included'],
        allowances.filter(([key]) => typeof billing.limits[key] === 'number')
            .map(([key, label, unit]) => [label, format(billing.usage[key], unit), format(billing.limits[key], unit)])));
    select('content').hidden = false;
    root.hidden = false;
}
