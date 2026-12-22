// The edit window for an added section (schemaTypes/customSections.ts): a numbered picture of the section
// on the left, half the window, that stays put while the fields scroll on the right, with a list naming
// each number. Clicking a name jumps to that field; clicking the picture opens it full screen. The part
// you're editing (or pointing at in the list) is highlighted on the picture. The pictures are
// studio/static/sections/guide/<type>.png, numbered in GUIDE_FIELDS order (shared/customSections.ts), and
// each part's position on them is in shared/sectionGuideBoxes.ts; both come from the same script.
// In a narrow window or panel the picture sits above the fields.
import { useState } from 'react';
import type { ObjectInputProps } from 'sanity';
import { Box, Card, Dialog, Stack, Text } from '@sanity/ui';
import { CUSTOM_SECTION_TITLE, GUIDE_FIELDS, type CustomSectionType } from '../shared/customSections';
import { GUIDE_BOXES } from '../shared/sectionGuideBoxes';

// Side by side when the edit window is wide enough, by the window's own width (a container query): in the
// Visual editor's narrow side panel the picture sits above the fields instead of squeezing beside them.
const CSS = `
.ua-guide-box { container-type: inline-size; }
.ua-guide-wrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; }
@container (min-width: 760px) {
  .ua-guide-wrap { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; }
  .ua-guide-side { position: sticky; top: 0; max-height: calc(100vh - 160px); overflow-y: auto; }
}
.ua-guide-item { all: unset; display: flex; gap: 10px; align-items: center; cursor: pointer; padding: 4px 6px; border-radius: 6px; }
.ua-guide-item:hover, .ua-guide-item:focus-visible, .ua-guide-item[data-on] { background: var(--card-muted-bg-color); outline: none; }
.ua-guide-pic { all: unset; display: block; position: relative; width: 100%; overflow: hidden; border-radius: 6px; cursor: zoom-in; }
.ua-guide-pic img { display: block; width: 100%; }
.ua-guide-hi { position: absolute; border: 3px solid #f5c542; border-radius: 8px; box-shadow: 0 0 0 9999px rgba(0, 0, 0, .5), 0 0 18px rgba(245, 197, 66, .6); pointer-events: none; transition: all .2s; }
`;

const YELLOW = '#f5c542';
const Num = ({ n, on }: { n: number; on?: boolean }) => (
  <span style={{ flex: 'none', width: 22, height: 22, borderRadius: '50%', background: YELLOW, color: '#111318', font: '700 12px/22px system-ui, sans-serif', textAlign: 'center', boxShadow: on ? `0 0 0 3px ${YELLOW}55` : undefined }}>{n}</span>
);

/** The picture, with the highlighted part outlined and the rest dimmed. */
function Picture({ type, active }: { type: CustomSectionType; active: string | null }) {
  const box = active ? GUIDE_BOXES[type]?.[active] : undefined;
  return (
    <>
      <img src={`/static/sections/guide/${type}.png`} alt="" />
      {box ? <span className="ua-guide-hi" style={{ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }} /> : null}
    </>
  );
}

export function SectionGuideInput(props: ObjectInputProps) {
  const type = props.schemaType.name as CustomSectionType;
  const guide = GUIDE_FIELDS[type];
  const [hover, setHover] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  if (!guide) return props.renderDefault(props);
  const title = (name: string) => props.schemaType.fields.find((f) => f.name === name)?.type.title ?? name;
  // The field being edited: the first step of the focus path, when it's one of the numbered parts.
  const first = props.focusPath[0];
  const focused = typeof first === 'string' && guide.includes(first) ? first : null;
  const active = hover ?? focused;
  const name = CUSTOM_SECTION_TITLE[type];

  return (
    <div className="ua-guide-box"><div className="ua-guide-wrap">
      <style>{CSS}</style>
      <div className="ua-guide-side">
        <Card padding={3} radius={3} border tone="transparent">
          <Stack gap={3}>
            <Text size={1} weight="semibold">How a {name} section looks</Text>
            <button type="button" className="ua-guide-pic" title="Click to see it full screen" onClick={() => setZoom(true)}>
              <Picture type={type} active={active} />
            </button>
            <Text size={1} muted>Each number is a field on the right; the one you're editing lights up. Click a name to jump to it, or the picture to see it full screen.</Text>
            <Stack gap={1}>
              {guide.map((f, i) => (
                <button key={f} type="button" className="ua-guide-item" data-on={active === f ? '' : undefined}
                  onClick={() => props.onPathFocus([f])} onMouseEnter={() => setHover(f)} onMouseLeave={() => setHover(null)}>
                  <Num n={i + 1} on={active === f} />
                  <Text size={1} weight={active === f ? 'semibold' : 'regular'}>{title(f)}</Text>
                </button>
              ))}
            </Stack>
          </Stack>
        </Card>
      </div>
      <Box>{props.renderDefault(props)}</Box>
      {zoom ? (
        // A Sanity dialog on top of the edit window, so Esc and clicking outside close only this one.
        <Dialog id={`ua-guide-zoom-${type}`} header={`How a ${name} section looks`} width={5} onClose={() => setZoom(false)} onClickOutside={() => setZoom(false)}>
          <Box padding={3}>
            <button type="button" className="ua-guide-pic" style={{ cursor: 'zoom-out' }} title="Close" onClick={() => setZoom(false)}>
              <Picture type={type} active={focused} />
            </button>
          </Box>
        </Dialog>
      ) : null}
    </div></div>
  );
}

/** Edit window options for every added section type: as wide as the screen allows, so the picture and the fields both have room. */
export const GUIDE_MODAL = { modal: { type: 'dialog' as const, width: 5 as const } };
