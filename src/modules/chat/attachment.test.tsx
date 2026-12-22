// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChatAttachment, previewableImage } from './attachment';

vi.mock('./api', () => ({ chatResource: (path: string) => '/api/chat' + path, safeId: encodeURIComponent }));

it.each([
  ['file.pdf', 'application/pdf'],
  ['report.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['report.DOCX', 'image/png'],
  ['file', 'application/pdf'],
])('keeps %s download-only in both conversation views', (name, mime_type) => {
  const file = { name, mime_type };
  expect(previewableImage(file)).toBe(false);
  const html = renderToStaticMarkup(<ChatAttachment id="example" file={file} />);
  expect(html).toContain('href="/api/chat/files/example"');
  expect(html).toContain('download');
  expect(html).not.toContain('/preview');
});

it('keeps image previews and attachment links with pending metadata', () => {
  expect(renderToStaticMarkup(<ChatAttachment id="photo" file={{ name: 'sample.png', mime_type: 'image/png' }} />))
    .toContain('/files/photo/preview');
  expect(renderToStaticMarkup(<ChatAttachment id="pending" file={undefined} />)).toContain('/files/pending');
});
