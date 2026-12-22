import type { MattermostFileInfo } from '@contracts/chattermost.generated';
import { chatResource, safeId } from './api';

type Attachment = Pick<MattermostFileInfo, 'name' | 'mime_type'>;

function isDocument(file: Attachment) {
  return /\.(pdf|docx)$/i.test(file.name) || file.mime_type === 'application/pdf' ||
    file.mime_type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
}

export function previewableImage(file?: Attachment) {
  return !!file && !isDocument(file) && /^image\/(png|jpeg|gif|webp)$/.test(file.mime_type);
}

/** The server checks membership on every download. Never embed a document as a preview. */
export function ChatAttachment({ id, file }: { id: string; file: Attachment | undefined }) {
  const path = '/files/' + safeId(id);
  return <a href={chatResource(path)} target="_blank" rel="noreferrer" download={file && isDocument(file) ? true : undefined}>
    {file && previewableImage(file) && <img className="chat-preview" src={chatResource(path + '/preview')} alt={file.name} loading="lazy" />}
    {file?.name || 'Open attachment'}
  </a>;
}
