import type { PromptAttachment } from '@/types';

export const PROMPT_ATTACHMENT_ACCEPT =
  '.png,.jpg,.jpeg,.webp,.html,.htm,.tsx,.ts,.js,.jsx,.json,.txt,.md,image/png,image/jpeg,image/webp,text/html,text/plain,application/json';

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;
const TEXT_EXTENSIONS = /\.(html?|tsx?|jsx?|json|txt|md|css|svg)$/i;
const MAX_TEXT_CHARS = 80000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export async function readPromptFiles(
  fileList: FileList | File[]
): Promise<{ attachments: PromptAttachment[]; error?: string }> {
  const files = Array.from(fileList);
  const attachments: PromptAttachment[] = [];
  const rejected: string[] = [];

  for (const file of files) {
    const isImage = file.type.startsWith('image/') || IMAGE_EXTENSIONS.test(file.name);
    const isText =
      !isImage &&
      (file.type.startsWith('text/') ||
        file.type === 'application/json' ||
        TEXT_EXTENSIONS.test(file.name));

    if (!isImage && !isText) {
      rejected.push(file.name);
      continue;
    }

    if (isImage) {
      if (file.size > MAX_IMAGE_BYTES) {
        rejected.push(`${file.name} (>5MB)`);
        continue;
      }
      const dataUrl = await readFileAsDataUrl(file);
      if (dataUrl) {
        attachments.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name,
          kind: 'image',
          mimeType: file.type || 'image/png',
          dataUrl,
        });
      }
    } else {
      const rawText = await file.text();
      const textContent =
        rawText.length > MAX_TEXT_CHARS
          ? `${rawText.slice(0, MAX_TEXT_CHARS)}\n...[truncated]`
          : rawText;
      attachments.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        kind: 'text',
        mimeType: file.type || 'text/plain',
        textContent,
      });
    }
  }

  return {
    attachments,
    error:
      rejected.length > 0
        ? `Skipped unsupported or oversized file(s): ${rejected.join(', ')}`
        : undefined,
  };
}
