// "Assigned to" on a form submission: the usual person picker, and when someone is picked the website
// emails them the submission with buttons to set its status (/api/submissions/assigned/). The site
// reads the assignee from the saved submission and emails each assignment once.
import { useEffect, useRef, useState } from 'react';
import { useCurrentUser, useFormValue, type ReferenceInputProps } from 'sanity';
import { Card, Stack, Text } from '@sanity/ui';

const SITE_URL = (process.env.SANITY_STUDIO_SITE_URL || 'https://utah-athletic-site.vercel.app').replace(/\/$/, '');
type Note = { tone: 'default' | 'positive' | 'caution' | 'critical'; text: string };

export function AssignNotify(props: ReferenceInputProps) {
  const id = String(useFormValue(['_id']) ?? '').replace(/^drafts\./, '');
  const user = useCurrentUser();
  const ref = (props.value as { _ref?: string } | undefined)?._ref;
  const prev = useRef(ref);
  const [note, setNote] = useState<Note | null>(null);

  useEffect(() => {
    if (ref === prev.current) return;
    prev.current = ref;
    if (!ref || !id) { setNote(null); return; }
    setNote({ tone: 'default', text: 'Emailing them…' });
    let live = true;
    // Give the Studio a moment to save the change before the website reads it.
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`${SITE_URL}/api/submissions/assigned/`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, staff: ref, by: user?.name }),
        });
        const out = await r.json().catch(() => ({}));
        if (!live) return;
        if (r.status === 404 && !out.error) setNote({ tone: 'caution', text: `The website (${SITE_URL}) doesn't have this feature yet, so nobody was emailed.` });
        else if (out.skipped) setNote({ tone: 'caution', text: `${out.skipped} Add one under Staff to email them.` });
        else if (out.already) setNote({ tone: 'positive', text: 'They were already emailed about this one.' });
        else if (out.ok) setNote({ tone: 'positive', text: `Emailed ${out.sentTo}. They can reply to the family and update the status from that email.` });
        else setNote({ tone: 'critical', text: out.error ?? 'The email couldn\'t be sent.' });
      } catch {
        if (live) setNote({ tone: 'critical', text: `Couldn't reach the website (${SITE_URL}), so nobody was emailed.` });
      }
    }, 1500);
    return () => { live = false; clearTimeout(t); };
  }, [ref, id, user?.name]);

  return (
    <Stack gap={3}>
      {props.renderDefault(props)}
      {note ? <Card padding={3} radius={2} tone={note.tone}><Text size={1}>{note.text}</Text></Card> : (
        <Text size={1} muted>Picking someone emails them this message, with buttons to mark it In progress or Done.</Text>
      )}
    </Stack>
  );
}
