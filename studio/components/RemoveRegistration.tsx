// Remove from program and Put back in the program, on each Futures registration (document menu,
// sanity.config.ts). Removing saves the request on the registration as the signed-in editor, then the
// website carries it out (src/pages/api/futures/remove.ts): the refund in Stripe for this
// registration only, Removed, the family email and the group's Full. Putting back is a Studio edit.
// Rules in studio/shared/enrollment.ts.
import { useEffect, useState } from 'react';
import { useClient, useCurrentUser, type DocumentActionComponent } from 'sanity';
import { Box, Button, Card, Checkbox, Dialog, Flex, Radio, Select, Stack, Text, TextArea, TextInput } from '@sanity/ui';
import { useToast } from '@sanity/ui/toast';
import { RemoveCircleIcon } from '@sanity/icons/RemoveCircle';
import { RestoreIcon } from '@sanity/icons/Restore';
import { REMOVAL_REASONS, isEnrolled, money, refundable, type RemovalRequest } from '../shared/enrollment';
import { Field, Problems, errText, key } from '../tools/formParts';

// The website that carries out removals. Change when the site moves to its own domain (as Registrations.tsx).
const SITE_URL = (process.env.SANITY_STUDIO_SITE_URL || 'https://utah-athletic-site.vercel.app').replace(/\/$/, '');

type Reg = {
  _id: string; _rev: string; status?: string; payment?: string; playerFirst?: string; playerLast?: string; sessionName?: string; groupLabel?: string; groupKey?: string;
  amount?: number; amountPaid?: number; amountRefunded?: number; stripePaymentIntent?: string; orderId?: string; email?: string;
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
