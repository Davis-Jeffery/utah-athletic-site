// The edit window for an added section (schemaTypes/customSections.ts): a numbered picture of the section
// on the left that stays put while the fields scroll on the right, with a list naming each number. Clicking
// a name jumps to that field. The pictures are studio/static/sections/guide/<type>.png, numbered in
// GUIDE_FIELDS order (shared/customSections.ts). On narrow windows the picture sits above the fields.
import type { ObjectInputProps } from 'sanity';
import { Box, Card, Stack, Text } from '@sanity/ui';
import { CUSTOM_SECTION_TITLE, GUIDE_FIELDS, type CustomSectionType } from '../shared/customSections';

const CSS = `
.ua-guide-wrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; }
@media (min-width: 900px) {
  .ua-guide-wrap { grid-template-columns: minmax(280px, 38%) minmax(0, 1fr); align-items: start; }
  .ua-guide-side { position: sticky; top: 0; max-height: calc(100vh - 180px); overflow-y: auto; }
}
.ua-guide-item { all: unset; display: flex; gap: 10px; align-items: center; cursor: pointer; padding: 4px 6px; border-radius: 6px; }
.ua-guide-item:hover, .ua-guide-item:focus-visible { background: var(--card-muted-bg-color); outline: none; }
`;

const Num = ({ n }: { n: number }) => (
  <span style={{ flex: 'none', width: 22, height: 22, borderRadius: '50%', background: '#f5c542', color: '#111318', font: '700 12px/22px system-ui, sans-serif', textAlign: 'center' }}>{n}</span>
);

export function SectionGuideInput(props: ObjectInputProps) {
  const type = props.schemaType.name as CustomSectionType;
  const guide = GUIDE_FIELDS[type];
  if (!guide) return props.renderDefault(props);
  const title = (name: string) => props.schemaType.fields.find((f) => f.name === name)?.type.title ?? name;
  return (
    <div className="ua-guide-wrap">
      <style>{CSS}</style>
      <div className="ua-guide-side">
        <Card padding={3} radius={3} border tone="transparent">
          <Stack gap={3}>
            <Text size={1} weight="semibold">How a {CUSTOM_SECTION_TITLE[type]} section looks</Text>
            <img src={`/static/sections/guide/${type}.png`} alt="" style={{ width: '100%', display: 'block', borderRadius: 6 }} />
            <Text size={1} muted>Each number is a field on the right. Click a name to jump to it.</Text>
            <Stack gap={1}>
              {guide.map((name, i) => (
                <button key={name} type="button" className="ua-guide-item" onClick={() => props.onPathFocus([name])}>
                  <Num n={i + 1} />
                  <Text size={1}>{title(name)}</Text>
                </button>
              ))}
            </Stack>
          </Stack>
        </Card>
      </div>
      <Box>{props.renderDefault(props)}</Box>
    </div>
  );
}

/** Edit window options for every added section type: as wide as the screen allows, so the picture and the fields both have room. */
export const GUIDE_MODAL = { modal: { type: 'dialog' as const, width: 5 as const } };
