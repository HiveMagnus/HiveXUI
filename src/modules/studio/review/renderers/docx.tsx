import { useCallback, useEffect, useRef, useState } from 'react';
import { docxPreviewSchema } from '@contracts/ardentstudio.generated';
import { FileText } from 'lucide-react';
import { EmptyState, LoadingRows } from '@ui';
import { errorMessage } from '../../../magnus/api/errors';
import { StudioApiError } from '../../api/client';
import { textOffset } from '../anchors';
import { getRevisionDocx, type DocxDocument } from '../api';
import { DownloadButton, paint, rangeAt, useSelection, type RendererProps } from './shared';

type Loaded = { status: 'loading' } | { status: 'unavailable'; message: string } | { status: 'error'; error: unknown } | { status: 'ready'; document: DocxDocument };

/** The stored conversion of a DOCX revision, or why there is none. */
export function useDocx(revisionId: string, sha256: string): Loaded {
  const [state, setState] = useState<Loaded>({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    getRevisionDocx(revisionId, controller.signal).then(
      (document) => {
        if (controller.signal.aborted) return;
        if (document.source.kind !== 'revision' || document.source.id !== revisionId || document.blob_sha256 !== sha256) {
          setState({ status: 'error', error: new Error('The preview does not match this revision.') });
          return;
        }
        setState({ status: 'ready', document });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof StudioApiError && (error.status === 501 || error.code === 'DOCX_CONVERTER_UNAVAILABLE')) setState({ status: 'unavailable', message: error.message });
        else setState({ status: 'error', error });
      },
    );
    return () => controller.abort();
  }, [revisionId, sha256]);
  if (state.status === 'ready' && (state.document.source.id !== revisionId || state.document.blob_sha256 !== sha256)) return { status: 'loading' };
  return state;
}

export function DocxUnavailable({ content, name }: Pick<RendererProps, 'content' | 'name'>) {
  return (
    <EmptyState
      icon={<FileText className="size-6" />}
      title="Word preview is unavailable"
      message="Download the Word document to read it. You can still comment on the whole file."
      action={<DownloadButton content={content} name={name} />}
    />
  );
}

/** Use the stored text for every selection, even when displaying table cells.
 * Prior converters supplied only a paragraph index. */
function WordBody({ document, content, name }: Pick<RendererProps, 'content' | 'name'> & { document: DocxDocument }) {
  const layout = docxPreviewSchema.safeParse(document.document);
  const paragraphs = new Map(document.paragraphs.map(item => [item.id, item.text]));
  const paragraph = (id: string, heading?: number) => (
    <p key={id} data-paragraph-id={id} className="review-docx__paragraph"
      {...(heading ? { role: 'heading', 'aria-level': heading } : {})}>{paragraphs.get(id)}</p>
  );
  if (!document.paragraphs.some(item => item.text.trim())) return (
    <EmptyState compact title="No body text to preview" message="Download the original to see images or other content."
      action={<DownloadButton content={content} name={name} />} />
  );
  if (!layout.success) return document.paragraphs.map(item => paragraph(item.id));
  return <>
    <div className="review-docx__note">
      <span>Final text · Download the original for images, markup and page layout.</span>
      {layout.data.losses.length > 0 && <span>Some Word features could not be converted.</span>}
    </div>
    {layout.data.blocks.map((block, index) => block.type === 'paragraph' ? paragraph(block.id, block.heading) : (
      <table key={index} aria-label={`Word table in ${name}`}><tbody>
        {block.rows.map((row, r) => <tr key={r}>
          {row.map((cell, c) => <td key={c}>{cell.map(id => paragraph(id))}</td>)}
        </tr>)}
      </tbody></table>
    ))}
  </>;
}

export default function DocxRenderer({ revision, content, name, comments, focused, onAnchor, readOnly }: RendererProps) {
  const state = useDocx(revision.id, revision.blob_sha256);
  const root = useRef<HTMLDivElement>(null);
  const select = useCallback(
    (range: Range) => {
      const paragraph = (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement)?.closest<HTMLElement>('[data-paragraph-id]');
      const end = (range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement)?.closest<HTMLElement>('[data-paragraph-id]');
      if (!paragraph || paragraph !== end) return;
      const start = textOffset(paragraph, range.startContainer, range.startOffset);
      const stop = textOffset(paragraph, range.endContainer, range.endOffset);
      const quote = (paragraph.textContent ?? '').slice(start, stop);
      if (quote.trim()) onAnchor({ kind: 'docx', paragraph_id: paragraph.dataset.paragraphId!, start, end: stop, quote });
    },
    [onAnchor],
  );
  useSelection(root, select, !readOnly && state.status === 'ready');
  useEffect(() => {
    const element = root.current;
    if (!element || state.status !== 'ready') return;
    const ranges = (match: (id: string) => boolean) =>
      comments.flatMap((comment) => {
        if (comment.anchor.kind !== 'docx' || comment.state !== 'open' || !match(comment.id)) return [];
        const anchor = comment.anchor;
        const paragraph = [...element.querySelectorAll<HTMLElement>('[data-paragraph-id]')].find((item) => item.dataset.paragraphId === anchor.paragraph_id);
        const range = paragraph ? rangeAt(paragraph, anchor.start, anchor.end) : null;
        return range ? [range] : [];
      });
    const clearAll = paint('review-comment', ranges((id) => id !== focused));
    const clearFocus = paint('review-focus', ranges((id) => id === focused));
    return () => {
      clearAll();
      clearFocus();
    };
  }, [comments, focused, state]);

  if (state.status === 'loading') return <LoadingRows rows={6} />;
  if (state.status === 'unavailable') return <DocxUnavailable content={content} name={name} />;
  if (state.status === 'error') return <EmptyState compact tone="warning" title="The Word document could not be read" message={errorMessage(state.error)} action={<DownloadButton content={content} name={name} />} />;
  return (
    <div ref={root} className="review-docx" tabIndex={0} aria-label={`${name}. Select text in a paragraph to comment on it.`}>
      <WordBody document={state.document} content={content} name={name} />
    </div>
  );
}
