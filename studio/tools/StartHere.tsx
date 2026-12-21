// "Start here": the screen the Studio opens on. The jobs editors do most, as big buttons, plus what
// needs attention (new form messages). Each button opens the right document or list directly.
import { useEffect, useState, type ReactNode } from 'react';
import { useClient, useCurrentUser, useWorkspace } from 'sanity';
import { IntentLink } from 'sanity/router';
import { Badge, Box, Card, Flex, Heading, Stack, Text } from '@sanity/ui';
import { ENROLLED_GROQ } from '../shared/enrollment';
import { IMAGE_SIZES, type ImageSize } from '../shared/imageSizes';

type Counts = { messages: number; paid: number };

export function StartHere() {
  const client = useClient({ apiVersion: '2025-10-01' });
  const user = useCurrentUser();
  const { basePath } = useWorkspace();
  const at = (path: string) => `${basePath.replace(/\/$/, '')}/${path}`;
  const [n, setN] = useState<Counts | null>(null);
  useEffect(() => {
    client.fetch<Counts>(`{ "messages": count(*[_type == "submission" && status == "new"]), "paid": count(*[_type == "futuresRegistration" && ${ENROLLED_GROQ}]) }`)
      .then(setN).catch(() => setN(null));
  }, [client]);

  return (
    <Box padding={[4, 5, 6]} style={{ maxWidth: 1000, margin: '0 auto' }}>
      <Stack gap={5}>
        <Stack gap={3}>
          <Heading size={4}>Hi{user?.name ? ` ${user.name.split(' ')[0]}` : ''}, what would you like to do?</Heading>
          <Text muted>Pick a task, or use <b>Structure</b> at the top to browse everything by website page.</Text>
        </Stack>

        <Section title="Needs attention">
          <Tile href={at('structure/messages;new')} title="New form messages" note="Contact forms, trial requests and sign-ups to answer"
            badge={n ? String(n.messages) : undefined} tone={n?.messages ? 'caution' : 'default'} />
          <Tile href={at('registrations')} title="Registrations" note="Players by age group and gender, and group emails"
            badge={n ? `${n.paid} paid` : undefined} />
        </Section>

        <Section title="Post dates">
          <Tile href={at('tryouts')} title="Tryouts" note="Add or change Academy and Club tryouts, by region" />
          <Tile href={at('pricing')} title="Pricing" note="Every price, plus Rec and Futures sessions" />
          <Tile intent={{ intent: 'create', params: { type: 'recSession' } }} title="Add a Recreation session" note="Season dates, registration and price" />
          <Tile intent={{ intent: 'create', params: { type: 'futuresSession' } }} title="Add a Futures session" note="Classes, spots and price" />
          <Tile intent={{ intent: 'create', params: { type: 'event' } }} title="Add a tournament or event" note="Dates, link, logo and colors" />
        </Section>

        <Section title="Edit the website">
          <Tile intent={{ intent: 'edit', params: { id: 'pageHome', type: 'pageHome' } }} title="Home page" note="Every home page section, in order" />
          <Tile href={at('structure/academy')} title="A program page" note="Academy, Club, Recreation or Futures" />
          <Tile href={at('structure/staff')} title="Staff" note="Names, titles, emails and headshots" />
          <Tile intent={{ intent: 'edit', params: { id: 'siteSettings', type: 'siteSettings' } }} title="Site settings" note="Main email, header button, social links" />
        </Section>

        <ImageSizes />
      </Stack>
    </Box>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap={3}>
      <Text size={1} weight="semibold" muted style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>{title}</Text>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: 12 }}>{children}</div>
    </Stack>
  );
}

function Tile({ title, note, href, intent, badge, tone = 'default' }: {
  title: string; note: string; href?: string; intent?: { intent: string; params: Record<string, string> };
  badge?: string; tone?: 'default' | 'caution';
}) {
  const body = (
    <Card padding={4} radius={3} border tone={tone} style={{ height: '100%', cursor: 'pointer' }}>
      <Stack gap={3}>
        <Flex justify="space-between" align="center" gap={2}>
          <Text weight="semibold">{title}</Text>
          {badge ? <Badge tone={tone === 'caution' ? 'caution' : 'primary'}>{badge}</Badge> : null}
        </Flex>
        <Text size={1} muted>{note}</Text>
      </Stack>
    </Card>
  );
  const style = { textDecoration: 'none', color: 'inherit', display: 'block' };
  return intent
    ? <IntentLink intent={intent.intent} params={intent.params} style={style}>{body}</IntentLink>
    : <a href={href} style={style}>{body}</a>;
}

/** Best image sizes for each place on the site (studio/shared/imageSizes.ts), for preparing photos ahead of time. */
function ImageSizes() {
  const rows = Object.values(IMAGE_SIZES) as ImageSize[];
  const cell = { padding: '8px 10px', borderTop: '1px solid var(--card-border-color)', verticalAlign: 'top' } as const;
  return (
    <Stack gap={3}>
      <Text size={1} weight="semibold" muted style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>Image sizes</Text>
      <Card padding={4} radius={3} border>
        <details>
          <summary style={{ cursor: 'pointer' }}><Text as="span" weight="semibold">Best size for each place on the website</Text></summary>
          <Stack gap={4} marginTop={4}>
            <Text size={1} muted>
              Bigger is always fine: the site resizes and compresses every image. Use JPG for photos, and PNG or SVG with a transparent
              background for logos. After uploading, click the image and set the hotspot on the subject, so crops on phones keep it in view.
              Each image field shows its size too, and warns if an upload is too small.
            </Text>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13 }}>
                <thead><tr>{['Where', 'Best size (px)', 'Shape', 'Tip'].map((h) => <th key={h} style={{ ...cell, borderTop: 0, textAlign: 'left', fontWeight: 600 }}>{h}</th>)}</tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.where}>
                      <td style={cell}>{r.where}</td>
                      <td style={{ ...cell, whiteSpace: 'nowrap' }}>{r.best[0]} × {r.best[1]}</td>
                      <td style={cell}>{r.logo ? 'Logo: PNG or SVG' : r.shape === 'any' ? 'Any' : r.shape[0].toUpperCase() + r.shape.slice(1)}</td>
                      <td style={{ ...cell, color: 'var(--card-muted-fg-color)' }}>{r.tip}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Stack>
        </details>
      </Card>
    </Stack>
  );
}
