import type { LedgerEntryItem, PaymentItem, ReceiptBranding } from '../types/domain';

const DEFAULT_BRANDING: ReceiptBranding = {
  receipt_signer_name: 'Amélé Rolande GOLI',
  receipt_signer_title: 'Direction · Relais Diaspora',
  receipt_signature_data_url: null,
};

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
  const rgb = opts?.rgb ?? '0.043 0.043 0.043';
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
      `${opts.stroke} RG\n${opts.lineWidth ?? 0.75} w\n${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re S\n`
    );
  }
}

function pdfCircle(ops: number[], cx: number, cy: number, r: number, fillRgb: string): void {
  const k = 0.55228475 * r;
  pushAscii(ops, `${fillRgb} rg\n`);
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
    `${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c\nf\n`
  );
}

function pdfLine(
  ops: number[],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  strokeRgb = '0.86 0.89 0.87',
  width = 0.6
): void {
  pushAscii(
    ops,
    `${strokeRgb} RG\n${width} w\n${x1.toFixed(1)} ${y1.toFixed(1)} m ${x2.toFixed(1)} ${y2.toFixed(1)} l S\n`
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
        ctx.fillStyle = '#fafcfa';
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

  // 1. Header Banner (Dark brand header + orange circle R mark + receipt number)
  pdfRect(ops, 32, 734, 531, 76, { fill: '0.043 0.043 0.043' });
  pdfRect(ops, 32, 730, 531, 4, { fill: '0.976 0.306 0.024' });
  pdfCircle(ops, 62, 772, 16, '0.976 0.306 0.024');
  pdfText(ops, 56.5, 766.5, 16, 'R', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 88, 777, 15, 'RELAIS DIASPORA', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 88, 761, 9, 'Plateforme de missions & séquestre sécurisé', {
    rgb: '0.80 0.90 0.81',
  });

  pdfText(ops, 398, 779, 11.5, 'REÇU DE PAIEMENT', {
    bold: true,
    rgb: '0.976 0.420 0.140',
  });
  pdfText(ops, 398, 763, 9, `N° ${receiptNum}`, { bold: true, rgb: '1 1 1' });
  pdfText(ops, 398, 748, 8, `Émis le ${emissionDateTime}`, { rgb: '0.78 0.80 0.79' });

  // 2. Two-column Info Cards (Mission & Timing / Audit)
  pdfRect(ops, 32, 620, 258, 94, { fill: '0.955 0.978 0.958', stroke: '0.82 0.88 0.83' });
  pdfRect(ops, 32, 711, 258, 3, { fill: '0.976 0.306 0.024' });
  pdfText(ops, 44, 696, 8.5, 'MISSION & PAIEMENT', { bold: true, rgb: '0.976 0.306 0.024' });
  pdfText(ops, 44, 678, 9, `Référence : ${payment.mission_reference}`, { bold: true });
  pdfText(ops, 44, 662, 9, `Objet : ${truncateText(payment.mission_title, 34)}`);
  pdfText(ops, 44, 646, 9, `Méthode : ${methodLabel}`);
  pdfText(ops, 44, 630, 9, `État : ${stateLabel}`, { bold: true, rgb: '0.07 0.35 0.14' });

  pdfRect(ops, 305, 620, 258, 94, { fill: '0.973 0.978 0.975', stroke: '0.82 0.88 0.83' });
  pdfRect(ops, 305, 711, 258, 3, { fill: '0.043 0.043 0.043' });
  pdfText(ops, 317, 696, 8.5, 'HORODATAGE & RÉFÉRENCES', {
    bold: true,
    rgb: '0.28 0.30 0.29',
  });
  pdfText(ops, 317, 678, 9, `Date & heure opération : ${operationDateTime}`);
  pdfText(ops, 317, 662, 9, `Date & heure émission : ${emissionDateTime}`, { bold: true });
  pdfText(
    ops,
    317,
    646,
    9,
    `Réf. versement : ${truncateText(payment.payout_reference ?? 'En attente de libération', 28)}`
  );
  pdfText(ops, 317, 630, 8.5, 'Confidentialité : aucune donnée personnelle exposée', {
    rgb: '0.35 0.38 0.36',
  });

  // 3. Structured Financial Breakdown Table
  pdfText(ops, 32, 594, 10, 'DÉTAIL FINANCIER DE LA TRANSACTION', { bold: true });
  pdfRect(ops, 32, 564, 531, 24, { fill: '0.106 0.141 0.118' });
  pdfText(ops, 44, 572, 9, 'DÉSIGNATION', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 300, 572, 9, 'OBSERVATION', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 464, 572, 9, 'MONTANT (FCFA)', { bold: true, rgb: '1 1 1' });

  // Row 1
  pdfRect(ops, 32, 530, 531, 34, { fill: '1 1 1', stroke: '0.88 0.91 0.89', lineWidth: 0.5 });
  pdfText(ops, 44, 543, 9.5, 'Prestation / Montant principal de la mission', { bold: true });
  pdfText(ops, 300, 543, 9, 'Fonds placés sous séquestre', { rgb: '0.38 0.40 0.39' });
  pdfText(ops, 464, 543, 9.5, `${payment.amount_xof.toLocaleString('fr-FR')} FCFA`, {
    bold: true,
  });

  // Row 2
  pdfRect(ops, 32, 496, 531, 34, {
    fill: '0.968 0.980 0.970',
    stroke: '0.88 0.91 0.89',
    lineWidth: 0.5,
  });
  pdfText(ops, 44, 509, 9.5, 'Frais de service, médiation & protection');
  pdfText(ops, 300, 509, 9, 'Couverture plateforme', { rgb: '0.38 0.40 0.39' });
  pdfText(ops, 464, 509, 9.5, `${payment.fee_xof.toLocaleString('fr-FR')} FCFA`);

  // Row 3
  pdfRect(ops, 32, 462, 531, 34, { fill: '1 1 1', stroke: '0.88 0.91 0.89', lineWidth: 0.5 });
  pdfText(ops, 44, 475, 9.5, 'Parité / Taux de conversion');
  pdfText(ops, 300, 475, 8.5, truncateText(payment.exchange_rate_note, 33), {
    rgb: '0.38 0.40 0.39',
  });
  pdfText(ops, 468, 475, 9, 'Taux fixe');

  // Total Highlight Row
  pdfRect(ops, 32, 418, 531, 38, {
    fill: '1 0.945 0.922',
    stroke: '0.976 0.306 0.024',
    lineWidth: 0.9,
  });
  pdfRect(ops, 32, 418, 5, 38, { fill: '0.976 0.306 0.024' });
  pdfText(ops, 48, 433, 11, 'TOTAL RÉGLÉ SÉCURISÉ', { bold: true });
  pdfText(ops, 448, 432, 13, `${payment.total_xof.toLocaleString('fr-FR')} FCFA`, {
    bold: true,
    rgb: '0.85 0.25 0.02',
  });

  // 4. Security Guarantee Callout
  pdfRect(ops, 32, 342, 531, 56, {
    fill: '0.906 0.953 0.914',
    stroke: '0.72 0.84 0.74',
    lineWidth: 0.6,
  });
  pdfRect(ops, 32, 342, 4, 56, { fill: '0.07 0.35 0.14' });
  pdfText(ops, 48, 381, 9.5, 'Garantie Séquestre & Protection Relais Diaspora', {
    bold: true,
    rgb: '0.07 0.30 0.12',
  });
  pdfText(
    ops,
    48,
    365,
    8.5,
    'Les fonds sont bloqués jusqu’à la validation du livrable ou la confirmation par code unique client.',
    { rgb: '0.18 0.28 0.20' }
  );
  pdfText(
    ops,
    48,
    351,
    8.5,
    'Conformité Loi n° 2019-014 : ce reçu officiel garantit l’absence de fuite de coordonnées personnelles.',
    { rgb: '0.18 0.28 0.20' }
  );

  // 5. Bottom Two Columns: Audit Metadata (left) & Proportional Signature Stamp (right)
  pdfRect(ops, 32, 128, 268, 190, { fill: '0.988 0.992 0.989', stroke: '0.82 0.86 0.83' });
  pdfText(ops, 46, 298, 9, 'CERTIFICATION & TRAÇABILITÉ', { bold: true, rgb: '0.28 0.30 0.29' });
  pdfLine(ops, 46, 290, 286, 290);
  pdfText(ops, 46, 270, 8.5, `Identifiant reçu : ${receiptNum}`);
  pdfText(ops, 46, 252, 8.5, `Opération : ${operationDateTime}`);
  pdfText(ops, 46, 234, 8.5, `Émission : ${emissionDateTime}`);
  pdfText(ops, 46, 216, 8.5, `Statut : ${stateLabel}`);
  pdfText(ops, 46, 198, 8.5, 'Réseau : Relais Diaspora · Lomé / Diaspora');

  pdfRect(ops, 46, 146, 194, 28, {
    fill: '0.80 0.90 0.81',
    stroke: '0.12 0.42 0.18',
    lineWidth: 0.8,
  });
  pdfText(ops, 60, 156.5, 9, 'DOCUMENT CERTIFIÉ CONFORME', {
    bold: true,
    rgb: '0.07 0.32 0.12',
  });

  // Signature block with preserved aspect ratio
  pdfRect(ops, 315, 128, 248, 190, { fill: '0.980 0.988 0.982', stroke: '0.78 0.84 0.79' });
  pdfText(ops, 330, 298, 9, 'CACHET & SIGNATURE AUTORISÉE', {
    bold: true,
    rgb: '0.28 0.30 0.29',
  });
  pdfLine(ops, 330, 290, 548, 290);

  if (signatureRaster) {
    const maxDrawW = 190;
    const maxDrawH = 88;
    const drawScale = Math.min(maxDrawW / signatureRaster.width, maxDrawH / signatureRaster.height);
    const drawW = signatureRaster.width * drawScale;
    const drawH = signatureRaster.height * drawScale;
    const drawX = 330 + (218 - drawW) / 2;
    const drawY = 190 + (88 - drawH) / 2;
    pushAscii(
      ops,
      `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im1 Do\nQ\n`
    );
  } else {
    pushAscii(
      ops,
      '0.976 0.306 0.024 RG\n1.8 w\n365 224 m 394 248 422 212 454 236 c 482 252 504 218 528 234 c S\n'
    );
  }

  pdfLine(ops, 330, 178, 548, 178, '0.80 0.84 0.81', 0.6);
  pdfText(
    ops,
    330,
    160,
    10.5,
    branding.receipt_signer_name || DEFAULT_BRANDING.receipt_signer_name,
    { bold: true }
  );
  pdfText(
    ops,
    330,
    144,
    8.5,
    branding.receipt_signer_title || DEFAULT_BRANDING.receipt_signer_title,
    { rgb: '0.35 0.38 0.36' }
  );

  // 6. Footer
  pdfLine(ops, 32, 92, 563, 92, '0.84 0.88 0.85', 0.6);
  pdfText(
    ops,
    32,
    74,
    8,
    'Relais Diaspora — Reçu généré électroniquement (mode sécurisé sans exposition des coordonnées).',
    { rgb: '0.45 0.48 0.46' }
  );
  pdfText(ops, 524, 74, 8, 'Page 1/1', { rgb: '0.45 0.48 0.46' });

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
  pdfRect(ops, 32, 734, 531, 76, { fill: '0.043 0.043 0.043' });
  pdfRect(ops, 32, 730, 531, 4, { fill: '0.976 0.306 0.024' });
  pdfCircle(ops, 62, 772, 16, '0.976 0.306 0.024');
  pdfText(ops, 56.5, 766.5, 16, 'R', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 88, 777, 15, 'RELAIS DIASPORA', { bold: true, rgb: '1 1 1' });
  pdfText(ops, 88, 761, 9, 'Export officiel des données personnelles (Loi n° 2019-014)', {
    rgb: '0.80 0.90 0.81',
  });

  pdfRect(ops, 32, 668, 531, 44, { fill: '0.906 0.953 0.914', stroke: '0.72 0.84 0.74' });
  pdfText(ops, 46, 692, 9.5, 'Portabilité & Transparence des Données', {
    bold: true,
    rgb: '0.07 0.30 0.12',
  });
  pdfText(
    ops,
    46,
    677,
    8.5,
    'Ce document récapitule vos données publiques et historiques de plateforme sans exposition PII.',
    { rgb: '0.18 0.28 0.20' }
  );

  let y = 634;
  rows.forEach((row, idx) => {
    const fill = idx % 2 === 0 ? '1 1 1' : '0.968 0.980 0.970';
    pdfRect(ops, 32, y - 10, 531, 32, { fill, stroke: '0.88 0.91 0.89', lineWidth: 0.5 });
    pdfText(ops, 46, y + 2, 9.5, row.label, { rgb: '0.35 0.38 0.36' });
    pdfText(ops, 230, y + 2, 9.5, truncateText(row.value, 54), { bold: row.bold });
    y -= 32;
  });

  pdfLine(ops, 32, 92, 563, 92, '0.84 0.88 0.85', 0.6);
  pdfText(
    ops,
    32,
    74,
    8,
    'Document PDF généré conformément à la Loi n° 2019-014 — Relais Diaspora.',
    { rgb: '0.45 0.48 0.46' }
  );
  pdfText(ops, 524, 74, 8, 'Page 1/1', { rgb: '0.45 0.48 0.46' });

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
