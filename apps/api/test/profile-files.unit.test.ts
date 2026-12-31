import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { PROFILE_IMAGE_MAX_BYTES } from '@devlab/contracts';
import { inspectAndReencodeProfileImage } from '../src/profile/profile-image';
import { inspectResumePdf } from '../src/profile/profile-pdf';

async function jpegBytes(width = 32, height = 32) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 20, g: 40, b: 60 } },
  })
    .jpeg()
    .toBuffer();
}

function minimalPdf(extra = ''): Buffer {
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>\nendobj\n',
  ];
  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) {
    offsets.push(body.length);
    body += object;
  }
  const xrefStart = body.length;
  body += `xref\n0 4\n0000000000 65535 f \n`;
  for (let i = 1; i <= 3; i += 1) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size 4 /Root 1 0 R ${extra} >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

describe('profile image inspection', () => {
  it('accepts a real JPEG and re-encodes it', async () => {
    const input = await jpegBytes();
    const inspected = await inspectAndReencodeProfileImage(input, 'image/jpeg', 'photo.jpg');
    expect(inspected.mimeType).toBe('image/jpeg');
    expect(inspected.width).toBe(32);
    expect(inspected.bytes.length).toBeGreaterThan(0);
  });

  it('rejects MIME spoofing, empty files, and oversized dimensions', async () => {
    const jpeg = await jpegBytes();
    await expect(
      inspectAndReencodeProfileImage(jpeg, 'image/png', 'photo.jpg'),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      inspectAndReencodeProfileImage(Buffer.alloc(0), 'image/jpeg', 'photo.jpg'),
    ).rejects.toMatchObject({ status: 400 });
    const huge = await jpegBytes(4097, 10);
    await expect(
      inspectAndReencodeProfileImage(huge, 'image/jpeg', 'photo.jpg'),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      inspectAndReencodeProfileImage(
        Buffer.alloc(PROFILE_IMAGE_MAX_BYTES + 1),
        'image/jpeg',
        'photo.jpg',
      ),
    ).rejects.toMatchObject({ status: 413 });
  });
});

describe('profile resume inspection', () => {
  it('accepts a parseable PDF', async () => {
    const inspected = await inspectResumePdf(minimalPdf(), 'application/pdf', 'resume.pdf');
    expect(inspected.mimeType).toBe('application/pdf');
  });

  it('rejects malformed PDFs and JavaScript name trees', async () => {
    await expect(
      inspectResumePdf(Buffer.from('not-a-pdf'), 'application/pdf', 'resume.pdf'),
    ).rejects.toMatchObject({ status: 400 });

    const withJs = Buffer.from(
      `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R /Names << /JavaScript << /Names [(evil) 4 0 R] >> >> >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>
endobj
4 0 obj
<< /S /JavaScript /JS (app.alert\\(1\\)) >>
endobj
xref
0 5
0000000000 65535 f 
trailer
<< /Size 5 /Root 1 0 R >>
startxref
0
%%EOF
`,
      'latin1',
    );
    await expect(inspectResumePdf(withJs, 'application/pdf', 'resume.pdf')).rejects.toMatchObject({
      status: 400,
    });
  });
});
