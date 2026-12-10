// A family's Futures registration. Created by the site when they start checkout (Payment: Pending)
// and updated by Stripe (Paid, Expired, Refunded). Status says whether the player is still in the
// program (studio/shared/enrollment.ts): staff use Remove from program (with a full, partial or no
// refund), Put back in the program and Move to another group or session (studio/components/RemoveRegistration.tsx). Staff also add notes.
// Ids contain a dot, so they're hidden from anonymous reads of the dataset.
import { defineField, defineType } from 'sanity';
import { CreditCardIcon } from '@sanity/icons/CreditCard';

export const PAYMENT_OPTIONS = [
  { title: 'Paid', value: 'paid' },
  { title: 'Pending (checkout started)', value: 'pending' },
  { title: 'Expired (checkout not finished)', value: 'expired' },
  { title: 'Failed', value: 'failed' },
  { title: 'Refunded', value: 'refunded' },
  { title: 'Partly refunded', value: 'partiallyRefunded' },
];
export const STATUS_OPTIONS = [
  { title: 'Enrolled', value: 'enrolled' },
  { title: 'Removed from the program', value: 'removed' },
];
const ro = (name: string, title: string, type = 'string', extra: Record<string, unknown> = {}) =>
  defineField({ name, title, type, readOnly: true, ...extra } as never);

export const futuresRegistration = defineType({
  name: 'futuresRegistration',
  title: 'Futures registration',
  type: 'document',
  // Edits save straight away (no drafts or Publish step): these never appear on the site.
  liveEdit: true,
  icon: CreditCardIcon,
  fieldsets: [
    { name: 'player', title: 'Player' },
    { name: 'parent', title: 'Parent and emergency contact' },
    { name: 'payment', title: 'Payment', options: { collapsible: true, collapsed: true } },
    { name: 'waiver', title: 'Waivers', options: { collapsible: true, collapsed: true } },
    { name: 'removal', title: 'Removal', options: { collapsible: true, collapsed: false }, hidden: ({ document }) => !document?.removedAt },
  ],
  fields: [
    ro('status', 'Status', 'string', {
      options: { list: STATUS_OPTIONS },
      description: 'Empty means enrolled once paid. Use Remove from program (the menu at the bottom) to take a player out, with or without a refund.',
    }),
    ro('payment', 'Payment', 'string', { options: { list: PAYMENT_OPTIONS }, description: 'Updated by Stripe. To refund one registration, use Remove from program; refunds made in the Stripe dashboard also update this.' }),
    ro('sessionName', 'Session'),
    defineField({ name: 'session', title: 'Session (link)', type: 'reference', to: [{ type: 'futuresSession' }], weak: true, readOnly: true }),
    defineField({ name: 'notes', title: 'Internal notes', type: 'text', rows: 3, description: 'Only staff see these.' }),
    ro('playerFirst', 'First name', 'string', { fieldset: 'player' }),
    ro('playerLast', 'Last name', 'string', { fieldset: 'player' }),
    ro('birthDate', 'Birth date', 'date', { fieldset: 'player' }),
    ro('gender', 'Gender', 'string', { fieldset: 'player' }),
    ro('groupLabel', 'Session age group', 'string', { fieldset: 'player', description: 'The age group of the session they joined (its own class times), e.g. U4 to U5. Empty for a session with one group.' }),
    ro('groupKey', 'Session age group key', 'string', { hidden: true }),
    ro('ageGroup', 'Age group', 'string', { fieldset: 'player', description: 'US Soccer age group for the season (Aug 1 to Jul 31), worked out from the birth date when they registered.' }),
    ro('season', 'Season', 'string', { fieldset: 'player', description: 'e.g. 2026-27.' }),
    ro('ageNumber', 'Age number', 'number', { hidden: true }),
    ro('seasonEnd', 'Season end year', 'number', { hidden: true }),
    ro('medical', 'Allergies or medical notes', 'text', { fieldset: 'player' }),
    ro('parentName', 'Parent name', 'string', { fieldset: 'parent' }),
    ro('email', 'Email', 'string', { fieldset: 'parent' }),
    ro('phone', 'Phone', 'string', { fieldset: 'parent' }),
    ro('emergencyName', 'Emergency contact', 'string', { fieldset: 'parent' }),
    ro('emergencyPhone', 'Emergency phone', 'string', { fieldset: 'parent' }),
    ro('listPrice', 'Session price ($)', 'number', { fieldset: 'payment', description: 'The session\'s price for this player\'s age group.' }),
    ro('savings', 'Multi-session savings ($)', 'number', { fieldset: 'payment', description: 'This session\'s share of the savings for registering the player for several sessions at once.' }),
    ro('amount', 'Price after savings ($)', 'number', { fieldset: 'payment' }),
    ro('amountPaid', 'Paid ($)', 'number', { fieldset: 'payment', description: 'What was paid for this registration.' }),
    ro('orderId', 'Checkout', 'string', { fieldset: 'payment', description: 'Registrations paid together in one checkout share this.' }),
    ro('orderTotal', 'Checkout total ($)', 'number', { fieldset: 'payment', description: 'Everything paid in that checkout, for all players and sessions.' }),
    ro('receivedAt', 'Started', 'datetime', { fieldset: 'payment' }),
    ro('paidAt', 'Paid at', 'datetime', { fieldset: 'payment' }),
    ro('balanceDue', 'Balance due ($)', 'number', { fieldset: 'payment', description: 'The price difference from a move that the family still has to pay. They were emailed a link to pay it.', hidden: ({ value }: { value?: number }) => !value }),
    ro('balancePaidAt', 'Balance paid at', 'datetime', { fieldset: 'payment', hidden: ({ value }: { value?: string }) => !value }),
    ro('balancePaymentIntent', 'Stripe payment id (balance)', 'string', { fieldset: 'payment', hidden: ({ value }: { value?: string }) => !value }),
    ro('priceWaived', 'Waived ($)', 'number', { fieldset: 'payment', description: 'Price differences from moves that the club waived.', hidden: ({ value }: { value?: number }) => !value }),
    ro('balanceToken', 'Balance link key', 'string', { hidden: true }),
    // The latest move asked for in the Studio, while the site carries it out (enrollment.ts).
    ro('move', 'Move request', 'object', {
      hidden: true,
      fields: ['state', 'requestedAt', 'requestedBy', 'reason', 'note', 'difference', 'error'].map((name) => ({ name, type: 'string' }))
        .concat([{ name: 'notify', type: 'boolean' }, { name: 'reopen', type: 'boolean' }, { name: 'refund', type: 'number' },
          { name: 'to', type: 'object', fields: [{ name: 'session', type: 'string' }, { name: 'group', type: 'string' }] }] as never),
    }),
    ro('amountRefunded', 'Refunded ($)', 'number', { fieldset: 'payment', description: 'Refunded for this registration through Remove from program or a full refund in Stripe.' }),
    ro('refundedAt', 'Refunded at', 'datetime', { fieldset: 'payment' }),
    ro('otherRefunds', 'Refunded in Stripe, not assigned ($)', 'number', { fieldset: 'payment', description: 'Partial refunds made in the Stripe dashboard for this checkout, not tied to one registration.', hidden: ({ value }: { value?: number }) => !value }),
    ro('removedAt', 'Removed', 'datetime', { fieldset: 'removal' }),
    ro('removedBy', 'Removed by', 'string', { fieldset: 'removal' }),
    ro('removedReason', 'Reason', 'string', { fieldset: 'removal' }),
    ro('removedNote', 'Note', 'text', { fieldset: 'removal', rows: 2 }),
    // The latest removal asked for in the Studio, while the site carries it out (enrollment.ts).
    ro('removal', 'Removal request', 'object', {
      hidden: true,
      fields: ['state', 'requestedAt', 'requestedBy', 'reason', 'note', 'error'].map((name) => ({ name, type: 'string' }))
        .concat([{ name: 'refund', type: 'number' }, { name: 'notify', type: 'boolean' }, { name: 'reopen', type: 'boolean' }] as never),
    }),
    ro('history', 'History', 'array', {
      description: 'Moves, removals, refunds and payments made to this registration after it was paid.',
      of: [{
        type: 'object', name: 'historyEntry',
        fields: [{ name: 'at', title: 'When', type: 'datetime' }, { name: 'text', title: 'What', type: 'string' }],
        preview: { select: { title: 'text', subtitle: 'at' } },
      }],
    }),
    ro('stripeCheckoutId', 'Stripe checkout id', 'string', { fieldset: 'payment' }),
    ro('stripePaymentIntent', 'Stripe payment id', 'string', { fieldset: 'payment', description: 'Search for this in the Stripe dashboard to find the payment.' }),
    // Every waiver they accepted, as it read then (Settings > Waivers).
    ro('waivers', 'Waivers they accepted', 'array', {
      fieldset: 'waiver',
      of: [{
        type: 'object', name: 'acceptedWaiver',
        fields: [
          { name: 'title', title: 'Title', type: 'string' },
          { name: 'acceptedAt', title: 'Accepted at', type: 'datetime' },
          { name: 'text', title: 'Text they accepted', type: 'text', rows: 8 },
          { name: 'waiver', title: 'Waiver (link)', type: 'reference', to: [{ type: 'waiver' }], weak: true },
        ],
        preview: { select: { title: 'title', subtitle: 'acceptedAt' } },
      }],
    }),
    // Registrations from before Settings > Waivers: one waiver. Shown only when set.
    ro('waiverAcceptedAt', 'Accepted at', 'datetime', { fieldset: 'waiver', hidden: ({ value }: { value?: unknown }) => !value }),
    ro('waiverText', 'Waiver text they accepted', 'text', { fieldset: 'waiver', hidden: ({ value }: { value?: unknown }) => !value }),
  ],
  orderings: [{ title: 'Newest first', name: 'received', by: [{ field: 'receivedAt', direction: 'desc' }] }],
  preview: {
    select: { first: 'playerFirst', last: 'playerLast', session: 'sessionName', payment: 'payment', status: 'status', age: 'ageGroup', gender: 'gender' },
    prepare: ({ first, last, session, payment, status, age, gender }) => ({
      title: `${first ?? ''} ${last ?? ''}`.trim() || 'Registration',
      subtitle: [status === 'removed' ? 'Removed' : null, PAYMENT_OPTIONS.find((o) => o.value === payment)?.title.replace(/ \(.*\)/, ''), age && gender ? `${age} ${gender === 'Girl' ? 'Girls' : 'Boys'}` : age, session].filter(Boolean).join(' · '),
    }),
  },
});
