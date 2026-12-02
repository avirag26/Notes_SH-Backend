/**
 * Tiny dependency-free PDF writer used by the seed script to create real, viewable sample notes.
 * Supports a title, headings, and wrapped paragraphs across multiple A4 pages (Helvetica).
 */

export interface PdfBlock {
  kind: 'title' | 'heading' | 'text' | 'bullet';
  text: string;
}

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 56;

function esc(s: string) {
  // Restrict to WinAnsi-safe ASCII for the standard Helvetica font.
  return s
    .replace(/[^\x20-\x7E]/g, (c) => ({ '–': '-', '—': '-', '’': "'", '“': '"', '”': '"', '•': '-', '₹': 'Rs.' })[c] ?? '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrap(text: string, size: number, width: number): string[] {
  const maxChars = Math.floor(width / (size * 0.5));
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > maxChars) {
      if (line) lines.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  return lines;
}

export function buildPdf(blocks: PdfBlock[], footer: string): Buffer {
  const pages: string[] = [];
  let ops: string[] = [];
  let y = PAGE_H - MARGIN;

  const newPage = () => {
    ops.push(`BT /F1 8 Tf 0.45 0.45 0.55 rg ${MARGIN} 32 Td (${esc(footer)} - page ${pages.length + 1}) Tj ET`);
    pages.push(ops.join('\n'));
    ops = [];
    y = PAGE_H - MARGIN;
  };

  const style = {
    title: { font: 'F2', size: 22, gap: 14, color: '0.26 0.22 0.79' },
    heading: { font: 'F2', size: 14, gap: 10, color: '0.06 0.09 0.16' },
    text: { font: 'F1', size: 11, gap: 6, color: '0.2 0.25 0.33' },
    bullet: { font: 'F1', size: 11, gap: 4, color: '0.2 0.25 0.33' },
  } as const;

  for (const block of blocks) {
    const s = style[block.kind];
    const indent = block.kind === 'bullet' ? 14 : 0;
    const lines = wrap(block.kind === 'bullet' ? `- ${block.text}` : block.text, s.size, PAGE_W - MARGIN * 2 - indent);
    if (block.kind === 'heading') y -= 8;
    for (const line of lines) {
      if (y < MARGIN + 30) newPage();
      ops.push(`BT /${s.font} ${s.size} Tf ${s.color} rg ${MARGIN + indent} ${y} Td (${esc(line)}) Tj ET`);
      y -= s.size * 1.45;
    }
    y -= s.gap;
    if (block.kind === 'title') {
      ops.push(`0.88 0.9 0.96 RG 1 w ${MARGIN} ${y + 6} m ${PAGE_W - MARGIN} ${y + 6} l S`);
      y -= 10;
    }
  }
  newPage();

  // Assemble objects: 1 catalog, 2 pages, 3-4 fonts, then (page, content) pairs.
  const objects: string[] = [];
  const kids: number[] = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  let n = 5;
  for (const content of pages) {
    const pageId = n++;
    const contentId = n++;
    kids.push(pageId);
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`;
  }
  objects[2] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 1; i < objects.length; i++) {
    offsets[i] = Buffer.byteLength(out, 'latin1');
    out += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
