// "On the website today" at the top of a Recreation or Futures session: what families see on today's
// date (status, price and early bird, the button), worked out by the same rules as the site
// (studio/shared/seasonStatus.ts). Shows only; it saves nothing.
import { Card, Stack, Text } from '@sanity/ui';
import { useFormValue } from 'sanity';
import { sessionSummary } from '../shared/seasonStatus';

const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function SessionStatusNow() {
  const doc = useFormValue([]) as Record<string, any> | undefined;
  const sum = doc ? sessionSummary(doc, todayIso()) : null;
  return (
    <Card padding={3} radius={2} tone={sum?.tone ?? 'transparent'} border>
      <Stack gap={3}>
        {sum ? (
          <>
            <Text size={2} weight="semibold">{sum.headline}</Text>
            {sum.lines.map((l) => <Text key={l} size={1} muted>{l}</Text>)}
          </>
        ) : <Text size={1} muted>Add the dates to see what the website shows.</Text>}
      </Stack>
    </Card>
  );
}
