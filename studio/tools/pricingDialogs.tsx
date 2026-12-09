// The Pricing page's forms (tools/Pricing.tsx): add or edit a Club age group, edit a region fee, and
// add (blank or copied for the next season) or edit a Recreation or Futures session. Each saves
// straight away and publishes, the same as publishing from the document itself; a document with
// unpublished changes gets the same change in its draft, so publishing that later doesn't undo it.
import { useState } from 'react';
import { useClient } from 'sanity';
import { Box, Button, Card, Checkbox, Dialog, Flex, Select, Stack, Text, TextInput } from '@sanity/ui';
import { useToast } from '@sanity/ui/toast';
import { AGE_OPTIONS, TIME_OPTIONS } from '../schemaTypes/helpers';
import { Cols, DAYS, Field, Footer, FullPage, Label, Problems, addDays, agesLabel, errText, ids, key, longDate, weekday } from './formParts';

export const REGIONS = ['north', 'south', 'west'] as const;
export type RegionKey = (typeof REGIONS)[number];
export type AgeTab = { _key: string; minAge: number; maxAge: number; note?: string; prices?: Partial<Record<RegionKey, number>>; included?: unknown[]; notIncluded?: unknown[] };
export type Session = {
  _id: string; _type: 'recSession' | 'futuresSession'; name: string; region: RegionKey; start: string; end: string; cost?: number; earlyCost?: number; earlyEnds?: string;
  venue?: string; minAge?: number; maxAge?: number; registrationOpens?: string; registrationCloses?: string; registerUrl?: string; status?: string;
  // Futures: age groups, each with its own price, spots and classes. `capacity` and `classes` are from sessions saved before age groups.
  groups?: { _key: string; minAge?: number; maxAge?: number; cost: number; capacity?: number; full?: boolean; classes?: SessionClass[] }[];
  capacity?: number; classes?: SessionClass[];
};
type SessionClass = { _key?: string; date: string; startTime: string; endTime: string; note?: string };
type Opt = { value: string; label: string };


/** Every `day` (0 Sunday to 6 Saturday) from `start` through `end`, as Futures classes. */
export function weeklyClasses(start: string, end: string, day: number, startTime: string, endTime: string) {
  const out: { _key: string; _type: 'class'; date: string; startTime: string; endTime: string }[] = [];
  for (let d = addDays(start, (day - weekday(start) + 7) % 7); d <= end; d = addDays(d, 7)) out.push({ _key: key(), _type: 'class', date: d, startTime, endTime });
  return out;
}


// Included / Not included: a list of items, each with an optional detail and, with `regions`, the
// regions it applies to (none ticked: every region).
type ItemRow = { _key: string; item: string; detail: string; regions: string[] };
const toRows = (list?: unknown[]): ItemRow[] => ((list ?? []) as { _key?: string; item?: string; detail?: string; regions?: string[] }[]).map((x) => ({ _key: x._key ?? key(), item: x.item ?? '', detail: x.detail ?? '', regions: x.regions ?? [] }));
const fromRows = (list: ItemRow[]) => list.filter((x) => x.item.trim()).map((x) => ({ _key: x._key, _type: 'feeItem', item: x.item.trim(), ...(x.detail.trim() ? { detail: x.detail.trim() } : {}), ...(x.regions.length ? { regions: x.regions } : {}) }));
function ItemsEditor({ label, hint, list, onChange, regions }: { label: string; hint?: string; list: ItemRow[]; onChange: (l: ItemRow[]) => void; regions?: Opt[] }) {
  const edit = (k: string, field: 'item' | 'detail') => (e: React.FormEvent<HTMLInputElement>) => {
    const v = e.currentTarget.value;
    onChange(list.map((x) => (x._key === k ? { ...x, [field]: v } : x)));
  };
  // Ticking every region is the same as all regions, so it's saved as none.
  const setRegions = (k: string, r: string[]) => onChange(list.map((x) => (x._key === k ? { ...x, regions: regions && r.length >= regions.length ? [] : r } : x)));
  const toggle = (x: ItemRow, r: string) => setRegions(x._key, x.regions.includes(r) ? x.regions.filter((y) => y !== r) : [...x.regions, r]);
  return (
    <Stack gap={2}>
      <Label>{label}</Label>
      {hint ? <Text muted size={0}>{hint}</Text> : null}
      {list.map((x) => (
        <Stack key={x._key} gap={2}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(140px,1fr) minmax(140px,1.4fr) auto', gap: 8, alignItems: 'center' }}>
            <TextInput aria-label="Item" placeholder="Item, e.g. Licensed coaching" value={x.item} onChange={edit(x._key, 'item')} />
            <TextInput aria-label="Detail" placeholder="Detail (optional)" value={x.detail} onChange={edit(x._key, 'detail')} />
            <Button mode="bleed" tone="critical" fontSize={1} text="Remove" onClick={() => onChange(list.filter((y) => y._key !== x._key))} />
          </div>
          {regions && regions.length > 1 ? (
            <Flex gap={1} wrap="wrap" align="center">
              <Text muted size={0} style={{ marginRight: 4 }}>Shown in</Text>
              <Button mode={x.regions.length ? 'bleed' : 'default'} tone={x.regions.length ? 'default' : 'primary'} fontSize={0} padding={2} text="All regions" onClick={() => setRegions(x._key, [])} />
              {regions.map((r) => <Button key={r.value} mode={x.regions.includes(r.value) ? 'default' : 'bleed'} tone={x.regions.includes(r.value) ? 'primary' : 'default'} fontSize={0} padding={2} text={r.label} onClick={() => toggle(x, r.value)} />)}
            </Flex>
          ) : null}
        </Stack>
      ))}
      <Box><Button mode="ghost" fontSize={1} text="Add item" onClick={() => onChange([...list, { _key: key(), item: '', detail: '', regions: [] }])} /></Box>
    </Stack>
  );
}

// ---------- Club: add or edit an age group ----------

export function AgeGroupForm({ program, tab, regions, drafted, unit, onClose, onDone }: {
  program: { _id: string; name: string; ageTabs?: AgeTab[] } & Partial<Record<RegionKey, { status?: string }>>;
  tab?: AgeTab; regions: Opt[]; drafted: boolean; unit?: string; onClose: () => void; onDone: () => void;
}) {
  const client = useClient({ apiVersion: '2025-10-01' });
  const toast = useToast();
  const tabs = program.ageTabs ?? [];
  const others = tabs.filter((t) => t._key !== tab?._key);
  const running = REGIONS.filter((r) => program[r]?.status === 'active' || tab?.prices?.[r] != null);
  // Regions an item can be limited to: those running this program.
  const offered = running.map((r) => ({ value: r, label: regions.find((x) => x.value === r)?.label ?? r }));
  const [min, setMin] = useState(tab ? String(tab.minAge) : '');
  const [max, setMax] = useState(tab ? String(tab.maxAge) : '');
  const [prices, setPrices] = useState<Record<string, string>>(Object.fromEntries(REGIONS.map((r) => [r, tab?.prices?.[r] != null ? String(tab.prices[r]) : ''])));
  const [note, setNote] = useState(tab?.note ?? '');
  // A new age group starts with the lists of the last one (pick another, or start empty).
  const [copyFrom, setCopyFrom] = useState(tab ? '' : tabs.at(-1)?._key ?? '');
  const source = tab ?? tabs.find((t) => t._key === copyFrom);
  const [included, setIncluded] = useState(() => toRows(source?.included).map((x) => (tab ? x : { ...x, _key: key() })));
  const [notIncluded, setNotIncluded] = useState(() => toRows(source?.notIncluded).map((x) => (tab ? x : { ...x, _key: key() })));
  const pickCopy = (k: string) => {
    setCopyFrom(k);
    const t = tabs.find((x) => x._key === k);
    setIncluded(toRows(t?.included).map((x) => ({ ...x, _key: key() })));
    setNotIncluded(toRows(t?.notIncluded).map((x) => ({ ...x, _key: key() })));
  };
  const [busy, setBusy] = useState(false);
  const lo = Number(min), hi = Number(max);
  const label = min && max ? agesLabel(lo, hi) : '';
  const overlap = min && max ? others.find((t) => lo <= t.maxAge && hi >= t.minAge) : undefined;
  const problems = [
    ...(!min || !max ? ['Pick the youngest and oldest age group (the same for one age).'] : hi < lo ? ['The oldest must be the same as or older than the youngest.'] : []),
    ...Object.entries(prices).filter(([, v]) => v.trim() && !(Number(v) >= 0)).map(([r]) => `${regions.find((x) => x.value === r)?.label} price isn't a number.`),
  ];

  const save = async () => {
    setBusy(true);
    try {
      const next: AgeTab & { _type: string } = {
        _key: tab?._key ?? key(), _type: 'ageTab', minAge: lo, maxAge: hi, ...(note.trim() ? { note: note.trim() } : {}),
        prices: Object.fromEntries(REGIONS.flatMap((r) => (prices[r]?.trim() ? [[r, Number(prices[r])]] : []))),
        included: fromRows(included), notIncluded: fromRows(notIncluded),
      };
      // Kept in age order: placed before the first other group that starts older, else at the end.
      const after = others.find((t) => t.minAge > lo);
      const tx = client.transaction();
      for (const id of ids(program._id, drafted)) {
        if (tab) tx.patch(id, (p) => p.unset([`ageTabs[_key=="${tab._key}"]`]));
        tx.patch(id, (p) => p.setIfMissing({ ageTabs: [] }).insert(after ? 'before' : 'after', after ? `ageTabs[_key=="${after._key}"]` : 'ageTabs[-1]', [next]));
      }
      await tx.commit({ visibility: 'sync' });
      toast.push({ status: 'success', title: tab ? `Saved ${label}` : `Added ${label} to ${program.name}`, description: 'The website updates in a few minutes.' });
      onDone();
    } catch (e) {
      toast.push({ status: 'error', title: tab ? 'The age group wasn\'t saved' : 'The age group wasn\'t added', description: errText(e) });
      setBusy(false);
    }
  };

  return (
    <Dialog id="age-group" header={tab ? `${program.name}, ${agesLabel(tab.minAge, tab.maxAge)}` : `Add a ${program.name} age group`} onClose={busy ? undefined : onClose} width={2}
      footer={<Footer busy={busy} ok={problems.length === 0} label={tab ? 'Save changes' : 'Add age group'} onClose={onClose} onSave={save}
        full={tab ? <FullPage id={program._id} type="program" path={`ageTabs[_key=="${tab._key}"]`} /> : null} />}>
      <Box padding={4}>
        <Stack gap={5}>
          <Cols>
            <Field label="From"><Select value={min} onChange={(e) => { const v = e.currentTarget.value; setMin(v); if (!max || Number(max) < Number(v)) setMax(v); }}><option value="">Pick</option>{AGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.title}</option>)}</Select></Field>
            <Field label="Through"><Select value={max} onChange={(e) => setMax(e.currentTarget.value)}><option value="">Pick</option>{AGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.title}</option>)}</Select></Field>
          </Cols>
          {overlap ? <Card tone="caution" padding={3} radius={2}><Text size={1}>This overlaps {agesLabel(overlap.minAge, overlap.maxAge)}. Families would see both tabs for those ages.</Text></Card> : null}
          <Stack gap={2}>
            <Cols>
              {running.map((r) => (
                <Field key={r} label={`${regions.find((x) => x.value === r)?.label} price ($)`}>
                  <TextInput inputMode="decimal" placeholder="Not offered" value={prices[r] ?? ''} onChange={(e) => { const v = e.currentTarget.value; setPrices((x) => ({ ...x, [r]: v })); }} />
                </Field>
              ))}
            </Cols>
            <Text muted size={0}>{unit ? `Billed ${unit}. ` : ''}Leave a region empty if this age group isn't offered there: its tab won't show on that region's page.</Text>
          </Stack>
          <Field label="Note (optional)" hint={'Under the price, e.g. "Includes tournament entry".'}><TextInput value={note} onChange={(e) => setNote(e.currentTarget.value)} /></Field>
          {!tab && tabs.length ? (
            <Field label="Start the lists from">
              <Select value={copyFrom} onChange={(e) => pickCopy(e.currentTarget.value)}>
                {tabs.map((t) => <option key={t._key} value={t._key}>Same as {agesLabel(t.minAge, t.maxAge)}</option>)}
                <option value="">Start empty</option>
              </Select>
            </Field>
          ) : null}
          <ItemsEditor label="Included" hint="What this fee covers. Each item shows in every region unless you pick regions." list={included} onChange={setIncluded} regions={offered} />
          <ItemsEditor label="Not included" hint="e.g. kit package, tournament travel." list={notIncluded} onChange={setNotIncluded} regions={offered} />
          <Problems list={min && max ? problems : []} />
        </Stack>
      </Box>
    </Dialog>
  );
}

// ---------- Recreation (or another program): edit one region fee row ----------

export type Fee = { _key: string; ages: string; cost: number; earlyCost?: number; earlyEnds?: string; note?: string };

export function FeeForm({ program, region, regionLabel, fee, drafted, unit, onClose, onDone }: {
  program: { _id: string; name: string }; region: RegionKey; regionLabel: string; fee: Fee; drafted: boolean; unit?: string; onClose: () => void; onDone: () => void;
}) {
  const client = useClient({ apiVersion: '2025-10-01' });
  const toast = useToast();
  const [ages, setAges] = useState(fee.ages);
  const [cost, setCost] = useState(String(fee.cost ?? ''));
  const [early, setEarly] = useState(fee.earlyCost != null ? String(fee.earlyCost) : '');
  const [earlyEnds, setEarlyEnds] = useState(fee.earlyEnds ?? '');
  const [note, setNote] = useState(fee.note ?? '');
  const [busy, setBusy] = useState(false);
  const problems = [
    ...(!ages.trim() ? ['Enter the age group, e.g. "U9 to U12" or "All ages".'] : []),
    ...(ages.includes('—') || note.includes('—') ? ['No em dashes. Use a period, comma or colon instead.'] : []),
    ...(!(cost.trim() && Number(cost) >= 0) ? ['Enter a price.'] : []),
    ...earlyProblems(cost, early, earlyEnds),
  ];
  const save = async () => {
    setBusy(true);
    try {
      const tx = client.transaction();
      const row = { _key: fee._key, _type: 'fee', ages: ages.trim(), cost: Number(cost), ...(early.trim() ? { earlyCost: Number(early), earlyEnds } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
      for (const id of ids(program._id, drafted)) tx.patch(id, (p) => p.set({ [`${region}.fees[_key=="${fee._key}"]`]: row }));
      await tx.commit({ visibility: 'sync' });
      toast.push({ status: 'success', title: 'Saved', description: 'The website updates in a few minutes.' });
      onDone();
    } catch (e) {
      toast.push({ status: 'error', title: 'The fee wasn\'t saved', description: errText(e) });
      setBusy(false);
    }
  };
  return (
    <Dialog id="region-fee" header={`${program.name}, ${regionLabel}: ${fee.ages}`} onClose={busy ? undefined : onClose} width={1}
      footer={<Footer busy={busy} ok={problems.length === 0} label="Save changes" onClose={onClose} onSave={save} full={<FullPage id={program._id} type="program" path={`${region}.fees[_key=="${fee._key}"]`} />} />}>
      <Box padding={4}>
        <Stack gap={4}>
          <Field label="Age group" hint={'e.g. "U9 to U12" or "All ages".'}><TextInput value={ages} onChange={(e) => setAges(e.currentTarget.value)} /></Field>
          <Field label="Regular price ($)" hint={unit ? `Billed ${unit}.` : undefined}><TextInput inputMode="decimal" value={cost} onChange={(e) => setCost(e.currentTarget.value)} /></Field>
          <EarlyFields early={early} ends={earlyEnds} onEarly={setEarly} onEnds={setEarlyEnds} />
          <Field label="Note (optional)" hint={'e.g. "Tooele and Stansbury Park".'}><TextInput value={note} onChange={(e) => setNote(e.currentTarget.value)} /></Field>
          <Problems list={problems} />
        </Stack>
      </Box>
    </Dialog>
  );
}

// ---------- Early bird (Recreation fees and sessions) ----------

// Problems with an early bird price: both fields or neither, and less than the regular price.
function earlyProblems(cost: string, early: string, ends: string) {
  if (!early.trim() && !ends) return [];
  if (!early.trim()) return ['Enter the early bird price, or clear its end date.'];
  if (!(Number(early) >= 0)) return ['The early bird price isn\'t a price.'];
  if (!ends) return ['Pick the last day of the early bird price.'];
  return Number(early) >= Number(cost) ? ['The early bird price must be less than the regular price.'] : [];
}

function EarlyFields({ early, ends, onEarly, onEnds }: { early: string; ends: string; onEarly: (v: string) => void; onEnds: (v: string) => void }) {
  return (
    <Cols>
      <Field label="Early bird price ($, optional)" hint="Shown with the regular price struck through."><TextInput inputMode="decimal" value={early} onChange={(e) => onEarly(e.currentTarget.value)} /></Field>
      <Field label="Early bird ends" hint="Its last day. The regular price shows after."><TextInput type="date" value={ends} onChange={(e) => onEnds(e.currentTarget.value)} /></Field>
    </Cols>
  );
}

// ---------- Recreation and Futures: add, copy or edit a session ----------

const KIND_LABEL = { recSession: 'Recreation', futuresSession: 'Futures' } as const;

type ClassRow = { _key: string; date: string; startTime: string; endTime: string; note: string };
// A Futures age group in the form: ages (empty: everyone), price, spots, Full, its own classes, and
// the "add weekly classes" inputs for it.
type GroupRow = {
  _key: string; minAge: string; maxAge: string; cost: string; capacity: string; full: boolean; classes: ClassRow[];
  day: string; startTime: string; endTime: string; wFrom: string; wThrough: string;
};

const STATUSES = {
  recSession: [['auto', 'Automatic (from the dates)'], ['open', 'Open'], ['closed', 'Closed'], ['full', 'Full']],
  futuresSession: [['auto', 'Automatic (from the dates)'], ['open', 'Open'], ['inseason', 'In season'], ['closed', 'Closed'], ['full', 'Full']],
} as const;

const sortClasses = (list: ClassRow[]) => [...list].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.startTime.localeCompare(b.startTime));
const groupTitle = (g: GroupRow, i: number) => (g.minAge && g.maxAge ? agesLabel(Number(g.minAge), Number(g.maxAge)) : `Age group ${i + 1}`);

// A session's age groups for the form. Editing keeps everything; copying keeps ages, prices, spots
// and the weekly day and times (from each group's first class), but not the classes. A session saved
// before age groups becomes one group.
function groupRows(base: Session | undefined, copy: boolean): GroupRow[] {
  type Src = { _key?: string; minAge?: number; maxAge?: number; cost?: number; capacity?: number; full?: boolean; classes?: SessionClass[] };
  const src: Src[] = base?.groups?.length ? base.groups : base && (base.cost != null || base.classes?.length) ? [{ _key: key(), cost: base.cost, capacity: base.capacity, classes: base.classes }] : [];
  const rows = src.map((g) => {
    const first = [...(g.classes ?? [])].sort((a, b) => a.date.localeCompare(b.date))[0];
    return {
      _key: copy ? key() : g._key ?? key(), minAge: g.minAge != null ? String(g.minAge) : '', maxAge: g.maxAge != null ? String(g.maxAge) : '',
      cost: g.cost != null ? String(g.cost) : '', capacity: g.capacity != null ? String(g.capacity) : '', full: !copy && !!g.full,
      classes: copy ? [] : (g.classes ?? []).map((c) => ({ _key: c._key ?? key(), date: c.date, startTime: c.startTime, endTime: c.endTime, note: c.note ?? '' })),
      day: first ? String(weekday(first.date)) : '', startTime: first?.startTime ?? '', endTime: first?.endTime ?? '', wFrom: '', wThrough: '',
    };
  });
  return rows.length ? rows : [blankGroup()];
}
const blankGroup = (like?: GroupRow): GroupRow => ({
  _key: key(), minAge: '', maxAge: '', cost: like?.cost ?? '', capacity: like?.capacity ?? '', full: false, classes: [],
  day: like?.day ?? '', startTime: '', endTime: '', wFrom: like?.wFrom ?? '', wThrough: like?.wThrough ?? '',
});

export function SessionForm({ kind, from, editing, drafted, regions, venues, onClose, onDone }: {
  kind: Session['_type']; from?: Session; editing?: Session; drafted?: boolean; regions: Opt[]; venues: Opt[]; onClose: () => void; onDone: () => void;
}) {
  const client = useClient({ apiVersion: '2025-10-01' });
  const toast = useToast();
  const futures = kind === 'futuresSession';
  // Editing fills in everything; copying fills in all but the name and dates.
  const base = editing ?? from;
  const [f, setF] = useState({
    name: editing?.name ?? '', region: base?.region ?? '', venue: base?.venue ?? '', minAge: base?.minAge != null ? String(base.minAge) : '', maxAge: base?.maxAge != null ? String(base.maxAge) : '',
    cost: base?.cost != null ? String(base.cost) : '', earlyCost: base?.earlyCost != null ? String(base.earlyCost) : '', earlyEnds: editing?.earlyEnds ?? '', registrationOpens: editing?.registrationOpens ?? '', registrationCloses: editing?.registrationCloses ?? '',
    start: editing?.start ?? '', end: editing?.end ?? '', status: editing?.status ?? 'auto', registerUrl: base?.registerUrl ?? '',
  });
  // Futures: the age groups, each with its own price, spots and classes. The first and last class of all of them set the session's dates.
  const [groups, setGroups] = useState<GroupRow[]>(() => (futures ? groupRows(base, !editing) : []));
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.FormEvent<HTMLInputElement | HTMLSelectElement>) => { const v = e.currentTarget.value; setF((x) => ({ ...x, [k]: v })); };
  const setGroup = (k: string, patch: Partial<GroupRow> | ((g: GroupRow) => Partial<GroupRow>)) =>
    setGroups((list) => list.map((g) => (g._key === k ? { ...g, ...(typeof patch === 'function' ? patch(g) : patch) } : g)));

  const allDates = groups.flatMap((g) => g.classes.map((c) => c.date)).filter(Boolean).sort();
  const start = futures ? allDates[0] ?? '' : f.start;
  const end = futures ? allDates.at(-1) ?? '' : f.end;

  const many = groups.length > 1;
  const groupProblems = groups.flatMap((g, i) => {
    const name = many ? `${groupTitle(g, i)}: ` : '';
    const dated = g.classes.filter((c) => c.date);
    const dupes = dated.filter((c, j) => dated.findIndex((x) => x.date === c.date && x.startTime === c.startTime) !== j);
    return [
      ...((g.minAge === '') !== (g.maxAge === '') ? [`${name}pick both ages, or neither.`] : g.minAge && Number(g.maxAge) < Number(g.minAge) ? [`${name}the oldest age must be the same as or older than the youngest.`] : []),
      ...(many && !g.minAge ? [`${groupTitle(g, i)}: with more than one group, give every group its ages.`] : []),
      ...(!(g.cost.trim() && Number(g.cost) >= 0) ? [`${name}enter a price.`] : []),
      ...(g.capacity.trim() && !(Number.isInteger(Number(g.capacity)) && Number(g.capacity) >= 1) ? [`${name}spots must be a whole number.`] : []),
      ...(!g.classes.length ? [`${name}add the classes: weekly, one at a time, or both.`] : []),
      ...(g.classes.some((c) => !c.date || !c.startTime || !c.endTime) ? [`${name}every class needs a date, a start time and an end time.`] : []),
      ...(g.classes.some((c) => c.startTime && c.endTime && c.endTime <= c.startTime) ? [`${name}a class ends before it starts.`] : []),
      ...(dupes.length ? [`${name}${longDate(dupes[0].date)} is in the list twice.`] : []),
    ].map((t) => t[0].toUpperCase() + t.slice(1));
  });
  const overlap = groups.some((a, i) => groups.some((b, j) => j > i && a.minAge && b.minAge && Number(a.minAge) <= Number(b.maxAge) && Number(b.minAge) <= Number(a.maxAge)));
  const problems = [
    ...(!f.name.trim() ? ['Give it a name, e.g. "Spring 2027".'] : []),
    ...(!f.region ? ['Pick a region.'] : []),
    ...(!f.venue ? ['Pick a venue.'] : []),
    ...(futures ? [] : !(f.cost.trim() && Number(f.cost) >= 0) ? ['Enter a price.'] : []),
    ...(futures ? [] : earlyProblems(f.cost, f.earlyCost, f.earlyEnds)),
    ...(!f.registrationOpens || !f.registrationCloses ? ['Fill in when registration opens and closes.'] : []),
    ...(f.registrationOpens && f.registrationCloses && f.registrationCloses < f.registrationOpens ? ['Registration must close on or after it opens.'] : []),
    ...(futures
      ? [...groupProblems, ...(overlap ? ['Two age groups cover the same age.'] : [])]
      : [
        ...(!f.start || !f.end ? ['Fill in when the season starts and ends.'] : []),
        ...(f.start && f.end && f.end < f.start ? ['The season must end on or after it starts.'] : []),
      ]),
    ...((f.minAge === '') !== (f.maxAge === '') ? ['Pick both ages, or neither to use the program\'s ages.'] : f.minAge && Number(f.maxAge) < Number(f.minAge) ? ['The oldest age must be the same as or older than the youngest.'] : []),
    ...(f.registerUrl.trim() && !/^https?:\/\/\S+$/.test(f.registerUrl.trim()) ? ['The registration link must start with https://.'] : []),
  ];
  const touched = !!(editing || f.name || f.registrationOpens || f.registrationCloses || f.start || f.end || groups.some((g) => g.classes.length));

  const save = async () => {
    setBusy(true);
    try {
      const fields = {
        name: f.name.trim(), region: f.region, venue: { _type: 'reference', _ref: f.venue },
        registrationOpens: f.registrationOpens, registrationCloses: f.registrationCloses, start, end, status: f.status,
        ...(f.minAge ? { minAge: Number(f.minAge), maxAge: Number(f.maxAge) } : {}),
        ...(futures ? {} : { cost: Number(f.cost) }),
        ...(!futures && f.registerUrl.trim() ? { registerUrl: f.registerUrl.trim() } : {}),
        ...(!futures && f.earlyCost.trim() ? { earlyCost: Number(f.earlyCost), earlyEnds: f.earlyEnds } : {}),
        ...(futures ? {
          groups: [...groups].sort((a, b) => Number(a.minAge || 0) - Number(b.minAge || 0)).map((g) => ({
            _key: g._key, _type: 'group', cost: Number(g.cost), full: g.full,
            ...(g.minAge ? { minAge: Number(g.minAge), maxAge: Number(g.maxAge) } : {}),
            ...(g.capacity.trim() ? { capacity: Number(g.capacity) } : {}),
            classes: sortClasses(g.classes).map(({ _key, date, startTime, endTime, note }) => ({ _key, _type: 'class', date, startTime, endTime, ...(note.trim() ? { note: note.trim() } : {}) })),
          })),
        } : {}),
      };
      if (editing) {
        // Optional fields left empty are cleared; Futures sessions drop the single price, spots and
        // classes they had before age groups. An age group's empty ages or spots are left out above.
        const cleared = [...(f.minAge ? [] : ['minAge', 'maxAge']), ...(futures ? ['cost', 'capacity', 'classes', 'agePrices'] : [...(f.registerUrl.trim() ? [] : ['registerUrl']), ...(f.earlyCost.trim() ? [] : ['earlyCost', 'earlyEnds'])])];
        const tx = client.transaction();
        for (const id of ids(editing._id, drafted)) tx.patch(id, (p) => p.set(fields).unset(cleared));
        await tx.commit({ visibility: 'sync' });
      } else {
        await client.create({ _id: crypto.randomUUID(), _type: kind, ...fields }, { visibility: 'sync' });
      }
      toast.push({ status: 'success', title: editing ? `Saved ${fields.name}` : `${KIND_LABEL[kind]} session added`, description: 'It\'s published: the website updates in a few minutes.' });
      onDone();
    } catch (e) {
      toast.push({ status: 'error', title: editing ? 'The session wasn\'t saved' : 'The session wasn\'t added', description: errText(e) });
      setBusy(false);
    }
  };

  const ageOptions = (empty: string) => [<option key="" value="">{empty}</option>, ...AGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.title}</option>)];
  const ageSelect = (k: 'minAge' | 'maxAge') => <Select value={f[k]} onChange={set(k)}>{ageOptions('Program\'s ages')}</Select>;

  return (
    <Dialog id="session" header={editing ? `${KIND_LABEL[kind]}: ${editing.name}` : from ? `Copy "${from.name}" as a new ${KIND_LABEL[kind]} session` : `Add a ${KIND_LABEL[kind]} session`} onClose={busy ? undefined : onClose} width={2}
      footer={<Footer busy={busy} ok={problems.length === 0} label={editing ? 'Save changes' : 'Publish session'} onClose={onClose} onSave={save} full={editing ? <FullPage id={editing._id} type={kind} /> : null} />}>
      <Box padding={4}>
        <Stack gap={4}>
          <Field label="Name" hint={futures ? 'e.g. "Spring 2027".' : 'e.g. "Spring 2027".'}><TextInput value={f.name} onChange={set('name')} /></Field>
          <Cols>
            <Field label="Region"><Select value={f.region} onChange={set('region')}><option value="">Pick</option>{regions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
            <Field label="Venue" hint="Not listed? Add it under Venues first."><Select value={f.venue} onChange={set('venue')}><option value="">Pick</option>{venues.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
          </Cols>
          <Cols>
            {futures ? null : <Field label="Regular price ($)"><TextInput inputMode="decimal" value={f.cost} onChange={set('cost')} /></Field>}
            <Field label={futures ? 'Youngest in the session' : 'Youngest'}>{ageSelect('minAge')}</Field>
            <Field label={futures ? 'Oldest in the session' : 'Oldest'}>{ageSelect('maxAge')}</Field>
          </Cols>
          {futures ? null : <EarlyFields early={f.earlyCost} ends={f.earlyEnds} onEarly={(v) => setF((x) => ({ ...x, earlyCost: v }))} onEnds={(v) => setF((x) => ({ ...x, earlyEnds: v }))} />}
          <Cols>
            <Field label="Registration opens"><TextInput type="date" value={f.registrationOpens} onChange={set('registrationOpens')} /></Field>
            <Field label="Registration closes"><TextInput type="date" value={f.registrationCloses} onChange={set('registrationCloses')} /></Field>
            {futures ? null : <Field label="Season starts"><TextInput type="date" value={f.start} onChange={set('start')} /></Field>}
            {futures ? null : <Field label="Season ends" hint="The session drops off the site after this day."><TextInput type="date" value={f.end} onChange={set('end')} /></Field>}
          </Cols>
          {editing ? (
            <Field label="Registration status" hint="Leave on Automatic and the site works it out from the dates. Pick another only to override that.">
              <Select value={f.status} onChange={set('status')}>{STATUSES[kind].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
            </Field>
          ) : null}
          {futures ? (
            <Stack gap={3}>
              <Label>Age groups</Label>
              <Text muted size={1}>
                One group for everyone, or one per age group with its own price, spots and class times (e.g. U4 to U5 on Wednesdays at 4:00, U6 to U8 at 5:15). Families see a column per group, and each player is put in theirs from their birth date. {start ? `The session runs ${longDate(start)} to ${longDate(end)}, from the first and last class of any group.` : ''}
              </Text>
              {groups.map((g, i) => (
                <GroupEditor key={g._key} g={g} title={many ? groupTitle(g, i) : 'Everyone'} many={many} editing={!!editing} ageOptions={ageOptions}
                  onChange={(patch) => setGroup(g._key, patch)} onRemove={many ? () => setGroups((list) => list.filter((x) => x._key !== g._key)) : undefined} />
              ))}
              <Flex><Button mode="ghost" fontSize={1} text="Add an age group" onClick={() => setGroups((list) => [...list, blankGroup(list.at(-1))])} /></Flex>
            </Stack>
          ) : (
            <Field label="Registration link (optional)" hint="Leave empty to use the Recreation program's Default Ollie link."><TextInput value={f.registerUrl} onChange={set('registerUrl')} placeholder="https://" /></Field>
          )}
          <Problems list={touched ? problems : []} />
        </Stack>
      </Box>
    </Dialog>
  );
}

// One Futures age group: ages, price, spots, Full, and its classes (weekly, then edited one by one).
function GroupEditor({ g, title, many, editing, ageOptions, onChange, onRemove }: {
  g: GroupRow; title: string; many: boolean; editing: boolean; ageOptions: (empty: string) => React.ReactNode[];
  onChange: (patch: Partial<GroupRow> | ((g: GroupRow) => Partial<GroupRow>)) => void; onRemove?: () => void;
}) {
  const set = (k: keyof GroupRow) => (e: React.FormEvent<HTMLInputElement | HTMLSelectElement>) => { const v = e.currentTarget.value; onChange({ [k]: v }); };
  const setRow = (k: string, field: keyof ClassRow) => (e: React.FormEvent<HTMLInputElement | HTMLSelectElement>) => {
    const v = e.currentTarget.value;
    onChange((x) => ({ classes: x.classes.map((c) => (c._key === k ? { ...c, [field]: v } : c)) }));
  };
  const sorted = sortClasses(g.classes);
  const dated = sorted.filter((c) => c.date);
  // Adds a class every week on the chosen day between the two dates, skipping dates already in the list.
  const weeklyReady = g.day !== '' && g.startTime && g.endTime && g.endTime > g.startTime && g.wFrom && g.wThrough && g.wThrough >= g.wFrom;
  const weekly = weeklyReady ? weeklyClasses(g.wFrom, g.wThrough, Number(g.day), g.startTime, g.endTime) : [];
  const addWeekly = () => onChange((x) => ({ classes: [...x.classes, ...weekly.filter((w) => !x.classes.some((c) => c.date === w.date)).map((w) => ({ ...w, note: '' }))] }));
  // One more class: a week after the last one, at the same time (or the weekly times).
  const addOne = () => onChange((x) => {
    const last = [...x.classes].filter((c) => c.date).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    return { classes: [...x.classes, { _key: key(), date: last ? addDays(last.date, 7) : x.wFrom, startTime: last?.startTime ?? x.startTime, endTime: last?.endTime ?? x.endTime, note: '' }] };
  });
  const timeOptions = [<option key="" value="">Pick</option>, ...TIME_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.title}</option>)];

  return (
    <Card padding={3} radius={2} border>
      <Stack gap={3}>
        <Flex align="center" gap={2}>
          <Box flex={1}><Text weight="medium" size={1}>{title}</Text></Box>
          {onRemove ? <Button mode="bleed" tone="critical" fontSize={1} text="Remove group" onClick={onRemove} /> : null}
        </Flex>
        <Cols min={120}>
          <Field label="Youngest" hint={many ? undefined : 'Empty: everyone the session takes.'}><Select value={g.minAge} onChange={set('minAge')}>{ageOptions(many ? 'Pick' : 'Everyone')}</Select></Field>
          <Field label="Oldest"><Select value={g.maxAge} onChange={set('maxAge')}>{ageOptions(many ? 'Pick' : 'Everyone')}</Select></Field>
          <Field label="Price ($)"><TextInput inputMode="decimal" value={g.cost} onChange={set('cost')} /></Field>
          <Field label="Spots (optional)" hint="Full by itself when this many have paid."><TextInput inputMode="numeric" value={g.capacity} onChange={set('capacity')} /></Field>
        </Cols>
        {editing ? <Flex as="label" gap={2} align="center"><Checkbox checked={g.full} onChange={() => onChange((x) => ({ full: !x.full }))} /><Text size={1}>Full (set by the website when the spots are taken; tick or untick to override)</Text></Flex> : null}
        <Text muted size={1}>Add a class every week, then remove or change any of them (e.g. a holiday), or add single classes.</Text>
        <Cols min={110}>
          <Field label="Every"><Select value={g.day} onChange={set('day')}><option value="">Pick a day</option>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</Select></Field>
          <Field label="Starts"><Select value={g.startTime} onChange={set('startTime')}>{timeOptions}</Select></Field>
          <Field label="Ends"><Select value={g.endTime} onChange={set('endTime')}>{timeOptions}</Select></Field>
          <Field label="From"><TextInput type="date" value={g.wFrom} onChange={set('wFrom')} /></Field>
          <Field label="Through"><TextInput type="date" value={g.wThrough} onChange={set('wThrough')} /></Field>
        </Cols>
        <Flex gap={2} wrap="wrap">
          <Button mode="ghost" fontSize={1} text={weekly.length ? `Add ${weekly.length} weekly classes` : 'Add weekly classes'} disabled={!weekly.length} onClick={addWeekly} />
          <Button mode="ghost" fontSize={1} text="Add a class" onClick={addOne} />
        </Flex>
        {sorted.length ? (
          <Stack gap={2}>
            <Text size={1}>{dated.length} class{dated.length === 1 ? '' : 'es'}{dated.length ? `, ${longDate(dated[0].date)} to ${longDate(dated.at(-1)!.date)}` : ''}</Text>
            {sorted.map((c) => (
              <div key={c._key} style={{ display: 'grid', gridTemplateColumns: 'minmax(140px,1.2fr) minmax(100px,1fr) minmax(100px,1fr) minmax(120px,1.4fr) auto', gap: 8, alignItems: 'center' }}>
                <TextInput type="date" aria-label="Class date" value={c.date} onChange={setRow(c._key, 'date')} />
                <Select aria-label="Starts" value={c.startTime} onChange={setRow(c._key, 'startTime')}>{timeOptions}</Select>
                <Select aria-label="Ends" value={c.endTime} onChange={setRow(c._key, 'endTime')}>{timeOptions}</Select>
                <TextInput aria-label="Note" placeholder="Note (optional)" value={c.note} onChange={setRow(c._key, 'note')} />
                <Button mode="bleed" tone="critical" fontSize={1} text="Remove" onClick={() => onChange((x) => ({ classes: x.classes.filter((y) => y._key !== c._key) }))} />
              </div>
            ))}
          </Stack>
        ) : null}
      </Stack>
    </Card>
  );
}
