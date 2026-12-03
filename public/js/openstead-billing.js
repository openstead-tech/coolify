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
const organizationLimits = [
    ['workspaces', 'Workspace / team', ''],
    ['projects', 'Projects', ''],
    ['seats', 'Seats', ''],
    ['environmentsPerProject', 'Environments per project', ''],
    ['buildConcurrency', 'Concurrent application builds', ''],
];
const planDetails = [...organizationLimits, ...allowances, ['logDays', 'Log retention', ' days']];
const usageLabels = { environmentsPerProject: 'Most environments in a project' };
const format = (amount, unit) => typeof amount === 'number' && Number.isFinite(amount)
    ? number.format(amount) + unit : amount === null ? 'Unlimited' : '—';

export function openBillingDestination(value, kind) {
    const url = new URL(value);
    const hostname = kind === 'portal' ? 'billing.stripe.com' : 'checkout.stripe.com';
    if (url.origin !== 'https://' + hostname || url.username || url.password) {
        throw new Error('Stripe returned an invalid billing link.');
    }
    location.assign(url.href);
}

export function renderBilling(root, billing, pending, actions) {
    const select = key => root.querySelector('[data-billing-' + key + ']');
    if (billing.billingModel !== 'hobby_pro') throw new Error('Hobby and Pro billing is unavailable.');
    const paidUntil = billing.paidUntil && new Date(billing.paidUntil).toLocaleDateString();
    let subscription = billing.plan === 'pro' ? 'Openstead Pro is active.'
        : billing.trial?.active ? 'Pro access through your signup trial.' : 'You’re on Hobby.';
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
    const trial = billing.trial;
    select('trial').hidden = !trial;
    const unlock = select('trial-unlock');
    unlock.hidden = !(trial?.status === 'limited' && actions.unlock);
    unlock.onclick = actions.unlock ?? null;
    if (trial) {
        const descriptions = {
            limited: 'Limited Trial. Connect your GitHub account to unlock private links and dedicated IPs.',
            full: 'Full Trial. Upgrade to keep Pro services online after your trial.',
            unverified: 'Verify your email to use your Pro trial.',
            expired: 'Your Pro trial ended. Upgrade to run services that require Pro.',
            exhausted: 'Your Pro trial credit is used up. Upgrade to run services that require Pro.',
        };
        select('trial-status').textContent = descriptions[trial.status] ?? '';
        select('trial-usage').textContent = usd.format(Number(trial.used)) + ' of ' + usd.format(Number(trial.budget))
            + ' in metered usage. Ends ' + new Date(trial.endsAt).toLocaleDateString() + ' or when your credit runs out.';
    }
    select('sandbox').hidden = billing.mode !== 'sandbox';

    for (const id of ['hobby', 'pro']) {
        const plan = billing.plans.find(item => item.id === id);
        const card = root.querySelector(`[data-billing-plan="${id}"]`);
        card.querySelector('[data-billing-current]').hidden = billing.plan !== id;
        card.querySelector('[data-billing-price]').textContent = plan.monthlyPrice === null
            ? 'Unavailable' : usd.format(Number(plan.monthlyPrice));
        const rows = planDetails.filter(([key]) => Object.hasOwn(plan, key)).map(([key, label, unit]) => {
            const row = createElement('div', null, 'flex flex-wrap items-center justify-between gap-2 py-2 text-[12px]');
            row.append(createElement('dt', label, 'text-neutral-500 dark:text-fg-dim'), createElement('dd', format(plan[key], unit), 'font-medium'));
            return row;
        });
        card.querySelector('[data-billing-allowances]').replaceChildren(...rows);
    }
    const checkout = select('checkout');
    checkout.hidden = billing.plan === 'pro' || !billing.checkoutAvailable || pending;
    checkout.onclick = actions.checkout;
    const testCheckout = select('sandbox-checkout');
    testCheckout.hidden = !billing.sandboxCheckoutAvailable;
    testCheckout.onclick = actions.sandboxCheckout;
    const portal = select('portal');
    portal.hidden = !billing.portalAvailable;
    portal.onclick = actions.portal;

    const seats = select('seats');
    seats.hidden = typeof billing.members !== 'number' || typeof billing.pendingInvitations !== 'number';
    if (!seats.hidden) {
        seats.textContent = `${number.format(billing.members)} workspace members · ${number.format(billing.pendingInvitations)} pending invitations`;
    }
    select('usage').replaceChildren(table(['Resource', 'Used', 'Included'],
        [...organizationLimits, ...allowances].filter(([key]) => Object.hasOwn(billing.limits, key))
            .map(([key, label, unit]) => [usageLabels[key] ?? label, format(billing.usage[key], unit), format(billing.limits[key], unit)])));
    select('content').hidden = false;
    root.hidden = false;
}
