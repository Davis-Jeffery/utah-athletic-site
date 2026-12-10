// Who is in the program, apart from what was paid. A Futures registration's `payment` is set by
// Stripe and says only what happened to the money; `status` says whether the player is still in the
// program. A player can be removed with a full, partial or no refund (Studio > the registration >
// Remove from program, src/pages/api/futures/remove.ts), and refunds made in the Stripe dashboard
// still arrive through the webhook. Rosters, spots, Full and group emails count enrolled players only.
// Shared by the site, the webhook and the Studio.

/** Registrations without a status (all of them before removals existed) are enrolled once paid. */
export const ENROLLED_GROQ = `(payment in ["paid", "partiallyRefunded"] && status != "removed")`;

export type Enrollable = { payment?: string | null; status?: string | null };
export const isEnrolled = (r: Enrollable) => (r.payment === 'paid' || r.payment === 'partiallyRefunded') && r.status !== 'removed';
export const isRemoved = (r: Enrollable) => r.status === 'removed';

/** What can still be refunded for one registration: what was paid for it, less what's been refunded. */
export const refundable = (r: { amountPaid?: number | null; amount?: number | null; amountRefunded?: number | null }) =>
  Math.max(0, Math.round(((r.amountPaid ?? r.amount ?? 0) - (r.amountRefunded ?? 0)) * 100) / 100);

export const REMOVAL_REASONS = [
  'Family withdrew',
  'Moved away',
  'Switched to another session',
  'Medical',
  'Behavior',
  'Registered by mistake',
  'Other',
] as const;

/** A removal asked for in the Studio and carried out by the site (the request lives on the registration). */
export type RemovalRequest = {
  state: 'requested' | 'processing' | 'done' | 'failed';
  requestedAt: string; requestedBy?: string;
  reason: string; note?: string;
  /** Dollars to refund for this registration; 0 for none. */
  refund: number;
  notify: boolean;
  /** Turn the age group's Full off, when this frees a spot in a group that was Full. */
  reopen: boolean;
  error?: string;
};
/** A request is acted on only for 15 minutes after it's made. */
export const REQUEST_TTL_MS = 15 * 60_000;

/** "$133.34", "$120" */
export const money = (n: number) => `$${Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2)}`;

// ---------- moving a player to another session or age group ----------
// Staff move a player with Move to another group or session (RemoveRegistration.tsx); the site does
// it (src/pages/api/futures/move.ts) on the same registration, keeping the payment, waiver and
// history. The price difference is the new group's price less the old one (multi-session savings
// stay as they were): cheaper, refund it (or not); dearer, waive it (the default) or collect it, which
// sets `balanceDue` and emails the family a link to /futures/pay/ (src/pages/api/futures/balance.ts).

export const MOVE_REASONS = [
  'Skill level',
  'Family asked',
  'Schedule',
  'Group full or cancelled',
  'Registered in the wrong group',
  'Other',
] as const;

export type MoveRequest = {
  state: 'requested' | 'processing' | 'done' | 'failed';
  requestedAt: string; requestedBy?: string;
  reason: string; note?: string;
  to: { session: string; group: string };
  /** When the new group costs more: waive the difference or collect it. When less: refund it or keep it. */
  difference: 'waive' | 'collect' | 'refund' | 'keep';
  notify: boolean;
  /** Turn the old group's Full off when this frees its spot. */
  reopen: boolean;
  error?: string;
};

/** The new price after the player's multi-session savings, which stay as they were. */
export const movedAmount = (newList: number, savings?: number | null) => Math.max(0, Math.round((newList - (savings ?? 0)) * 100) / 100);
