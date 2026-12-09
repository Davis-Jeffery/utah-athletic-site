// "Duplicate with new dates": copies a Recreation session, Futures session, tryout or a tournament's
// running with every date moved to a new first date (studio/shared/duplicate.ts). Opened from the
// document menu (DuplicateWithDatesAction, sanity.config.ts) and from the Pricing and Tryouts pages.
// Saves as a draft to review, or publishes straight away.
import { useEffect, useMemo, useState } from 'react';
import { useClient, type DocumentActionComponent } from 'sanity';
import { useRouter } from 'sanity/router';
import { Box, Button, Card, Checkbox, Dialog, Flex, Select, Stack, Text, TextInput } from '@sanity/ui';
import { useToast } from '@sanity/ui/toast';
import { CopyIcon } from '@sanity/icons/Copy';
import { bumpName, datesIn, duplicate, firstDate, nextYear, offsetDays, type DuplicableType } from '../shared/duplicate';
import { Field, Problems, errText, longDate } from '../tools/formParts';

type Doc = { _id: string; _type: string; name?: string; [k: string]: unknown };
type Running = { _key: string; label?: string; start?: string; end?: string; regOpen?: string; regClose?: string; [k: string]: unknown };

export const DUPLICABLE_TYPES = new Set(['recSession', 'futuresSession', 'tryoutSession', 'event']);
const NOUN: Record<string, string> = { recSession: 'Recreation session', futuresSession: 'Futures session', tryoutSession: 'tryout', event: 'tournament running' };
const baseId = (id: string) => id.replace(/^drafts\./, '');
const randomKey = () => Math.random().toString(36).slice(2, 12);

/** The dialog. Give it the document, or its id (the published version is read, else the draft). */
export function DuplicateDialog({ doc: given, id, onClose, onDone }: { doc?: Doc; id?: string; onClose: () => void; onDone?: (newId: string, published: boolean) => void }) {
  const client = useClient({ apiVersion: '2025-10-01' });
  const router = useRouter();
  const toast = useToast();
  const [doc, setDoc] = useState<Doc | null>(given ?? null);
  useEffect(() => {
    if (given || !id) return;
    client.fetch<Doc | null>('coalesce(*[_id == $id][0], *[_id == "drafts." + $id][0])', { id: baseId(id) }).then(setDoc).catch(() => setDoc(null));
  }, [client, given, id]);

  const isEvent = doc?._type === 'event';
  const runnings = useMemo(() => ((doc?.sessions as Running[] | undefined) ?? []).filter((r) => r.start).sort((a, b) => a.start!.localeCompare(b.start!)), [doc]);
  const [runKey, setRunKey] = useState<string | undefined>();
  const run = isEvent ? runnings.find((r) => r._key === runKey) ?? runnings.at(-1) : undefined;
  const src = (isEvent ? run : doc) as Record<string, unknown> | undefined;
  const type = (isEvent ? 'eventSession' : doc?._type) as DuplicableType | undefined;
  const from = src && type ? firstDate(type, src) : undefined;

  const [to, setTo] = useState('');
  const [keep, setKeep] = useState(true);
  const [name, setName] = useState<string | null>(null); // null: the old name with its years moved
  useEffect(() => { if (from) setTo(nextYear(from)); setName(null); }, [from]);
  const days = from && to ? offsetDays(from, to, keep) : 0;
  const oldName = (isEvent ? run?.label : doc?.name) ?? '';
  const newName = name ?? bumpName(oldName, days);
  const [busy, setBusy] = useState(false);

  if (!doc || !src || !type) {
    return (
      <Dialog id="duplicate" header="Duplicate with new dates" onClose={onClose} width={1}>
        <Box padding={4}><Text size={1} muted>{doc && isEvent ? 'This tournament has no running with dates to copy yet.' : 'Loading…'}</Text></Box>
      </Dialog>
    );
  }

  // What moves, for the preview: the first and last date, and the registration window.
  const all = datesIn(src);
  const reg = [src.registrationOpens ?? src.regOpen, src.registrationCloses ?? src.regClose].filter(Boolean) as string[];
  const move = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const rows: [string, string][] = [
    ...(all.length ? [['First date', all[0]] as [string, string]] : []),
    ...(all.length > 1 ? [['Last date', all.at(-1)!] as [string, string]] : []),
    ...(reg[0] ? [['Registration opens', reg[0]] as [string, string]] : []),
    ...(reg[1] ? [['Registration closes', reg[1]] as [string, string]] : []),
  ];
  const problems = [
    ...(!to ? ['Pick the new first date.'] : []),
    ...(!isEvent && !newName.trim() ? ['Give the copy a name.'] : []),
    ...(to && days === 0 ? ['The new first date is the same as the old one. Pick another date.'] : []),
  ];

  const save = async (publish: boolean) => {
    setBusy(true);
    try {
      const copy = duplicate(type, src, days, isEvent ? (name ?? (oldName ? newName : undefined)) : newName);
      let newId: string;
      if (isEvent) {
        // A running is part of its tournament: add it to the published tournament (and any open
        // draft), or to the draft only, made from the published version if there isn't one.
        const id = baseId(doc._id);
        newId = id;
        const draftId = `drafts.${id}`;
        const hasDraft = await client.fetch<boolean>('defined(*[_id == $d][0]._id)', { d: draftId });
        const item = { ...copy, _type: 'eventSession', _key: randomKey() };
        const tx = client.transaction();
        if (!publish && !hasDraft) {
          const pub = await client.fetch<Doc>('*[_id == $id][0]', { id });
          tx.createIfNotExists({ ...pub, _id: draftId });
        }
        for (const target of publish ? [id, ...(hasDraft ? [draftId] : [])] : [draftId]) {
          tx.patch(target, (p) => p.setIfMissing({ sessions: [] }).append('sessions', [item]));
        }
        await tx.commit({ visibility: 'sync' });
      } else {
        newId = crypto.randomUUID();
        await client.create({ ...copy, _id: publish ? newId : `drafts.${newId}`, _type: doc._type }, { visibility: 'sync' });
      }
      toast.push({ status: 'success', title: publish ? `Published ${newName || 'the copy'}` : `Saved ${newName || 'the copy'} as a draft`, description: publish ? 'The website updates in a few minutes.' : 'Check it over, then Publish.' });
      onDone?.(newId, publish);
      if (!onDone || !publish) router.navigateIntent('edit', { id: newId, type: doc._type });
      onClose();
    } catch (e) {
      toast.push({ status: 'error', title: 'The copy wasn\'t saved', description: errText(e) });
      setBusy(false);
    }
  };

  return (
    <Dialog id="duplicate" header={`Duplicate this ${NOUN[doc._type] ?? 'session'} with new dates`} onClose={busy ? undefined : onClose} width={1}
      footer={
        <Box padding={3}>
          <Flex gap={2} justify="flex-end" wrap="wrap">
            <Button mode="ghost" text="Cancel" disabled={busy} onClick={onClose} />
            <Button mode="ghost" text="Save as draft" disabled={busy || problems.length > 0} onClick={() => save(false)} />
            <Button tone="positive" text={busy ? 'Saving…' : 'Publish copy'} disabled={busy || problems.length > 0} onClick={() => save(true)} />
          </Flex>
        </Box>
      }>
      <Box padding={4}>
        <Stack gap={4}>
          <Text size={1} muted>
            Everything is copied, and every date moves by the same amount: the registration window, {type === 'recSession' ? 'season and early bird end' : type === 'futuresSession' ? 'and every class in every age group' : type === 'tryoutSession' ? 'and every tryout day in every age group' : 'and the event dates'}. Times stay the same. {type === 'eventSession' ? 'Schedule and results links are cleared and Sold out is turned off.' : 'Registration status goes back to Automatic.'}
          </Text>
          {isEvent && runnings.length > 1 ? (
            <Field label="Copy which running">
              <Select value={run?._key} onChange={(e) => setRunKey(e.currentTarget.value)}>
                {runnings.map((r) => <option key={r._key} value={r._key}>{r.label ? `${r.label}, ` : ''}{longDate(r.start!)}</option>)}
              </Select>
            </Field>
          ) : null}
          <Field label={isEvent ? 'Name (optional)' : 'Name'} hint={isEvent ? 'Empty uses the year.' : undefined}>
            <TextInput value={newName} onChange={(e) => setName(e.currentTarget.value)} />
          </Field>
          <Field label="New first date" hint={from ? `Now ${longDate(from)}.` : undefined}>
            <TextInput type="date" value={to} onChange={(e) => setTo(e.currentTarget.value)} />
          </Field>
          <Flex as="label" gap={2} align="center">
            <Checkbox checked={keep} onChange={() => setKeep((x) => !x)} />
            <Text size={1}>Keep the same days of the week (moves by whole weeks)</Text>
          </Flex>
          {to && days ? (
            <Card padding={3} radius={2} tone="transparent" border>
              <Stack gap={3}>
                <Text size={1} weight="medium">Moves {Math.abs(days)} days {days > 0 ? 'later' : 'earlier'}{days % 7 === 0 ? ` (${Math.abs(days / 7)} weeks)` : ''}</Text>
                {rows.map(([label, d]) => (
                  <Flex key={label} gap={3} wrap="wrap">
                    <Box style={{ width: 150 }}><Text size={1} muted>{label}</Text></Box>
                    <Text size={1}>{longDate(d)} → {longDate(move(d))}</Text>
                  </Flex>
                ))}
              </Stack>
            </Card>
          ) : null}
          <Problems list={problems} />
        </Stack>
      </Box>
    </Dialog>
  );
}

/** The document-menu action on sessions, tryouts and tournaments. */
export const DuplicateWithDatesAction: DocumentActionComponent = (props) => {
  const [open, setOpen] = useState(false);
  const doc = (props.draft ?? props.published) as Doc | null;
  return {
    label: 'Duplicate with new dates',
    icon: CopyIcon,
    disabled: !doc,
    title: doc ? undefined : 'Save it first',
    onHandle: () => setOpen(true),
    dialog: open && doc ? { type: 'custom', component: <DuplicateDialog doc={doc} onClose={() => { setOpen(false); props.onComplete(); }} /> } : null,
  };
};
