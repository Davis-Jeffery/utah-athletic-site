// Studio > Registrations: every registered player, grouped by US Soccer age group (Aug 1 cutoff) and
// gender. Filter by season, session, age group and gender; then email the group, copy the parents'
// emails or download a CSV. Sending saves a Sent email (emailBroadcast) and asks the website's
// /api/broadcast/ to send it, which works out the same recipients from the same filter.
import { useEffect, useMemo, useState } from 'react';
import { useClient, useCurrentUser } from 'sanity';
import { IntentLink } from 'sanity/router';
import { Badge, Box, Button, Card, Checkbox, Dialog, Flex, Heading, Select, Stack, Text, TextInput } from '@sanity/ui';
import { RichTextEditor } from '../components/RichTextEditor';
import { isEmpty, toPlain, type RichBlock } from '../shared/richText';
import { useToast } from '@sanity/ui/toast';
import {
  GENDERS, SOURCES, ageChart, ageLabel, describe, matches, recipientsOf, seasonEnd, seasonLabel, stateOf,
  type Audience, type Registrant,
} from '../shared/registrants';

// The website that sends the emails. Change when the site moves to its own domain.
const SITE_URL = (process.env.SANITY_STUDIO_SITE_URL || 'https://utah-athletic-site.vercel.app').replace(/\/$/, '');
// Paid means enrolled (paid, or partly refunded and still in the program); Removed includes refunded in full (stateOf).
const PAYMENT = [{ value: 'paid', label: 'Enrolled (paid)' }, { value: 'balance', label: 'Balance due' }, { value: 'pending', label: 'Checkout started' }, { value: 'removed', label: 'Removed' }];
const owes = (r: Registrant) => (r.balanceDue && stateOf(r) === 'paid' ? r.balanceDue : 0);
const dollars = (n: number) => '$' + (n % 1 ? n.toFixed(2) : String(n));
const stateLabel = (r: Registrant) => PAYMENT.find((p) => p.value === stateOf(r))?.label.replace(/ \(.*\)/, '') ?? r.payment ?? '';

const cell: React.CSSProperties = { padding: '8px 10px', borderBottom: '1px solid var(--card-border-color)', textAlign: 'left', verticalAlign: 'top', whiteSpace: 'nowrap' };
const genderLabel = (g?: string) => GENDERS.find((x) => x.value === g)?.label ?? g ?? '';

export function Registrations() {
  const client = useClient({ apiVersion: '2025-10-01' });
  const user = useCurrentUser();
  const toast = useToast();
  const [all, setAll] = useState<Registrant[] | null>(null);
  const [a, setA] = useState<Audience>({ program: SOURCES[0].program, payments: ['paid'] });
  const [compose, setCompose] = useState(false);
  const [chart, setChart] = useState(false);

  const load = () => Promise.all(SOURCES.map((s) => client.fetch<Record<string, any>[]>(s.query).then((docs) => docs.map(s.toRegistrant))))
    .then((lists) => setAll(lists.flat()))
    .catch(() => setAll([]));
  useEffect(() => { load(); }, [client]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clicking a player opens their registration (to remove them, refund or read the history).
  const docType = SOURCES.find((s) => s.program === a.program)?.docType ?? 'futuresRegistration';
  const inProgram = useMemo(() => (all ?? []).filter((r) => r.program === a.program), [all, a.program]);
  // Futures registers by session, so the page filters by session (and the session's age group), not season.
  const inSeason = inProgram;
  // Session and session age group filters, with counts (ignoring their own picks and the age and gender picks).
  const forChips = inSeason.filter((r) => matches(r, { ...a, sessions: [], groups: [], ages: [], genders: [] }));
  const sessions = [...new Map(inSeason.filter((r) => r.sessionId).map((r) => [r.sessionId!, { id: r.sessionId!, title: r.sessionTitle ?? r.session ?? '', start: r.sessionStart ?? '' }])).values()]
    .sort((x, y) => x.start.localeCompare(y.start) || x.title.localeCompare(y.title));
  const inPickedSessions = forChips.filter((r) => !a.sessions?.length || a.sessions.includes(r.sessionId ?? ''));
  const groups = [...new Set(inSeason.map((r) => r.group).filter(Boolean) as string[])]
    .sort((x, y) => parseInt(x.replace(/\D+/, ''), 10) - parseInt(y.replace(/\D+/, ''), 10) || x.localeCompare(y));
  const pickSession = (id: string) => setA((x) => ({ ...x, sessions: id ? [id] : [], sessionNames: sessions.filter((s) => s.id === id).map((s) => s.title), groups: [] }));
  // Counts for the grid ignore the age and gender picks, so the grid always shows the whole season.
  const base = inSeason.filter((r) => matches(r, { ...a, ages: [], genders: [] }));
  const rows = inSeason.filter((r) => matches(r, a)).sort((x, y) => (x.ageNumber ?? 99) - (y.ageNumber ?? 99) || (x.gender ?? '').localeCompare(y.gender ?? '') || x.last.localeCompare(y.last));
  const families = recipientsOf(rows);
  // A player in several sessions has a row per session; count them once.
  const players = new Set(rows.map((r) => `${(r.email ?? '').toLowerCase()}|${r.first.toLowerCase()}|${r.last.toLowerCase()}|${r.birthDate ?? ''}`)).size;
  const count = (n?: number, g?: string) => base.filter((r) => (n == null || r.ageNumber === n) && (!g || r.gender === g)).length;
  const toggle = <K extends 'ages' | 'genders' | 'groups' | 'payments'>(k: K, v: NonNullable<Audience[K]>[number]) =>
    setA((x) => { const cur = (x[k] ?? []) as (typeof v)[]; return { ...x, [k]: cur.includes(v) ? cur.filter((y) => y !== v) : [...cur, v] }; });
  // Players per session and per session age group, by gender (ignores the session, group, age and gender picks).
  const bySession = sessions.map((x) => {
    const inS = forChips.filter((r) => r.sessionId === x.id);
    const gs = groups.filter((g) => inS.some((r) => r.group === g));
    return { ...x, rows: inS, groups: gs };
  }).filter((x) => x.rows.length && (!a.sessions?.length || a.sessions.includes(x.id)));
  const tally = (rs: Registrant[], g?: string) => rs.filter((r) => !g || r.gender === g).length;
  // Click a number: show exactly that session, group and gender.
  const pick = (id: string, group?: string, gender?: string) => setA((x) => ({
    ...x, sessions: [id], sessionNames: sessions.filter((s) => s.id === id).map((s) => s.title), groups: group ? [group] : [], ages: [], genders: gender ? [gender] : [],
  }));

  const copy = async () => {
    await navigator.clipboard.writeText(families.map((f) => f.email).join(', '));
    toast.push({ status: 'success', title: `Copied ${families.length} email addresses` });
  };
  const csv = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Player first', 'Player last', 'Age group', 'Gender', 'Birth date', 'Session', 'Session age group', 'Season', 'Parent', 'Email', 'Phone', 'Status'],
      ...rows.map((r) => [r.first, r.last, r.ageNumber != null ? ageLabel(r.ageNumber) : '', genderLabel(r.gender), r.birthDate, r.sessionTitle ?? r.session, r.group, r.season, r.parentName, r.email, r.phone, stateLabel(r) + (owes(r) ? ', owes ' + dollars(owes(r)) : '')])];
    const url = URL.createObjectURL(new Blob([lines.map((l) => l.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `${describe(a).replace(/[^\w]+/g, '-').toLowerCase()}.csv` });
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Box padding={[3, 4, 5]} style={{ maxWidth: 1200, margin: '0 auto' }}>
      <Stack gap={5}>
        <Stack gap={3}>
          <Heading size={3}>Registrations</Heading>
          <Text muted size={1}>Futures players by session, the session's age group and gender. Pick a group, then email it, copy the emails or download a list.</Text>
        </Stack>

        <Card padding={4} radius={3} border>
          <Stack gap={4}>
            <Flex gap={3} wrap="wrap" align="flex-end">
              {SOURCES.length > 1 ? (
                <Stack gap={2} style={{ minWidth: 160 }}>
                  <Text size={1} weight="medium">Program</Text>
                  <Select value={a.program} onChange={(e) => setA({ program: e.currentTarget.value, payments: ['paid'] })}>
                    {SOURCES.map((s) => <option key={s.program} value={s.program}>{s.label}</option>)}
                  </Select>
                </Stack>
              ) : null}
              <Stack gap={2} style={{ minWidth: 240 }}>
                <Text size={1} weight="medium">Session</Text>
                <Select value={a.sessions?.[0] ?? ''} onChange={(e) => pickSession(e.currentTarget.value)}>
                  <option value="">All sessions ({forChips.length})</option>
                  {sessions.map((x) => <option key={x.id} value={x.id}>{x.title} ({forChips.filter((r) => r.sessionId === x.id).length})</option>)}
                </Select>
              </Stack>
              <Stack gap={2}>
                <Text size={1} weight="medium">Status</Text>
                <Flex gap={3} wrap="wrap">
                  {PAYMENT.map((p) => (
                    <Flex key={p.value} as="label" gap={2} align="center" style={{ cursor: 'pointer' }}>
                      <Checkbox checked={(a.payments ?? []).includes(p.value)} onChange={() => toggle('payments', p.value)} />
                      <Text size={1}>{p.label}</Text>
                    </Flex>
                  ))}
                </Flex>
              </Stack>
            </Flex>

            {groups.length ? (
              <Stack gap={2}>
                <Text size={1} weight="medium">Age group <Text as="span" size={1} muted>(the session's group they joined; none picked = all)</Text></Text>
                <Flex gap={2} wrap="wrap">
                  {groups.map((g) => {
                    const on = (a.groups ?? []).includes(g), c = inPickedSessions.filter((r) => r.group === g).length;
                    return <Button key={g} text={`${g} · ${c}`} mode={on ? 'default' : 'ghost'} tone={on ? 'primary' : 'default'} fontSize={1} padding={2} disabled={!c && !on} onClick={() => toggle('groups', g)} />;
                  })}
                </Flex>
              </Stack>
            ) : null}

            <Stack gap={2}>
              <Text size={1} weight="medium">Gender</Text>
              <Flex gap={2}>
                <Button text="Boys and girls" mode={!(a.genders ?? []).length ? 'default' : 'ghost'} tone={!(a.genders ?? []).length ? 'primary' : 'default'} fontSize={1} padding={2} onClick={() => setA((x) => ({ ...x, genders: [] }))} />
                {GENDERS.map((g) => {
                  const on = (a.genders ?? []).length === 1 && a.genders![0] === g.value;
                  return <Button key={g.value} text={`${g.label} · ${count(undefined, g.value)}`} mode={on ? 'default' : 'ghost'} tone={on ? 'primary' : 'default'} fontSize={1} padding={2} onClick={() => setA((x) => ({ ...x, genders: [g.value] }))} />;
                })}
              </Flex>
            </Stack>
          </Stack>
        </Card>


        <Card padding={4} radius={3} border tone="primary">
          <Flex gap={3} wrap="wrap" align="center" justify="space-between">
            <Stack gap={2}>
              <Text weight="medium">{describe(a)}</Text>
              <Text size={1} muted>{players} player{players === 1 ? '' : 's'} · {families.length} famil{families.length === 1 ? 'y' : 'ies'}{rows.length > players ? ` · ${rows.length} registrations (some in more than one session)` : ''}</Text>
              {rows.length ? <Text size={1} muted>Click a player to open their registration: payment, history, and Remove from program (with or without a refund).</Text> : null}
            </Stack>
            <Flex gap={2} wrap="wrap">
              <Button text="Email this group" tone="primary" disabled={!families.length} onClick={() => setCompose(true)} />
              <Button text="Copy emails" mode="ghost" disabled={!families.length} onClick={copy} />
              <Button text="Download CSV" mode="ghost" disabled={!rows.length} onClick={csv} />
            </Flex>
          </Flex>
        </Card>

        {all === null ? <Text muted>Loading…</Text> : rows.length ? (
          <Card radius={3} border style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr>{['Player', 'Age group', 'Gender', 'Birth date', 'Session', 'Group', 'Status', 'Parent', 'Email', 'Phone'].map((h) => <th key={h} style={{ ...cell, fontWeight: 500 }}><Text size={1} muted>{h}</Text></th>)}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td style={cell}>
                      <Text size={1} weight="medium">
                        <IntentLink intent="edit" params={{ id: r.id, type: docType }} title="Open the registration: payment, history, Remove from program" style={{ color: 'inherit' }}>{r.first} {r.last}</IntentLink>
                      </Text>
                    </td>
                    <td style={cell}><Badge tone="primary">{r.ageNumber != null ? ageLabel(r.ageNumber) : '?'}</Badge></td>
                    <td style={cell}><Text size={1}>{genderLabel(r.gender)}</Text></td>
                    <td style={cell}><Text size={1}>{r.birthDate}</Text></td>
                    <td style={cell}><Text size={1}>{r.sessionTitle ?? r.session}</Text></td>
                    <td style={cell}><Text size={1}>{r.group ?? ''}</Text></td>
                    <td style={cell}>
                      <Flex gap={1} wrap="wrap">
                        <Badge tone={stateOf(r) === 'paid' ? 'positive' : stateOf(r) === 'removed' ? 'critical' : 'caution'}>{stateLabel(r)}</Badge>
                        {owes(r) ? <Badge tone="caution">Owes {dollars(owes(r))}</Badge> : null}
                      </Flex>
                    </td>
                    <td style={cell}><Text size={1}>{r.parentName}</Text></td>
                    <td style={cell}><Text size={1}><a href={`mailto:${r.email}`}>{r.email}</a></Text></td>
                    <td style={cell}><Text size={1}>{r.phone}</Text></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ) : <Card padding={4} radius={3} border><Text muted size={1}>No registrations match. {inProgram.length ? 'Try a different season or group.' : 'Registrations appear here as families register on the website.'}</Text></Card>}

        {/* Counts per session and its age groups, boys and girls; click a number to pick that group. */}
        {bySession.length ? (
          <Card padding={4} radius={3} border>
            <Stack gap={3}>
              <Text size={1} weight="medium">Players by session</Text>
              <Box style={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'collapse', fontSize: 13, minWidth: 420 }}>
                  <thead><tr>{['', ...GENDERS.map((g) => g.label), 'Total'].map((h) => <th key={h} style={{ ...cell, fontWeight: 500 }}><Text size={1} muted>{h}</Text></th>)}</tr></thead>
                  <tbody>
                    {bySession.flatMap((x) => [
                      <tr key={x.id} style={{ background: 'var(--card-muted-bg-color, transparent)' }}>
                        <td style={cell}><Text size={1} weight="semibold">{x.title}</Text></td>
                        {[...GENDERS.map((g) => g.value), undefined].map((g) => (
                          <td key={g ?? 'all'} style={cell}><Button mode="bleed" padding={1} fontSize={1} text={String(tally(x.rows, g))} onClick={() => pick(x.id, undefined, g)} /></td>
                        ))}
                      </tr>,
                      ...(x.groups.length > 1 || (x.groups.length === 1 && x.rows.some((r) => !r.group)) ? x.groups.map((grp) => {
                        const rs = x.rows.filter((r) => r.group === grp);
                        return (
                          <tr key={`${x.id}:${grp}`}>
                            <td style={{ ...cell, paddingLeft: 26 }}><Text size={1}>{grp}</Text></td>
                            {[...GENDERS.map((g) => g.value), undefined].map((g) => (
                              <td key={g ?? 'all'} style={cell}><Button mode="bleed" padding={1} fontSize={1} text={String(tally(rs, g))} onClick={() => pick(x.id, grp, g)} /></td>
                            ))}
                          </tr>
                        );
                      }) : []),
                    ])}
                  </tbody>
                </table>
              </Box>
            </Stack>
          </Card>
        ) : null}

        <Stack gap={3}>
          <Box><Button mode="bleed" fontSize={1} text={chart ? 'Hide the age group chart' : `Show the age group chart${a.season ? ` for ${a.season}` : ''}`} onClick={() => setChart(!chart)} /></Box>
          {chart ? <AgeChart season={a.season} /> : null}
        </Stack>
      </Stack>

      {compose ? (
        <Compose audience={a} families={families.length} players={rows.length} user={user} onClose={() => setCompose(false)}
          onSent={(n) => { setCompose(false); toast.push({ status: 'success', title: `Sent to ${n} families`, description: 'See it under Sent emails.' }); }}
          send={async (subject, blocks) => {
            const id = `emailBroadcast.${crypto.randomUUID()}`;
            await client.create({
              _id: id, _type: 'emailBroadcast', status: 'queued', createdAt: new Date().toISOString(),
              // The formatted message (bodyRich), and the same as plain text for the record.
              subject, body: toPlain(blocks), bodyRich: JSON.stringify(blocks), audience: a, audienceLabel: describe(a), sentBy: user ? `${user.name} <${user.email}>` : undefined,
            });
            const r = await fetch(`${SITE_URL}/api/broadcast/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
            const out = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(out.error || `The website couldn't send it (error ${r.status}).`);
            return out.sent as number;
          }} />
      ) : null}
    </Box>
  );
}

function AgeChart({ season }: { season?: string }) {
  const end = season ? Number(season.slice(0, 4)) + 1 : seasonEnd(new Date().toISOString().slice(0, 10));
  const fmt = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <Card padding={4} radius={3} border>
      <Stack gap={3}>
        <Text size={1} muted>{seasonLabel(end)} season. Birth dates in each age group under the Aug 1 cutoff. Check against US Soccer's age group calculator if in doubt.</Text>
        <table style={{ borderCollapse: 'collapse', fontSize: 13 }}>
          <tbody>
            {ageChart(end).map((r) => (
              <tr key={r.n}><td style={cell}><Text size={1} weight="medium">{r.label}</Text></td><td style={cell}><Text size={1}>{fmt(r.from)} to {fmt(r.to)}</Text></td></tr>
            ))}
          </tbody>
        </table>
      </Stack>
    </Card>
  );
}

function Compose({ audience, families, players, user, onClose, onSent, send }: {
  audience: Audience; families: number; players: number; user: ReturnType<typeof useCurrentUser>;
  onClose: () => void; onSent: (n: number) => void; send: (subject: string, blocks: RichBlock[]) => Promise<number>;
}) {
  const [subject, setSubject] = useState('');
  const [blocks, setBlocks] = useState<RichBlock[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    if (!window.confirm(`Send "${subject}" to ${families} families?`)) return;
    setBusy(true); setError('');
    try { onSent(await send(subject.trim(), blocks)); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Dialog id="compose" header={`Email ${describe(audience)}`} onClose={busy ? undefined : onClose} width={2}
      footer={
        <Flex gap={2} justify="flex-end" padding={3}>
          <Button text="Cancel" mode="ghost" disabled={busy} onClick={onClose} />
          <Button text={busy ? 'Sending…' : `Send to ${families} families`} tone="primary" disabled={busy || !subject.trim() || isEmpty(blocks)} onClick={go} />
        </Flex>
      }>
      <Box padding={4}>
        <Stack gap={4}>
          <Text size={1} muted>{players} players, {families} families. Each family gets its own copy in the site's email design, starting "Hi [parent's first name],". Replies come to {user?.email ?? 'you'}. Use Insert name for each family's names; the same fields, e.g. {'{Player first name}'}, work in the subject.</Text>
          <Stack gap={2}><Text size={1} weight="medium">Subject</Text><TextInput value={subject} onChange={(e) => setSubject(e.currentTarget.value)} placeholder="e.g. Saturday's session moves to 10 AM" /></Stack>
          <Stack gap={2}><Text size={1} weight="medium">Message</Text><RichTextEditor onChange={setBlocks} disabled={busy} placeholder="Write it like a normal email. Select text to make it bold, italic or a link." /></Stack>
          {error ? <Card padding={3} radius={2} tone="critical"><Text size={1}>{error}</Text></Card> : null}
        </Stack>
      </Box>
    </Dialog>
  );
}
