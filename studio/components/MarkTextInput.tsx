// The editor for paragraph text on the website (any multi-line text field, txt() in helpers.ts): bold,
// italic, links and bulleted or numbered lists, with the email editor (RichTextEditor.tsx). Saves the text
// with simple marks (studio/shared/markText.ts) in the same text field, so plain text opens as it was.
import { useCallback, useMemo } from 'react';
import { set, unset, type TextInputProps } from 'sanity';
import { RichTextEditor } from './RichTextEditor';
import { isEmpty, type RichBlock } from '../shared/richText';
import { blocksToMark, markToBlocks } from '../shared/markText';

export function MarkTextInput(props: TextInputProps) {
  const { value, onChange, readOnly, schemaType } = props;
  const blocks = useMemo(() => markToBlocks(value), [value]);
  const change = useCallback((next: RichBlock[]) => onChange(isEmpty(next) ? unset() : set(blocksToMark(next))), [onChange]);
  const rows = (schemaType as { rows?: number }).rows ?? 3;
  return <RichTextEditor value={blocks} onChange={change} disabled={readOnly} fields={[]} minHeight={Math.max(72, rows * 26)} label={schemaType.title ?? 'Text'} placeholder={(schemaType as { placeholder?: string }).placeholder ?? ''} />;
}
