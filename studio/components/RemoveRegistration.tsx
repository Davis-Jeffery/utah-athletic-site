// Move to another group or session, Remove from program and Put back in the program, on each Futures
// registration (document menu, sanity.config.ts). Moving and removing save the request on the
// registration as the signed-in editor, then the website carries it out (src/pages/api/futures/move.ts
// and remove.ts): any refund in Stripe for this registration only, the family email and the groups'
// Full. Putting back is a Studio edit. Rules in studio/shared/enrollment.ts.
import { useEffect, useState } from 'react';
import { useClient, useCurrentUser, type DocumentActionComponent } from 'sanity';
import { Box, Button, Card, Checkbox, Dialog, Flex, Radio, Select, Stack, Text, TextArea, TextInput } from '@sanity/ui';
import { useToast } from '@sanity/ui/toast';
import { RemoveCircleIcon } from '@sanity/icons/RemoveCircle';
import { RestoreIcon } from '@sanity/icons/Restore';
import { ENROLLED_GROQ, MOVE_REASONS, REMOVAL_REASONS, isEnrolled, money, movedAmount, refundable, type MoveRequest, type RemovalRequest } from '../shared/enrollment';
import { ageFor, groupAges } from '../shared/futuresPricing';
import { ArrowRightIcon } from '@sanity/icons/ArrowRight';
import { Field, Problems, errText, key } from '../tools/formParts';

// The website that carries out removals. Change when the site moves to its own domain (as Registrations.tsx).
const SITE_URL = (process.env.SANITY_STUDIO_SITE_URL || 'https://utah-athletic-site.vercel.app').replace(/\/$/, '');

type Reg = {
  _id: string; _rev: string; status?: string; payment?: string; playerFirst?: string; playerLast?: string; sessionName?: string; groupLabel?: string; groupKey?: string;
  amount?: number; amountPaid?: number; amountRefunded?: number; stripePaymentIntent?: string; orderId?: string; email?: string;
  birthDate?: string; listPrice?: number; savings?: number;
  session?: { _ref: string };
};
type Info = {
  group?: { capacity?: number; full?: boolean; label?: string } | null; legacyFull?: boolean; capacity?: number;
  others: { player: string; session?: string; enrolled: boolean }[];
};
const nameOf = (r: Reg) => `${r.playerFirst ?? ''} ${r.playerLast ?? ''}`.trim() || 'This player';

function RemoveDialog({ reg, onClose }: { reg: Reg; onClose: () => void }) {
  const client = useClient({ apiVersion: '2025-10-01' });
  const user = useCurrentUser();
  const toast = useToast();
  const max = refundable(reg);
  const canRefund = !!reg.stripePaymentIntent && max > 0;
  const [reason, setReason] = useState<string>(REMOVAL_REASONS[0]);
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'full' | 'custom' | 'none'>(canRefund ? 'full' : 'none');
  const [custom, setCustom] = useState('');
  const [notify, setNotify] = useState(!!reg.email);
  const [reopen, setReopen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<Info | null>(null);

  useEffect(() => {
    client.fetch<Info>(`{
      "group": *[_id == $sid][0].groups[_key == $gk][0]{ capacity, full },
      "legacyFull": *[_id == $sid][0].status == "full", "capacity": *[_id == $sid][0].capacity,
      "others": *[_type == "futuresRegistration" && defined($order) && orderId == $order && _id != $id]{
        "player": playerFirst + " " + playerLast, "session": sessionName,
        "enrolled": payment in ["paid", "partiallyRefunded"] && status != "removed" } | order(player asc)
    }`, { sid: reg.session?._ref ?? '', gk: reg.groupKey ?? '', order: reg.orderId ?? null, id: reg._id }).then(setInfo).catch(() => setInfo({ others: [] }));
  }, [client, reg]);

  const amount = mode === 'full' ? max : mode === 'custom' ? Math.round(Number(custom) * 100) / 100 : 0;
  const isFull = info?.group ? !!info.group.full : !!info?.legacyFull;
  const problems = [
    ...(mode === 'custom' && !(amount > 0) ? ['Enter the refund amount.'] : []),
    ...(mode === 'custom' && amount > max ? [`The refund can be up to ${money(max)}.`] : []),
    ...(reason === 'Other' && !note.trim() ? ['Add a note saying why.'] : []),
  ];

  const save = async () => {
    setBusy(true);
    try {
      const removal: RemovalRequest = {
        state: 'requested', requestedAt: new Date().toISOString(), requestedBy: user?.name || user?.email || 'Staff',
        reason, note: note.trim() || undefined, refund: amount, notify, reopen: isFull && reopen,
      };
      await client.patch(reg._id).ifRevisionId(reg._rev).set({ removal }).commit();
      const r = await fetch(`${SITE_URL}/api/futures/remove/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: reg._id }) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.error || `The website answered ${r.status}.`);
      toast.push({
        status: 'success', title: `${nameOf(reg)} removed`,
        description: [out.refunded ? `Refunded ${money(out.refunded)} in Stripe.` : 'No refund.', out.emailed ? 'The family was emailed.' : null, out.reopened ? 'The group is open again.' : null].filter(Boolean).join(' '),
      });
      onClose();
    } catch (e) {
      toast.push({ status: 'error', title: 'Not removed', description: errText(e), duration: 15000 });
      setBusy(false);
    }
  };

  return (
    <Dialog id="remove-registration" header={`Remove ${nameOf(reg)} from the program`} onClose={busy ? undefined : onClose} width={1}
      footer={
        <Box padding={3}>
          <Flex gap={2} justify="flex-end">
            <Button mode="ghost" text="Cancel" disabled={busy} onClick={onClose} />
            <Button tone="critical" text={busy ? 'Removing…' : amount ? `Remove and refund ${money(amount)}` : 'Remove, no refund'} disabled={busy || problems.length > 0} onClick={save} />
          </Flex>
        </Box>
      }>
      <Box padding={4}>
        <Stack gap={4}>
          <Text size={1} muted>
            {nameOf(reg)} comes off {reg.sessionName ?? 'this session'}{reg.groupLabel ? ` (${reg.groupLabel})` : ''}: no longer on rosters or group emails, and their spot opens up. The registration and waiver stay on record.
          </Text>
          <Field label="Reason">
            <Select value={reason} onChange={(e) => setReason(e.currentTarget.value)}>
              {REMOVAL_REASONS.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label={reason === 'Other' ? 'Note' : 'Note (optional)'} hint="Only staff see this.">
            <TextArea rows={2} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
          </Field>
          <Stack gap={3}>
            <Text size={1} weight="medium">Refund</Text>
            {canRefund ? (
              <>
                <Flex as="label" gap={2} align="center"><Radio checked={mode === 'full'} onChange={() => setMode('full')} /><Text size={1}>Full: {money(max)} (what was paid for this session{reg.amountRefunded ? ', less what was already refunded' : ''})</Text></Flex>
                <Flex as="label" gap={2} align="center"><Radio checked={mode === 'custom'} onChange={() => setMode('custom')} /><Text size={1}>Part of it</Text></Flex>
                {mode === 'custom' ? (
                  <Box paddingLeft={4} style={{ maxWidth: 200 }}>
                    <TextInput type="number" min={0} max={max} step="0.01" prefix="$" value={custom} onChange={(e) => setCustom(e.currentTarget.value)} placeholder={String(max)} />
                  </Box>
                ) : null}
                <Flex as="label" gap={2} align="center"><Radio checked={mode === 'none'} onChange={() => setMode('none')} /><Text size={1}>No refund</Text></Flex>
                <Text size={1} muted>The refund goes back to the card they paid with, through Stripe. Only this session is refunded; the rest of the family's checkout isn't touched.</Text>
              </>
            ) : (
              <Text size={1} muted>{reg.stripePaymentIntent ? 'Nothing left to refund for this registration.' : 'This registration has no Stripe payment, so there is nothing to refund here.'}</Text>
            )}
          </Stack>
          {info?.others.length ? (
            <Card padding={3} radius={2} tone="transparent" border>
              <Stack gap={2}>
                <Text size={1} weight="medium">Also in this checkout (not changed)</Text>
                {info.others.map((o, i) => <Text key={i} size={1} muted>{o.player} · {o.session}{o.enrolled ? '' : ' · not enrolled'}</Text>)}
              </Stack>
            </Card>
          ) : null}
          {isFull ? (
            <Flex as="label" gap={2} align="center">
              <Checkbox checked={reopen} onChange={() => setReopen((x) => !x)} />
              <Text size={1}>{reg.groupLabel ? `The ${reg.groupLabel} group` : 'This session'} is marked Full. Open it again for registration</Text>
            </Flex>
          ) : null}
          <Flex as="label" gap={2} align="center">
            <Checkbox checked={notify} disabled={!reg.email} onChange={() => setNotify((x) => !x)} />
            <Text size={1}>Email the family {reg.email ? `(${reg.email})` : ''} that {reg.playerFirst ?? 'the player'} was removed{amount ? ' and refunded' : ''}</Text>
          </Flex>
          <Problems list={problems} />
        </Stack>
      </Box>
    </Dialog>
  );
}

export const RemoveFromProgramAction: DocumentActionComponent = (props) => {
  const [open, setOpen] = useState(false);
  const reg = props.published as Reg | null;
  if (!reg || !isEnrolled(reg)) return null;
  return {
    label: 'Remove from program',
    icon: RemoveCircleIcon,
    tone: 'critical',
    onHandle: () => setOpen(true),
    dialog: open ? { type: 'custom', component: <RemoveDialog reg={reg} onClose={() => { setOpen(false); props.onComplete(); }} /> } : null,
  };
};

export const PutBackAction: DocumentActionComponent = (props) => {
  const client = useClient({ apiVersion: '2025-10-01' });
  const user = useCurrentUser();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const reg = props.published as Reg | null;
  if (!reg || reg.status !== 'removed') return null;
  const refundedInFull = reg.payment === 'refunded';
  return {
    label: 'Put back in the program',
    icon: RestoreIcon,
    disabled: refundedInFull,
    title: refundedInFull ? 'Refunded in full: have the family register again.' : undefined,
    onHandle: () => setOpen(true),
    dialog: open ? {
      type: 'confirm',
      tone: 'primary',
      message: `Put ${nameOf(reg)} back in ${reg.sessionName ?? 'the session'}? They count toward spots and get group emails again.${reg.amountRefunded ? ` The ${money(reg.amountRefunded)} refunded stays refunded; collect it separately if needed.` : ''} The family isn't emailed.`,
      onCancel: () => { setOpen(false); props.onComplete(); },
      onConfirm: async () => {
        const at = new Date().toISOString();
        try {
          await client.patch(reg._id).ifRevisionId(reg._rev).set({ status: 'enrolled' }).unset(['removedAt', 'removedBy', 'removedReason', 'removedNote'])
            .setIfMissing({ history: [] }).append('history', [{ _key: key(), _type: 'historyEntry', at, text: `Put back in the program by ${user?.name || 'staff'}.` }]).commit();
          toast.push({ status: 'success', title: `${nameOf(reg)} is back in the program` });
        } catch (e) {
          toast.push({ status: 'error', title: 'Not changed', description: errText(e) });
        }
        setOpen(false);
        props.onComplete();
      },
    } : null,
  };
};

// ---------- Move to another group or session ----------

type Grp = { _key: string; minAge?: number; maxAge?: number; cost?: number; capacity?: number; full?: boolean };
type Sess = { _id: string; name: string; region: string; start?: string; end?: string; cost?: number; capacity?: number; status?: string; groups?: Grp[] };
const region = (r: string) => r[0].toUpperCase() + r.slice(1);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const md = (iso: string) => `${MON[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
/** "Jun 16 to Jul 28" */
const dateSpan = (start: string, end?: string) => (end && end !== start ? `${md(start)} to ${md(end)}` : md(start));

function MoveDialog({ reg, onClose }: { reg: Reg; onClose: () => void }) {
  const client = useClient({ apiVersion: '2025-10-01' });
  const user = useCurrentUser();
  const toast = useToast();
  const [data, setData] = useState<{ sessions: Sess[]; taken: { s: string; g: string }[]; mine: string[] } | null>(null);
  const [sid, setSid] = useState(reg.session?._ref ?? '');
  const [gk, setGk] = useState('');
  const [reason, setReason] = useState<string>(MOVE_REASONS[0]);
  const [note, setNote] = useState('');
  const [diffChoice, setDiffChoice] = useState<'waive' | 'collect' | 'refund' | 'keep' | null>(null);
  const [notify, setNotify] = useState(!!reg.email);
  const [reopen, setReopen] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    client.fetch<{ sessions: Sess[]; taken: { s: string; g: string }[]; mine: string[] }>(`{
      "sessions": *[_type == "futuresSession" && !(_id in path("drafts.**")) && (coalesce(end, start) >= $today || _id == $current)] | order(start asc){ _id, name, region, start, end, cost, capacity, status, groups[]{ _key, minAge, maxAge, cost, capacity, full } },
      "taken": *[_type == "futuresRegistration" && ${ENROLLED_GROQ}]{ "s": session._ref, "g": coalesce(groupKey, "all") },
      "mine": *[_type == "futuresRegistration" && _id != $id && email == $email && playerFirst == $first && birthDate == $birth && ${ENROLLED_GROQ}].session._ref
    }`, { today, current: reg.session?._ref ?? '', id: reg._id, email: reg.email ?? '', first: reg.playerFirst ?? '', birth: reg.birthDate ?? '' })
      .then(setData).catch(() => setData({ sessions: [], taken: [], mine: [] }));
  }, [client, reg._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = data?.sessions.find((x) => x._id === sid);
  // A session saved before age groups is one group ("all").
  const groups: Grp[] = s ? (s.groups?.length ? s.groups : [{ _key: 'all', cost: s.cost, capacity: s.capacity, full: s.status === 'full' }]) : [];
  const g = groups.find((x) => x._key === gk);
  const age = s?.start ? ageFor({ start: s.start }, reg.birthDate) : null;
  const same = sid === reg.session?._ref && gk === (reg.groupKey ?? 'all');
  const current = data?.sessions.find((x) => x._id === reg.session?._ref);
  const currentFull = current ? (current.groups?.length ? !!current.groups.find((x) => x._key === reg.groupKey)?.full : current.status === 'full') : false;
  const newAmount = g ? movedAmount(g.cost ?? 0, reg.savings) : 0;
  const diff = g ? Math.round((newAmount - (reg.amount ?? 0)) * 100) / 100 : 0;
  const canRefund = !!reg.stripePaymentIntent && refundable(reg) > 0;
  const choice = diffChoice ?? (diff > 0 ? 'waive' : diff < 0 ? (canRefund ? 'refund' : 'keep') : 'waive');
  const refundAmount = diff < 0 && choice === 'refund' ? Math.min(-diff, refundable(reg)) : 0;
  const takenIn = (gkey: string) => (data?.taken ?? []).filter((t) => t.s === sid && t.g === gkey).length;
  const outside = g && age != null && ((g.minAge != null && age < g.minAge) || (g.maxAge != null && age > g.maxAge));
  const problems = [
    ...(!g ? ['Pick the new age group.'] : []),
    ...(same ? ['That\'s the group they\'re in now.'] : []),
    ...(reason === 'Other' && !note.trim() ? ['Add a note saying why.'] : []),
  ];

  // Pick the group that fits their age when the session changes.
  useEffect(() => {
    if (!s) return;
    const fits = groups.find((x) => age != null && (x.minAge == null || age >= x.minAge) && (x.maxAge == null || age <= x.maxAge) && !(sid === reg.session?._ref && x._key === (reg.groupKey ?? 'all')));
    setGk(fits?._key ?? (groups.length === 1 ? groups[0]._key : ''));
    setDiffChoice(null);
  }, [sid, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setBusy(true);
    try {
      const move: MoveRequest = {
        state: 'requested', requestedAt: new Date().toISOString(), requestedBy: user?.name || user?.email || 'Staff',
        reason, note: note.trim() || undefined, to: { session: sid, group: gk }, difference: choice, notify, reopen: currentFull && reopen,
      };
      await client.patch(reg._id).ifRevisionId(reg._rev).set({ move }).commit();
      const r = await fetch(`${SITE_URL}/api/futures/move/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: reg._id }) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(out.error || `The website answered ${r.status}.`);
      toast.push({
        status: 'success', title: `${nameOf(reg)} moved`,
        description: [
          out.refunded ? `Refunded ${money(out.refunded)}.` : null, out.waived ? `${money(out.waived)} waived.` : null,
          out.balance ? `The family was asked to pay ${money(out.balance)}.` : null, out.emailed ? 'The family was emailed.' : null,
          out.filled ? 'The new group is now Full.' : null, out.reopened ? 'The old group is open again.' : null,
        ].filter(Boolean).join(' '),
      });
      onClose();
    } catch (e) {
      toast.push({ status: 'error', title: 'Not moved', description: errText(e), duration: 15000 });
      setBusy(false);
    }
  };

  const label = (x: Sess) => `${x.name} · ${region(x.region)}`;
  return (
    <Dialog id="move-registration" header={`Move ${nameOf(reg)}`} onClose={busy ? undefined : onClose} width={1}
      footer={
        <Box padding={3}>
          <Flex gap={2} justify="flex-end">
            <Button mode="ghost" text="Cancel" disabled={busy} onClick={onClose} />
            <Button tone="primary" text={busy ? 'Moving…' : 'Move'} disabled={busy || !data || problems.length > 0} onClick={save} />
          </Flex>
        </Box>
      }>
      <Box padding={4}>
        {!data ? <Text size={1} muted>Loading sessions…</Text> : (
          <Stack gap={4}>
            <Text size={1} muted>Now in {reg.sessionName ?? 'their session'}. The registration moves with its payment, waiver and history.</Text>
            <Stack gap={2}>
              <Text size={1} weight="medium">New session</Text>
              <Flex gap={2} wrap="wrap">
                {data.sessions.map((x) => {
                  const isCurrent = x._id === reg.session?._ref, already = !isCurrent && data.mine.includes(x._id), on = sid === x._id;
                  return (
                    <Button key={x._id} mode={on ? 'default' : 'ghost'} tone={on ? 'primary' : 'default'} fontSize={1} padding={3} disabled={already}
                      title={already ? `${reg.playerFirst ?? 'They'} already has a registration in this session.` : undefined}
                      text={`${label(x)}${x.start ? ` · ${dateSpan(x.start, x.end)}` : ''}${isCurrent ? ' (current)' : already ? ' (already registered)' : ''}`}
                      onClick={() => setSid(x._id)} />
                  );
                })}
              </Flex>
            </Stack>
            <Stack gap={3}>
              <Text size={1} weight="medium">New age group{age != null ? ` (${reg.playerFirst ?? 'they'} ${age ? `will be U${age}` : ''} in this session)` : ''}</Text>
              {groups.map((x) => {
                const n = takenIn(x._key), isCurrent = sid === reg.session?._ref && x._key === (reg.groupKey ?? 'all');
                const up = age != null && x.minAge != null && age < x.minAge, down = age != null && x.maxAge != null && age > x.maxAge;
                return (
                  <Flex key={x._key} as="label" gap={2} align="center" style={{ cursor: isCurrent ? 'default' : 'pointer', opacity: isCurrent ? 0.6 : 1 }}>
                    <Radio checked={gk === x._key} disabled={isCurrent} onChange={() => { setGk(x._key); setDiffChoice(null); }} />
                    <Text size={1}>
                      {groupAges(x) ?? 'Everyone'} · {money(x.cost ?? 0)} · {x.capacity ? `${n} of ${x.capacity} spots taken` : `${n} enrolled`}
                      {x.full ? ' · Full' : ''}{isCurrent ? ' · current group' : ''}{up ? ' · plays up' : down ? ' · plays down' : ''}
                    </Text>
                  </Flex>
                );
              })}
              {outside ? (
                <Text size={1} muted>
                  {reg.playerFirst ?? 'This player'} (U{age}) {g?.minAge != null && age! < g.minAge ? 'plays up' : 'plays down'} in this group. That's allowed, for example for an exceptional player. The history records it with the reason.
                </Text>
              ) : null}
              {g && (g.full || (g.capacity && takenIn(g._key) >= g.capacity)) ? <Text size={1} style={{ color: 'var(--card-badge-caution-fg-color)' }}>This group is full. Moving them in goes over its spots.</Text> : null}
            </Stack>
            {g && !same ? (
              <Card padding={3} radius={2} tone="transparent" border>
                <Stack gap={3}>
                  <Text size={1} weight="medium">
                    Price: {money(reg.amount ?? 0)} now, {money(newAmount)} in the new group{reg.savings ? ` (after their ${money(reg.savings)} multi-session savings)` : ''}.
                    {diff === 0 ? ' No difference.' : diff > 0 ? ` ${money(diff)} more.` : ` ${money(-diff)} less.`}
                  </Text>
                  {diff > 0 ? (
                    <>
                      <Flex as="label" gap={2} align="center"><Radio checked={choice === 'waive'} onChange={() => setDiffChoice('waive')} /><Text size={1}>Waive the {money(diff)} (the club covers it)</Text></Flex>
                      <Flex as="label" gap={2} align="center"><Radio checked={choice === 'collect'} onChange={() => setDiffChoice('collect')} /><Text size={1}>Ask the family to pay {money(diff)} (their email gets a Pay button)</Text></Flex>
                    </>
                  ) : diff < 0 ? (
                    <>
                      {canRefund ? <Flex as="label" gap={2} align="center"><Radio checked={choice === 'refund'} onChange={() => setDiffChoice('refund')} /><Text size={1}>Refund {money(Math.min(-diff, refundable(reg)))} to their card</Text></Flex> : null}
                      <Flex as="label" gap={2} align="center"><Radio checked={choice === 'keep'} onChange={() => setDiffChoice('keep')} /><Text size={1}>No refund</Text></Flex>
                    </>
                  ) : null}
                </Stack>
              </Card>
            ) : null}
            <Field label="Reason">
              <Select value={reason} onChange={(e) => setReason(e.currentTarget.value)}>
                {MOVE_REASONS.map((r) => <option key={r}>{r}</option>)}
              </Select>
            </Field>
            <Field label={reason === 'Other' ? 'Note' : 'Note (optional)'} hint="Only staff see this.">
              <TextArea rows={2} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
            </Field>
            {currentFull ? (
              <Flex as="label" gap={2} align="center">
                <Checkbox checked={reopen} onChange={() => setReopen((x) => !x)} />
                <Text size={1}>Their current group is marked Full. Open it again for registration</Text>
              </Flex>
            ) : null}
            <Flex as="label" gap={2} align="center">
              <Checkbox checked={notify} disabled={!reg.email} onChange={() => setNotify((x) => !x)} />
              <Text size={1}>Email the family {reg.email ? `(${reg.email})` : ''} the new group and class times{choice === 'collect' && diff > 0 ? ' and the Pay button' : refundAmount ? ' and the refund' : ''}</Text>
            </Flex>
            <Problems list={problems} />
          </Stack>
        )}
      </Box>
    </Dialog>
  );
}

export const MoveAction: DocumentActionComponent = (props) => {
  const [open, setOpen] = useState(false);
  const reg = props.published as Reg | null;
  if (!reg || !isEnrolled(reg)) return null;
  return {
    label: 'Move to another group or session',
    icon: ArrowRightIcon,
    onHandle: () => setOpen(true),
    dialog: open ? { type: 'custom', component: <MoveDialog reg={reg} onClose={() => { setOpen(false); props.onComplete(); }} /> } : null,
  };
};
