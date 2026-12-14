import type { LedgerEntryItem, PaymentItem, ReceiptBranding } from '../types/domain';

// diaspo site palette in PDF RGB [0..1]
const COLOR_BLACK = '0.043 0.043 0.043'; // #0B0B0B
const COLOR_ORANGE = '0.976 0.306 0.024'; // #F94E06
const COLOR_MINT_BG = '0.957 0.984 0.961'; // #F4FBF5 soft mint-ivory page canvas
const COLOR_MINT_CARD = '0.902 0.957 0.910'; // #E6F4E8 card fill
const COLOR_MINT_LIGHT = '0.800 0.898 0.812'; // #CCE5CF site mint
const COLOR_MINT_BORDER = '0.733 0.847 0.753'; // #BBD8C0
const COLOR_TEXT_MUTED = '0.32 0.37 0.34';
const COLOR_GREEN_TEXT = '0.06 0.36 0.14';

export function formatReceiptDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const d = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
  const t = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
  return `${d} ${t}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function receiptSlug(payment: PaymentItem): string {
  return `recu-${payment.mission_reference.replace('#', '')}`;
}

function normalizeForWinAnsi(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/\u2026/g, '...')
    .replace(/\u20AC/g, 'EUR');
}

function toWinAnsiBytes(str: string): number[] {
  const clean = normalizeForWinAnsi(str);
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    const ch = clean[i];
    if (ch === '(' || ch === ')' || ch === '\\') {
      out.push(92, code);
    } else if (code >= 32 && code <= 255) {
      out.push(code);
    } else {
      out.push(32);
    }
  }
  return out;
}

function pushAscii(buf: number[], text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    buf.push(text.charCodeAt(i) & 0xff);
  }
}

function pdfText(
  ops: number[],
  x: number,
  y: number,
  size: number,
  text: string,
  opts?: { bold?: boolean; rgb?: string }
): void {
  const font = opts?.bold ? '/F2' : '/F1';
  const rgb = opts?.rgb ?? COLOR_BLACK;
  pushAscii(ops, `${rgb} rg\nBT\n${font} ${size} Tf\n${x.toFixed(1)} ${y.toFixed(1)} Td\n(`);
  ops.push(...toWinAnsiBytes(text));
  pushAscii(ops, ') Tj\nET\n');
}

function pdfRect(
  ops: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { fill?: string; stroke?: string; lineWidth?: number }
): void {
  if (opts.fill) {
    pushAscii(
      ops,
      `${opts.fill} rg\n${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f\n`
    );
  }
  if (opts.stroke) {
    pushAscii(
      ops,
      `${opts.stroke} RG\n${opts.lineWidth ?? 0.7} w\n${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re S\n`
    );
  }
}

function pdfCircle(
  ops: number[],
  cx: number,
  cy: number,
  r: number,
  fillRgb: string,
  strokeRgb?: string
): void {
  const k = 0.55228475 * r;
  pushAscii(ops, `${fillRgb} rg\n`);
  if (strokeRgb) pushAscii(ops, `${strokeRgb} RG\n1.2 w\n`);
  pushAscii(ops, `${(cx + r).toFixed(2)} ${cy.toFixed(2)} m\n`);
  pushAscii(
    ops,
    `${(cx + r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c\n`
  );
  pushAscii(
    ops,
    `${(cx - k).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c\n`
  );
  pushAscii(
    ops,
    `${(cx - r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c\n`
  );
  pushAscii(
    ops,
    `${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c\n${strokeRgb ? 'B' : 'f'}\n`
  );
}

function pdfLine(
  ops: number[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  strokeRgb = COLOR_MINT_BORDER,
  width = 0.6
): void {
  pushAscii(
    ops,
    `${strokeRgb} RG\n${width} w\n${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S\n`
  );
}

function pdfRoundedRect(
  ops: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  opts: { fill?: string; stroke?: string; lineWidth?: number }
): void {
  const k = 0.55228475 * r;
  const path =
    `${(x + r).toFixed(2)} ${y.toFixed(2)} m\n` +
    `${(x + w - r).toFixed(2)} ${y.toFixed(2)} l\n` +
    `${(x + w - r + k).toFixed(2)} ${y.toFixed(2)} ${(x + w).toFixed(2)} ${(y + r - k).toFixed(2)} ${(x + w).toFixed(2)} ${(y + r).toFixed(2)} c\n` +
    `${(x + w).toFixed(2)} ${(y + h - r).toFixed(2)} l\n` +
    `${(x + w).toFixed(2)} ${(y + h - r + k).toFixed(2)} ${(x + w - r + k).toFixed(2)} ${(y + h).toFixed(2)} ${(x + w - r).toFixed(2)} ${(y + h).toFixed(2)} c\n` +
    `${(x + r).toFixed(2)} ${(y + h).toFixed(2)} l\n` +
    `${(x + r - k).toFixed(2)} ${(y + h).toFixed(2)} ${x.toFixed(2)} ${(y + h - r + k).toFixed(2)} ${x.toFixed(2)} ${(y + h - r).toFixed(2)} c\n` +
    `${x.toFixed(2)} ${(y + r).toFixed(2)} l\n` +
    `${x.toFixed(2)} ${(y + r - k).toFixed(2)} ${(x + r - k).toFixed(2)} ${y.toFixed(2)} ${(x + r).toFixed(2)} ${y.toFixed(2)} c\n`;

  if (opts.fill && opts.stroke) {
    pushAscii(ops, `${opts.fill} rg\n${opts.stroke} RG\n${opts.lineWidth ?? 0.8} w\n${path}B\n`);
  } else if (opts.fill) {
    pushAscii(ops, `${opts.fill} rg\n${path}f\n`);
  } else if (opts.stroke) {
    pushAscii(ops, `${opts.stroke} RG\n${opts.lineWidth ?? 0.8} w\n${path}S\n`);
  }
}

function pdfDiaspoLogo(
  ops: number[],
  x: number,
  y: number,
  size: number,
  opts?: {
    showSquircle?: boolean;
    borderRgb?: string;
    mintRgb?: string;
    wordRgb?: string;
    dotRgb?: string;
    dotCoverRgb?: string;
    showWordmark?: boolean;
  }
): void {
  const showSquircle = opts?.showSquircle ?? false;
  const mintRgb = opts?.mintRgb ?? COLOR_MINT_BG;
  const wordRgb = opts?.wordRgb ?? '1 1 1';
  const dotRgb = opts?.dotRgb ?? COLOR_ORANGE;
  const dotCoverRgb = opts?.dotCoverRgb ?? COLOR_BLACK;
  const showWordmark = opts?.showWordmark ?? true;

  if (showSquircle) {
    pdfRoundedRect(ops, x, y, size, size, size * 0.24, {
      fill: COLOR_BLACK,
      stroke: opts?.borderRgb,
      lineWidth: 0.75,
    });
  }

  const px = (nx: number) => (x + nx * size).toFixed(2);
  const py = (ny: number) => (y + ny * size).toFixed(2);
  const strokeW = (size * 0.115).toFixed(2);

  pushAscii(
    ops,
    `q\n1 J\n1 j\n${strokeW} w\n${mintRgb} RG\n` +
      `${px(0.24)} ${py(0.79)} m\n${px(0.51)} ${py(0.79)} l\n` +
      `${px(0.67)} ${py(0.79)} ${px(0.77)} ${py(0.7)} ${px(0.77)} ${py(0.58)} c\n` +
      `${px(0.77)} ${py(0.46)} ${px(0.67)} ${py(0.37)} ${px(0.51)} ${py(0.37)} c\n` +
      `${px(0.45)} ${py(0.37)} l\nS\n` +
      `${px(0.24)} ${py(0.37)} m\n` +
      `${px(0.24)} ${py(0.5)} ${px(0.34)} ${py(0.58)} ${px(0.48)} ${py(0.58)} c\n` +
      `${px(0.53)} ${py(0.58)} l\nS\nQ\n`
  );

  if (showWordmark) {
    const fontSize = size * 0.21;
    const textW = 3.223 * fontSize;
    const textX = x + (size - textW) / 2;
    const textY = y + size * 0.125;
    pdfText(ops, textX, textY, fontSize, 'diaspo', { bold: true, rgb: wordRgb });
    const dotX = textX + 0.75 * fontSize;
    const dotY = textY + 0.665 * fontSize;
    pdfCircle(ops, dotX, dotY, 0.155 * fontSize, dotCoverRgb);
    pdfCircle(ops, dotX, dotY, 0.12 * fontSize, dotRgb);
  }
}

function pdfWaveChrome(ops: number[], subtitle: string): void {
  // Full A4 page soft-mint canvas
  pdfRect(ops, 0, 0, 595, 842, { fill: COLOR_MINT_BG });

  // Top orange accent wave ribbon underneath the dark wave
  pushAscii(
    ops,
    `${COLOR_ORANGE} rg\n` +
      '0 676 m\n0 842 l\n595 842 l\n595 804 l\n' +
      '468 730 352 798 265 718 c\n' +
      '184 644 82 652 0 676 c\nf\n'
  );
  // Top black wave overlay
  pushAscii(
    ops,
    `${COLOR_BLACK} rg\n` +
      '0 687 m\n0 842 l\n595 842 l\n595 814 l\n' +
      '470 742 356 809 270 729 c\n' +
      '189 655 85 663 0 687 c\nf\n'
  );

  // Subtitle inside dark wave (watermark logo lives in background)
  pdfText(ops, 46, 784, 11, subtitle.toUpperCase(), { bold: true, rgb: COLOR_MINT_LIGHT });

  // Bottom orange accent wave ribbon above bottom dark wave
  pushAscii(
    ops,
    `${COLOR_ORANGE} rg\n` +
      '0 0 m\n595 0 l\n595 98 l\n' +
      '498 118 410 74 308 56 c\n' +
      '205 38 115 74 0 62 c\nf\n'
  );
  // Bottom black wave overlay
  pushAscii(
    ops,
    `${COLOR_BLACK} rg\n` +
      '0 0 m\n595 0 l\n595 87 l\n' +
      '500 107 412 64 310 46 c\n' +
      '205 28 115 64 0 52 c\nf\n'
  );
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 3))}...`;
}

function assemblePdfDocument(
  streamOps: number[],
  pageSize: { width: number; height: number } = { width: 595, height: 842 }
): Uint8Array {
  const pdf: number[] = [];
  pushAscii(pdf, '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const offsets: number[] = [0];
  const writeObj = (num: number, content: string | number[]) => {
    offsets[num] = pdf.length;
    pushAscii(pdf, `${num} 0 obj\n`);
    if (typeof content === 'string') {
      pushAscii(pdf, content);
    } else {
      for (const b of content) pdf.push(b);
    }
    pushAscii(pdf, '\nendobj\n');
  };

  writeObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  writeObj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  writeObj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageSize.width} ${pageSize.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`
  );
  writeObj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  writeObj(
    5,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  );

  const obj6: number[] = [];
  pushAscii(obj6, `<< /Length ${streamOps.length} >>\nstream\n`);
  for (const b of streamOps) obj6.push(b);
  pushAscii(obj6, '\nendstream');
  writeObj(6, obj6);

  const xrefStart = pdf.length;
  pushAscii(pdf, `xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i += 1) {
    pushAscii(pdf, `${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushAscii(
    pdf,
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );

  return new Uint8Array(pdf);
}

function receiptStateLabel(state: PaymentItem['state']): string {
  const map: Record<PaymentItem['state'], string> = {
    initiated: 'Initié',
    awaiting_funds: 'En attente de fonds',
    escrowed: 'Séquestré (protégé)',
    awaiting_confirmation: 'Attente validation',
    payout_sent: 'Versé à l’intervenant',
    closed: 'Clôturé',
    disputed: 'En litige',
    refunded: 'Remboursé au client',
  };
  return map[state] ?? state;
}

function pdfPill(
  ops: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { fill?: string; stroke?: string; lineWidth?: number }
): void {
  const r = h / 2;
  const k = 0.55228475 * r;
  const path =
    `${(x + r).toFixed(2)} ${y.toFixed(2)} m\n` +
    `${(x + w - r).toFixed(2)} ${y.toFixed(2)} l\n` +
    `${(x + w - r + k).toFixed(2)} ${y.toFixed(2)} ${(x + w).toFixed(2)} ${(y + r - k).toFixed(2)} ${(x + w).toFixed(2)} ${(y + r).toFixed(2)} c\n` +
    `${(x + w).toFixed(2)} ${(y + r + k).toFixed(2)} ${(x + w - r + k).toFixed(2)} ${(y + h).toFixed(2)} ${(x + w - r).toFixed(2)} ${(y + h).toFixed(2)} c\n` +
    `${(x + r).toFixed(2)} ${(y + h).toFixed(2)} l\n` +
    `${(x + r - k).toFixed(2)} ${(y + h).toFixed(2)} ${x.toFixed(2)} ${(y + r + k).toFixed(2)} ${x.toFixed(2)} ${(y + r).toFixed(2)} c\n` +
    `${x.toFixed(2)} ${(y + r - k).toFixed(2)} ${(x + r - k).toFixed(2)} ${y.toFixed(2)} ${(x + r).toFixed(2)} ${y.toFixed(2)} c\n`;

  if (opts.fill && opts.stroke) {
    pushAscii(ops, `${opts.fill} rg\n${opts.stroke} RG\n${opts.lineWidth ?? 0.8} w\n${path}B\n`);
  } else if (opts.fill) {
    pushAscii(ops, `${opts.fill} rg\n${path}f\n`);
  } else if (opts.stroke) {
    pushAscii(ops, `${opts.stroke} RG\n${opts.lineWidth ?? 0.8} w\n${path}S\n`);
  }
}

export function buildReceiptPdfBytes(
  payment: PaymentItem,
  _branding?: ReceiptBranding,
  exportedAtIso: string = new Date().toISOString()
): Uint8Array {
  const W = 842;
  const H = 430;
  const operationDateTime = formatReceiptDateTime(payment.created_at);
  const emissionDateTime = formatReceiptDateTime(exportedAtIso);
  const receiptNum = `RD-${payment.mission_reference.replace('#', '')}-${payment.id}`;
  const stateLabel = receiptStateLabel(payment.state);
  const methodLabel = payment.method === 'card' ? 'Carte bancaire (PSP)' : 'Mobile Money';

  const ops: number[] = [];

  // Crisp light mint-ivory voucher canvas with subtle border
  pdfRect(ops, 0, 0, W, H, { fill: '0.976 0.992 0.978' });
  pdfRect(ops, 10, 10, W - 20, H - 20, { stroke: COLOR_MINT_BORDER, lineWidth: 1.0 });

  // Top-left 3-layer sweeping corner waves (Mint -> Orange -> Black)
  pushAscii(
    ops,
    `${COLOR_MINT_LIGHT} rg\n0 296 m\n0 ${H} l\n305 ${H} l\n182 372 86 346 0 296 c\nf\n`
  );
  pushAscii(ops, `${COLOR_ORANGE} rg\n0 322 m\n0 ${H} l\n268 ${H} l\n160 382 76 358 0 322 c\nf\n`);
  pushAscii(ops, `${COLOR_BLACK} rg\n0 348 m\n0 ${H} l\n226 ${H} l\n136 392 64 374 0 348 c\nf\n`);

  // Full diaspo logo watermark centered in the background behind all receipt content
  pdfDiaspoLogo(ops, 291, 82, 260, {
    mintRgb: '0.905 0.952 0.912',
    wordRgb: '0.885 0.915 0.892',
    dotCoverRgb: '0.976 0.992 0.978',
    dotRgb: '0.975 0.835 0.768',
  });

  // Bottom-right 3-layer sweeping corner waves (Mint -> Orange -> Black)
  pushAscii(
    ops,
    `${COLOR_MINT_LIGHT} rg\n610 0 m\n${W} 0 l\n${W} 145 l\n760 80 700 45 610 0 c\nf\n`
  );
  pushAscii(ops, `${COLOR_ORANGE} rg\n654 0 m\n${W} 0 l\n${W} 115 l\n775 62 722 32 654 0 c\nf\n`);
  pushAscii(ops, `${COLOR_BLACK} rg\n700 0 m\n${W} 0 l\n${W} 86 l\n790 44 745 20 700 0 c\nf\n`);

  pdfText(ops, 470, 358, 25, 'REÇU DE PAIEMENT', { bold: true, rgb: COLOR_BLACK });
  pdfLine(ops, 470, 348, 786, 348, COLOR_BLACK, 1.4);
  pdfLine(ops, 470, 345, 786, 345, COLOR_ORANGE, 1.0);

  const clientName = payment.client_pseudonym || 'Client diaspora';
  const providerName = payment.intervenant_pseudonym || 'Intervenant vérifié';

  // Left No. & Date/Time rows
  pdfText(ops, 56, 308, 10, 'N°', { bold: true, rgb: COLOR_ORANGE });
  pdfText(ops, 108, 308, 10, receiptNum, { bold: true });
  pdfLine(ops, 102, 303, 286, 303, COLOR_TEXT_MUTED, 0.7);

  pdfText(ops, 56, 282, 10, 'Date', { bold: true, rgb: COLOR_ORANGE });
  pdfText(ops, 108, 282, 9.5, `${operationDateTime}  (Émis le ${emissionDateTime})`);
  pdfLine(ops, 102, 277, 412, 277, COLOR_TEXT_MUTED, 0.7);

  // Demandeur (client) & En charge du travail (intervenant)
  pdfText(ops, 56, 248, 10, 'Demandeur', { bold: true });
  pdfText(ops, 136, 248, 10, truncateText(clientName, 32), { bold: true });
  pdfLine(ops, 132, 243, 442, 243, COLOR_TEXT_MUTED, 0.75);

  pdfText(ops, 462, 248, 10, 'En charge', { bold: true });
  pdfText(ops, 532, 248, 10, truncateText(providerName, 28), { bold: true });
  pdfLine(ops, 528, 243, 786, 243, COLOR_TEXT_MUTED, 0.75);

  // Lined Cash-Receipt fields across full width
  pdfText(ops, 56, 216, 10, 'Reçu / Mission', { bold: true });
  pdfText(
    ops,
    144,
    216,
    10,
    `${payment.mission_reference} · ${truncateText(payment.mission_title, 48)}   (${stateLabel})`,
    { bold: true }
  );
  pdfLine(ops, 140, 211, 786, 211, COLOR_TEXT_MUTED, 0.75);

  pdfText(ops, 56, 184, 10, 'Montant réglé', { bold: true });
  pdfText(
    ops,
    144,
    184,
    10,
    `${payment.total_xof.toLocaleString('fr-FR')} FCFA  (${payment.amount_xof.toLocaleString('fr-FR')} + frais ${payment.fee_xof.toLocaleString('fr-FR')} FCFA)`
  );
  pdfLine(ops, 140, 179, 456, 179, COLOR_TEXT_MUTED, 0.75);

  pdfText(ops, 474, 184, 10, 'Méthode', { bold: true });
  pdfText(
    ops,
    532,
    184,
    9.5,
    `${methodLabel}  ·  ${truncateText(payment.payout_reference ?? 'Séquestre actif', 22)}`
  );
  pdfLine(ops, 528, 179, 786, 179, COLOR_TEXT_MUTED, 0.75);

  pdfText(ops, 56, 152, 10, 'Pour', { bold: true });
  pdfText(
    ops,
    94,
    152,
    9.5,
    `Paiement séquestre diaspo · ${truncateText(payment.exchange_rate_note, 40)} · Loi n° 2019-014 (Sans PII)`,
    { rgb: COLOR_TEXT_MUTED }
  );
  pdfLine(ops, 90, 147, 786, 147, COLOR_TEXT_MUTED, 0.75);

  // Bottom-left 3 Pill Boxes (matching Account Balance / Paid Payment / Balance Due)
  pdfText(ops, 56, 114, 9.5, 'Montant mission', { bold: true, rgb: COLOR_TEXT_MUTED });
  pdfPill(ops, 174, 105, 186, 24, { fill: '1 1 1', stroke: COLOR_TEXT_MUTED, lineWidth: 0.8 });
  pdfText(ops, 192, 113, 9.5, `${payment.amount_xof.toLocaleString('fr-FR')} FCFA`, { bold: true });

  pdfText(ops, 56, 82, 9.5, 'Frais séquestre', { bold: true, rgb: COLOR_TEXT_MUTED });
  pdfPill(ops, 174, 73, 186, 24, { fill: '1 1 1', stroke: COLOR_TEXT_MUTED, lineWidth: 0.8 });
  pdfText(ops, 192, 81, 9.5, `${payment.fee_xof.toLocaleString('fr-FR')} FCFA`);

  pdfText(ops, 56, 50, 10, 'Total réglé', { bold: true, rgb: COLOR_BLACK });
  pdfPill(ops, 174, 41, 186, 24, {
    fill: COLOR_MINT_CARD,
    stroke: COLOR_ORANGE,
    lineWidth: 1.1,
  });
  pdfText(ops, 192, 49, 10.5, `${payment.total_xof.toLocaleString('fr-FR')} FCFA`, {
    bold: true,
    rgb: COLOR_ORANGE,
  });

  return assemblePdfDocument(ops, { width: W, height: H });
}

export async function downloadReceiptPdf(
  payment: PaymentItem,
  branding?: ReceiptBranding,
  exportedAtIso: string = new Date().toISOString()
): Promise<void> {
  const bytes = buildReceiptPdfBytes(payment, branding, exportedAtIso);
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
  triggerBlobDownload(blob, `${receiptSlug(payment)}.pdf`);
}

export function buildPersonalDataPdfBytes(data: Record<string, unknown>): Uint8Array {
  const profile = (data.profile ?? data.user ?? {}) as Record<string, unknown>;
  const requests = Array.isArray(data.requests) ? data.requests : [];
  const missions = Array.isArray(data.missions) ? data.missions : [];
  const payments = Array.isArray(data.payments) ? data.payments : [];
  const notifications = Array.isArray(data.notifications) ? data.notifications : [];
  const exportedAt =
    typeof data.exported_at === 'string'
      ? formatReceiptDateTime(data.exported_at)
      : formatReceiptDateTime(new Date().toISOString());

  const reqRefs = requests
    .map((r) => String((r as { reference?: string }).reference ?? ''))
    .filter(Boolean)
    .slice(0, 6)
    .join(', ');
  const missionRefs = missions
    .map((m) => String((m as { reference?: string }).reference ?? ''))
    .filter(Boolean)
    .slice(0, 6)
    .join(', ');

  const rows: Array<{ label: string; value: string; bold?: boolean }> = [
    {
      label: 'Référence légale',
      value: String(data.law_reference ?? 'Loi n° 2019-014 (protection des données)'),
      bold: true,
    },
    { label: 'Date & heure export', value: exportedAt, bold: true },
    { label: 'Pseudonyme public', value: String(profile.pseudonym ?? '-') },
    { label: 'Rôle compte', value: String(profile.role ?? '-') },
    { label: 'Vérification KYC', value: String(profile.verification_status ?? '-') },
    { label: 'Note moyenne', value: `${String(profile.rating_average ?? 5)} / 5` },
    {
      label: 'Demandes publiées',
      value: `${requests.length}${reqRefs ? ` (${reqRefs})` : ''}`,
    },
    {
      label: 'Missions liées',
      value: `${missions.length}${missionRefs ? ` (${missionRefs})` : ''}`,
    },
    { label: 'Paiements enregistrés', value: `${payments.length}` },
    { label: 'Notifications', value: `${notifications.length}` },
  ];

  const ops: number[] = [];
  pdfWaveChrome(ops, 'Export Données Personnelles · Loi n° 2019-014');

  // Centered diaspo background watermark behind the table
  pdfDiaspoLogo(ops, 167.5, 250, 260, {
    mintRgb: '0.885 0.938 0.894',
    wordRgb: '0.865 0.898 0.874',
    dotCoverRgb: COLOR_MINT_BG,
    dotRgb: '0.968 0.820 0.750',
  });

  pdfText(ops, 360, 676, 15, 'DONNÉES PERSONNELLES', { bold: true });
  pdfText(ops, 360, 650, 8.5, 'DATE EXPORT', { bold: true, rgb: COLOR_ORANGE });
  pdfText(ops, 434, 650, 8.5, `:  ${exportedAt}`, { bold: true });

  pdfRect(ops, 44, 588, 507, 42, { fill: COLOR_MINT_CARD, stroke: COLOR_MINT_BORDER });
  pdfText(ops, 58, 613, 9.5, 'Portabilité & Transparence (Loi n° 2019-014)', {
    bold: true,
    rgb: COLOR_GREEN_TEXT,
  });
  pdfText(
    ops,
    58,
    598,
    8.5,
    'Ce document récapitule vos données publiques et historiques sans exposition de coordonnées.',
    { rgb: COLOR_TEXT_MUTED }
  );

  const tableX = 44;
  const tableW = 507;
  pdfRect(ops, tableX, 536, tableW, 26, { fill: COLOR_BLACK });
  pdfText(ops, 58, 545, 8.5, 'RUBRIQUE', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 234, 545, 8.5, 'VALEUR ENREGISTRÉE', { bold: true, rgb: '1 1 1' });

  let y = 504;
  rows.forEach((row) => {
    pdfRect(ops, tableX, y, tableW, 32, { stroke: COLOR_MINT_BORDER, lineWidth: 0.5 });
    pdfText(ops, 58, y + 12, 9, row.label, { rgb: COLOR_TEXT_MUTED });
    pdfText(ops, 234, y + 12, 9, truncateText(row.value, 54), { bold: row.bold });
    y -= 32;
  });

  pdfRect(ops, tableX, y + 32, tableW, 562 - (y + 32), {
    stroke: COLOR_BLACK,
    lineWidth: 0.8,
  });

  pdfText(ops, 46, 26, 7.5, `Export généré le ${exportedAt} — diaspo`, {
    rgb: COLOR_MINT_LIGHT,
  });
  pdfText(ops, 446, 26, 7.5, 'Loi n° 2019-014 · Page 1/1', {
    rgb: COLOR_MINT_LIGHT,
  });

  return assemblePdfDocument(ops);
}

export function downloadPersonalDataPdf(
  data: Record<string, unknown>,
  userId: string | number = 'me'
): void {
  const bytes = buildPersonalDataPdfBytes(data);
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
  triggerBlobDownload(blob, `relais-diaspora-donnees-${userId}.pdf`);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16(arr: number[], v: number): void {
  arr.push(v & 0xff, (v >>> 8) & 0xff);
}

function writeU32(arr: number[], v: number): void {
  arr.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
}

function colLetters(index: number): string {
  let n = index;
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

function createStoredZip(entries: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const out: number[] = [];
  const centralDir: number[] = [];

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);
    const localOffset = out.length;

    writeU32(out, 0x04034b50);
    writeU16(out, 20);
    writeU16(out, 0);
    writeU16(out, 0);
    writeU16(out, 0);
    writeU16(out, 0x5421);
    writeU32(out, crc);
    writeU32(out, dataBytes.length);
    writeU32(out, dataBytes.length);
    writeU16(out, nameBytes.length);
    writeU16(out, 0);
    for (const b of nameBytes) out.push(b);
    for (const b of dataBytes) out.push(b);

    writeU32(centralDir, 0x02014b50);
    writeU16(centralDir, 20);
    writeU16(centralDir, 20);
    writeU16(centralDir, 0);
    writeU16(centralDir, 0);
    writeU16(centralDir, 0);
    writeU16(centralDir, 0x5421);
    writeU32(centralDir, crc);
    writeU32(centralDir, dataBytes.length);
    writeU32(centralDir, dataBytes.length);
    writeU16(centralDir, nameBytes.length);
    writeU16(centralDir, 0);
    writeU16(centralDir, 0);
    writeU16(centralDir, 0);
    writeU16(centralDir, 0);
    writeU32(centralDir, 0);
    writeU32(centralDir, localOffset);
    for (const b of nameBytes) centralDir.push(b);
  }

  const cdOffset = out.length;
  for (const b of centralDir) out.push(b);

  writeU32(out, 0x06054b50);
  writeU16(out, 0);
  writeU16(out, 0);
  writeU16(out, entries.length);
  writeU16(out, entries.length);
  writeU32(out, centralDir.length);
  writeU32(out, cdOffset);
  writeU16(out, 0);

  return new Uint8Array(out);
}

function buildTabularXlsxBytes(sheetName: string, rows: Array<Array<string | number>>): Uint8Array {
  const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const colsXml = Array.from({ length: maxCols }, (_, cIdx) => {
    const maxLen = rows.reduce(
      (len, row) => Math.max(len, String(row[cIdx] ?? '').length),
      8
    );
    const width = Math.min(60, maxLen + 4).toFixed(2);
    const colIndex = cIdx + 1;
    return `<col min="${colIndex}" max="${colIndex}" width="${width}" customWidth="1"/>`;
  }).join('');

  const rowsXml = rows
    .map((cells, rIdx) => {
      const r = rIdx + 1;
      const cellsXml = cells
        .map((val, cIdx) => {
          const ref = `${colLetters(cIdx)}${r}`;
          return typeof val === 'number'
            ? `<c r="${ref}" t="n"><v>${val}</v></c>`
            : `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(String(val))}</t></is></c>`;
        })
        .join('');
      return `<row r="${r}">${cellsXml}</row>`;
    })
    .join('');

  const sheetXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    (colsXml ? `<cols>${colsXml}</cols>` : '') +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>';

  const contentTypes =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '</Types>';

  const rootRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbook =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<sheets><sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
    '</workbook>';

  const wbRels =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '</Relationships>';

  return createStoredZip([
    { name: '[Content_Types].xml', content: contentTypes },
    { name: '_rels/.rels', content: rootRels },
    { name: 'xl/workbook.xml', content: workbook },
    { name: 'xl/_rels/workbook.xml.rels', content: wbRels },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);
}

export function buildReceiptXlsxBytes(
  payment: PaymentItem,
  _branding?: ReceiptBranding,
  exportedAtIso: string = new Date().toISOString()
): Uint8Array {
  return buildTabularXlsxBytes('Recu', [
    ['Plateforme', 'diaspo'],
    ['Référence reçu', `RD-${payment.mission_reference.replace('#', '')}-${payment.id}`],
    ['Référence mission', payment.mission_reference],
    ['Mission', payment.mission_title],
    ['Demandeur', payment.client_pseudonym || 'Client diaspora'],
    ['En charge du travail', payment.intervenant_pseudonym || 'Intervenant vérifié'],
    ['État du séquestre', receiptStateLabel(payment.state)],
    ['Méthode', payment.method],
    ['Montant mission (FCFA)', payment.amount_xof],
    ['Frais plateforme (FCFA)', payment.fee_xof],
    ['Total payé (FCFA)', payment.total_xof],
    ['Taux appliqué', payment.exchange_rate_note],
    ['Référence versement', payment.payout_reference ?? '-'],
    ['Date et heure opération', formatReceiptDateTime(payment.created_at)],
    ['Date et heure émission', formatReceiptDateTime(exportedAtIso)],
  ]);
}

export function downloadReceiptExcel(
  payment: PaymentItem,
  branding?: ReceiptBranding,
  exportedAtIso: string = new Date().toISOString()
): void {
  const bytes = buildReceiptXlsxBytes(payment, branding, exportedAtIso);
  const blob = new Blob([bytes as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `${receiptSlug(payment)}.xlsx`);
}

export function buildLedgerXlsxBytes(entries: LedgerEntryItem[]): Uint8Array {
  const rows: Array<Array<string | number>> = [
    ['ID', 'Mission', 'Transition', 'Evenement', 'Montant (FCFA)', 'Sens', 'Date & heure'],
    ...entries.map((e) => [
      e.id,
      e.mission_reference,
      `${e.from_state ?? '-'} -> ${e.to_state}`,
      e.event_type,
      e.amount_xof,
      e.direction,
      formatReceiptDateTime(e.created_at),
    ]),
  ];
  return buildTabularXlsxBytes('Journal', rows);
}

export function downloadLedgerExcel(entries: LedgerEntryItem[]): void {
  const bytes = buildLedgerXlsxBytes(entries);
  const blob = new Blob([bytes as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, 'relais-diaspora-journal.xlsx');
}
