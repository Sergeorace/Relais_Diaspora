import type { LedgerEntryItem, PaymentItem, ReceiptBranding } from '../types/domain';

const DEFAULT_BRANDING: ReceiptBranding = {
  receipt_signer_name: 'Amélé Rolande GOLI',
  receipt_signer_title: 'Direction · Relais Diaspora',
  receipt_signature_data_url: null,
};

// Relais Diaspora site palette in PDF RGB [0..1]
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

  // Brand monogram & title in dark wave
  pdfCircle(ops, 74, 788, 22, COLOR_ORANGE, COLOR_MINT_LIGHT);
  pdfText(ops, 66.5, 780.5, 22, 'R', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 108, 794, 18, 'RELAIS DIASPORA', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 108, 777, 8.5, subtitle.toUpperCase(), { rgb: COLOR_MINT_LIGHT });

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
  signatureRaster: PdfRasterImage | null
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
  const xObjectRes = signatureRaster ? ' /XObject << /Im1 7 0 R >>' : '';
  writeObj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >>${xObjectRes} >> /Contents 6 0 R >>`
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

  if (signatureRaster) {
    const obj7: number[] = [];
    pushAscii(
      obj7,
      `<< /Type /XObject /Subtype /Image /Width ${signatureRaster.width} /Height ${signatureRaster.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${signatureRaster.rgbBytes.length} >>\nstream\n`
    );
    for (let i = 0; i < signatureRaster.rgbBytes.length; i += 1) {
      obj7.push(signatureRaster.rgbBytes[i]);
    }
    pushAscii(obj7, '\nendstream');
    writeObj(7, obj7);
  }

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

export interface PdfRasterImage {
  width: number;
  height: number;
  rgbBytes: Uint8Array;
}

async function rasterizeSignatureForPdf(
  dataUrl: string | null | undefined
): Promise<PdfRasterImage | null> {
  if (!dataUrl || typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = Math.max(1, img.width);
        const srcH = Math.max(1, img.height);
        const scale = Math.min(240 / srcW, 110 / srcH);
        const targetW = Math.max(24, Math.round(srcW * scale));
        const targetH = Math.max(24, Math.round(srcH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#f4fbf5';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const rgba = ctx.getImageData(0, 0, targetW, targetH).data;
        const rgb = new Uint8Array(targetW * targetH * 3);
        for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
          rgb[j] = rgba[i];
          rgb[j + 1] = rgba[i + 1];
          rgb[j + 2] = rgba[i + 2];
        }
        resolve({ width: targetW, height: targetH, rgbBytes: rgb });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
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

export function buildReceiptPdfBytes(
  payment: PaymentItem,
  branding: ReceiptBranding = DEFAULT_BRANDING,
  exportedAtIso: string = new Date().toISOString(),
  signatureRaster: PdfRasterImage | null = null
): Uint8Array {
  const operationDateTime = formatReceiptDateTime(payment.created_at);
  const emissionDateTime = formatReceiptDateTime(exportedAtIso);
  const receiptNum = `RD-${payment.mission_reference.replace('#', '')}-${payment.id}`;
  const stateLabel = receiptStateLabel(payment.state);
  const methodLabel = payment.method === 'card' ? 'Carte bancaire (PSP)' : 'Mobile Money';

  const ops: number[] = [];
  pdfWaveChrome(ops, 'Missions & Séquestre Sécurisé');

  // Top-right RECU heading + receipt metadata (matches INVOICE / NO / DATE block)
  pdfText(ops, 470, 676, 22, 'REÇU', { bold: true });
  pdfText(ops, 360, 646, 8.5, 'N° REÇU', { bold: true, rgb: COLOR_ORANGE });
  pdfText(ops, 444, 646, 8.5, `:  ${receiptNum}`, { bold: true });
  pdfText(ops, 360, 630, 8.5, 'OPÉRATION', { bold: true, rgb: COLOR_ORANGE });
  pdfText(ops, 444, 630, 8.5, `:  ${operationDateTime}`);
  pdfText(ops, 360, 614, 8.5, 'ÉMISSION', { bold: true, rgb: COLOR_ORANGE });
  pdfText(ops, 444, 614, 8.5, `:  ${emissionDateTime}`, { bold: true });

  // Top-left MISSION / BILL TO block
  pdfText(ops, 46, 628, 9, 'CONCERNE :', { bold: true, rgb: COLOR_ORANGE });
  pdfText(
    ops,
    46,
    612,
    10.5,
    `${payment.mission_reference} · ${truncateText(payment.mission_title, 30)}`,
    { bold: true }
  );
  pdfText(ops, 46, 596, 8.5, `Statut : ${stateLabel}`, { bold: true, rgb: COLOR_GREEN_TEXT });
  pdfText(ops, 46, 581, 8.5, `Méthode : ${methodLabel}`, { rgb: COLOR_TEXT_MUTED });
  pdfText(ops, 46, 566, 8.5, 'Profil sécurisé sans fuite PII (Loi n° 2019-014)', {
    rgb: COLOR_TEXT_MUTED,
  });

  // Central bordered table matching template layout
  const tableX = 44;
  const tableW = 507;
  pdfRect(ops, tableX, 514, tableW, 28, { fill: COLOR_BLACK });
  pdfText(ops, 56, 524, 8.5, 'N°', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 96, 524, 8.5, 'DÉSIGNATION', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 326, 524, 8.5, 'QTÉ', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 376, 524, 8.5, 'UNITAIRE', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 468, 524, 8.5, 'MONTANT', { bold: true, rgb: '1 1 1' });

  const tableRows = [
    {
      no: '01',
      desc: `Prestation mission (${payment.mission_reference})`,
      qty: '1',
      unit: `${payment.amount_xof.toLocaleString('fr-FR')} FCFA`,
      amount: `${payment.amount_xof.toLocaleString('fr-FR')} FCFA`,
    },
    {
      no: '02',
      desc: 'Frais de service & protection séquestre',
      qty: '1',
      unit: `${payment.fee_xof.toLocaleString('fr-FR')} FCFA`,
      amount: `${payment.fee_xof.toLocaleString('fr-FR')} FCFA`,
    },
    {
      no: '03',
      desc: truncateText(payment.exchange_rate_note, 40),
      qty: '-',
      unit: 'Taux fixe',
      amount: 'Inclus',
    },
  ];

  let rowY = 478;
  tableRows.forEach((row, idx) => {
    const fill = idx % 2 === 0 ? '1 1 1' : COLOR_MINT_BG;
    pdfRect(ops, tableX, rowY, tableW, 36, {
      fill,
      stroke: COLOR_MINT_BORDER,
      lineWidth: 0.5,
    });
    pdfText(ops, 56, rowY + 14, 9, row.no, { bold: true });
    pdfText(ops, 96, rowY + 14, 8.5, row.desc);
    pdfText(ops, 331, rowY + 14, 9, row.qty);
    pdfText(ops, 376, rowY + 14, 9, row.unit);
    pdfText(ops, 468, rowY + 14, 9, row.amount, { bold: idx < 2 });
    rowY -= 36;
  });

  // Outer crisp border around table + vertical column dividers
  const tableBottom = rowY + 36;
  const tableTop = 542;
  pdfRect(ops, tableX, tableBottom, tableW, tableTop - tableBottom, {
    stroke: COLOR_BLACK,
    lineWidth: 0.8,
  });
  [84, 314, 364, 456].forEach((colX) => {
    pdfLine(ops, colX, tableBottom, colX, 514, COLOR_MINT_BORDER, 0.5);
  });

  // Payment Information (left) & Totals Card (right)
  pdfText(ops, 46, 356, 9, 'INFORMATIONS SÉQUESTRE', { bold: true, rgb: COLOR_ORANGE });
  const infoRows: Array<[string, string]> = [
    ['Plateforme', 'Relais Diaspora'],
    ['Réf. Mission', payment.mission_reference],
    ['Réf. Versement', truncateText(payment.payout_reference ?? 'En attente de libération', 26)],
    ['Méthode', methodLabel],
    ['Horodatage', operationDateTime],
    ['Conformité', 'Loi n° 2019-014 (Sans PII)'],
  ];
  let infoY = 338;
  for (const [k, v] of infoRows) {
    pdfText(ops, 46, infoY, 8.5, k, { rgb: COLOR_TEXT_MUTED });
    pdfText(ops, 134, infoY, 8.5, `:  ${v}`);
    infoY -= 16;
  }

  // Right Subtotal + Dark Total Box (matches invoice summary card)
  pdfRect(ops, 318, 290, 233, 80, {
    fill: COLOR_MINT_CARD,
    stroke: COLOR_MINT_BORDER,
    lineWidth: 0.7,
  });
  pdfText(ops, 334, 348, 8.5, 'SOUS-TOTAL', { bold: true });
  pdfText(ops, 456, 348, 8.5, `${payment.amount_xof.toLocaleString('fr-FR')} FCFA`, { bold: true });
  pdfText(ops, 334, 328, 8.5, 'FRAIS SÉQUESTRE');
  pdfText(ops, 456, 328, 8.5, `${payment.fee_xof.toLocaleString('fr-FR')} FCFA`);
  pdfText(ops, 334, 308, 8.5, 'PROTECTION');
  pdfText(ops, 456, 308, 8.5, 'Incluse');

  pdfRect(ops, 318, 254, 233, 36, { fill: COLOR_BLACK });
  pdfRect(ops, 318, 254, 5, 36, { fill: COLOR_ORANGE });
  pdfText(ops, 334, 267, 10.5, 'TOTAL', { bold: true, rgb: COLOR_ORANGE });
  pdfText(ops, 444, 267, 11.5, `${payment.total_xof.toLocaleString('fr-FR')} FCFA`, {
    bold: true,
    rgb: '1 1 1',
  });

  // Notes (bottom left) & Proportional Signature + Signer (bottom right)
  pdfText(ops, 46, 206, 8.5, 'NOTES', { bold: true, rgb: COLOR_ORANGE });
  pdfText(ops, 46, 190, 8.5, 'Les fonds restent sécurisés jusqu’à la validation de la', {
    rgb: COLOR_TEXT_MUTED,
  });
  pdfText(ops, 46, 177, 8.5, 'mission ou saisie du code client à usage unique.', {
    rgb: COLOR_TEXT_MUTED,
  });
  pdfText(ops, 46, 162, 8.5, 'Merci pour votre confiance sur Relais Diaspora.', {
    bold: true,
  });

  if (signatureRaster) {
    const maxDrawW = 190;
    const maxDrawH = 74;
    const drawScale = Math.min(maxDrawW / signatureRaster.width, maxDrawH / signatureRaster.height);
    const drawW = signatureRaster.width * drawScale;
    const drawH = signatureRaster.height * drawScale;
    const drawX = 334 + (200 - drawW) / 2;
    const drawY = 166 + (74 - drawH) / 2;
    pushAscii(
      ops,
      `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im1 Do\nQ\n`
    );
  } else {
    pushAscii(
      ops,
      `${COLOR_ORANGE} RG\n1.9 w\n368 188 m 394 214 420 178 450 202 c 476 218 498 184 522 198 c S\n`
    );
  }

  pdfLine(ops, 344, 158, 544, 158, COLOR_MINT_BORDER, 0.7);
  pdfText(ops, 344, 142, 10, branding.receipt_signer_name || DEFAULT_BRANDING.receipt_signer_name, {
    bold: true,
  });
  pdfText(
    ops,
    344,
    128,
    8,
    branding.receipt_signer_title || DEFAULT_BRANDING.receipt_signer_title,
    { rgb: COLOR_TEXT_MUTED }
  );

  // Bottom dark wave contact/audit details
  pdfText(ops, 46, 28, 7.5, `Reçu N° ${receiptNum}  ·  Émis le ${emissionDateTime}`, {
    rgb: COLOR_MINT_LIGHT,
  });
  pdfText(ops, 46, 14, 7.5, 'Justificatif officiel généré sans exposition de coordonnées', {
    rgb: '0.78 0.80 0.79',
  });
  pdfText(ops, 424, 34, 8, 'Relais Diaspora · Togo / Diaspora', {
    bold: true,
    rgb: '1 1 1',
  });
  pdfText(ops, 424, 20, 7.5, 'Séquestre FCFA certifié · Page 1/1', {
    rgb: COLOR_MINT_LIGHT,
  });

  return assemblePdfDocument(ops, signatureRaster);
}

export async function downloadReceiptPdf(
  payment: PaymentItem,
  branding: ReceiptBranding = DEFAULT_BRANDING,
  exportedAtIso: string = new Date().toISOString()
): Promise<void> {
  const raster = await rasterizeSignatureForPdf(branding.receipt_signature_data_url);
  const bytes = buildReceiptPdfBytes(payment, branding, exportedAtIso, raster);
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
  triggerBlobDownload(blob, `${receiptSlug(payment)}.pdf`);
}

export function buildPersonalDataPdfBytes(data: Record<string, unknown>): Uint8Array {
  const profile = (data.profile ?? {}) as Record<string, unknown>;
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
  rows.forEach((row, idx) => {
    const fill = idx % 2 === 0 ? '1 1 1' : COLOR_MINT_BG;
    pdfRect(ops, tableX, y, tableW, 32, { fill, stroke: COLOR_MINT_BORDER, lineWidth: 0.5 });
    pdfText(ops, 58, y + 12, 9, row.label, { rgb: COLOR_TEXT_MUTED });
    pdfText(ops, 234, y + 12, 9, truncateText(row.value, 54), { bold: row.bold });
    y -= 32;
  });

  pdfRect(ops, tableX, y + 32, tableW, 562 - (y + 32), {
    stroke: COLOR_BLACK,
    lineWidth: 0.8,
  });

  pdfText(ops, 46, 26, 7.5, `Export généré le ${exportedAt} — Relais Diaspora`, {
    rgb: COLOR_MINT_LIGHT,
  });
  pdfText(ops, 446, 26, 7.5, 'Loi n° 2019-014 · Page 1/1', {
    rgb: COLOR_MINT_LIGHT,
  });

  return assemblePdfDocument(ops, null);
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
  branding: ReceiptBranding = DEFAULT_BRANDING,
  exportedAtIso: string = new Date().toISOString()
): Uint8Array {
  return buildTabularXlsxBytes('Recu', [
    ['Plateforme', 'Relais Diaspora'],
    ['Référence reçu', `RD-${payment.mission_reference.replace('#', '')}-${payment.id}`],
    ['Référence mission', payment.mission_reference],
    ['Mission', payment.mission_title],
    ['État du séquestre', receiptStateLabel(payment.state)],
    ['Méthode', payment.method],
    ['Montant mission (FCFA)', payment.amount_xof],
    ['Frais plateforme (FCFA)', payment.fee_xof],
    ['Total payé (FCFA)', payment.total_xof],
    ['Taux appliqué', payment.exchange_rate_note],
    ['Référence versement', payment.payout_reference ?? '-'],
    ['Date et heure opération', formatReceiptDateTime(payment.created_at)],
    ['Date et heure émission', formatReceiptDateTime(exportedAtIso)],
    ['Signataire', branding.receipt_signer_name || DEFAULT_BRANDING.receipt_signer_name],
    ['Fonction', branding.receipt_signer_title || DEFAULT_BRANDING.receipt_signer_title],
    [
      'Signature importée',
      branding.receipt_signature_data_url ? 'Oui' : 'Signature électronique par défaut',
    ],
  ]);
}

export function downloadReceiptExcel(
  payment: PaymentItem,
  branding: ReceiptBranding = DEFAULT_BRANDING,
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
