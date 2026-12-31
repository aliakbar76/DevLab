import {
  PROFILE_MESSAGES,
  PROFILE_RESUME_MAX_BYTES,
} from '@devlab/contracts';
import { uploadRejectedException, uploadTooLargeException } from './profile-errors';

const BLOCKED_ANNOTATION_SUBTYPES = new Set([
  'FileAttachment',
  'RichMedia',
  'Movie',
  'Sound',
  'Screen',
]);

type PdfJsModule = {
  getDocument: (src: Record<string, unknown>) => {
    promise: Promise<PdfDocument>;
    destroy: () => Promise<void>;
  };
  AnnotationType: { FILEATTACHMENT: number; RICHMEDIA: number };
};

type PdfDocument = {
  numPages: number;
  getJSActions: () => Promise<Map<unknown, unknown> | null>;
  getAttachments: () => Promise<Map<string, unknown> | null>;
  getOpenAction: () => Promise<unknown>;
  getPage: (pageNumber: number) => Promise<PdfPage>;
};

type PdfPage = {
  getJSActions: () => Promise<Map<unknown, unknown> | null>;
  getAnnotations: () => Promise<Array<Record<string, unknown>>>;
};

function looksLikePdf(bytes: Buffer): boolean {
  return bytes.subarray(0, 5).toString('latin1') === '%PDF-';
}

function actionLooksDangerous(value: unknown): boolean {
  if (value == null) {
    return false;
  }
  const text = JSON.stringify(value).toLowerCase();
  return (
    text.includes('javascript') ||
    text.includes('"launch"') ||
    text.includes('fileattachment') ||
    text.includes('richmedia')
  );
}

export async function inspectResumePdf(
  bytes: Buffer,
  declaredMime: string,
  filename: string,
): Promise<{ bytes: Buffer; mimeType: 'application/pdf' }> {
  if (bytes.length === 0) {
    throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
  }
  if (bytes.length > PROFILE_RESUME_MAX_BYTES) {
    throw uploadTooLargeException('resume', PROFILE_MESSAGES.resumeInvalid);
  }
  if (!filename.toLowerCase().endsWith('.pdf') || declaredMime !== 'application/pdf') {
    throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
  }
  if (!looksLikePdf(bytes)) {
    throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
  }

  let pdfjs: PdfJsModule;
  try {
    pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as PdfJsModule;
  } catch {
    throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
  }

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: true,
    stopAtErrors: true,
    verbosity: 0,
  });

  try {
    const document = await loadingTask.promise;
    const [jsActions, attachments, openAction] = await Promise.all([
      document.getJSActions(),
      document.getAttachments(),
      document.getOpenAction(),
    ]);
    if (jsActions && jsActions.size > 0) {
      throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
    }
    if (attachments && attachments.size > 0) {
      throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
    }
    if (actionLooksDangerous(openAction)) {
      throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
    }

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const pageJs = await page.getJSActions();
      if (pageJs && pageJs.size > 0) {
        throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
      }
      const annotations = await page.getAnnotations();
      for (const annotation of annotations) {
        const subtype = String(annotation.subtype ?? '');
        if (BLOCKED_ANNOTATION_SUBTYPES.has(subtype)) {
          throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
        }
        if (actionLooksDangerous(annotation.action) || actionLooksDangerous(annotation.actions)) {
          throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
        }
      }
    }

    return { bytes, mimeType: 'application/pdf' };
  } catch (error) {
    if (error instanceof Error && 'getStatus' in error) {
      throw error;
    }
    throw uploadRejectedException('resume', PROFILE_MESSAGES.resumeInvalid);
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}
