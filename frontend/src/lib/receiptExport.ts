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

function toWinAnsiBytes(str: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    const ch = str[i];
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
        const targetW = 180;
        const ratio = img.width > 0 ? img.height / img.width : 0.35;
        const targetH = Math.max(32, Math.min(72, Math.round(targetW * ratio)));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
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

interface PdfRow {
  label: string;
  value: string;
  bold?: boolean;
}

function buildKeyValuePdfBytes(options: {
  title: string;
  rows: PdfRow[];
  footer: string;
  branding?: ReceiptBranding;
  includeSignature?: boolean;
  signatureRaster?: PdfRasterImage | null;
}): Uint8Array {
  const {
    title,
    rows,
    footer,
    branding = DEFAULT_BRANDING,
    includeSignature = false,
    signatureRaster = null,
  } = options;

  const streamOps: number[] = [];
  pushAscii(streamOps, '0.043 0.043 0.043 rg\n36 742 523 58 re f\n');
  pushAscii(streamOps, '0.976 0.306 0.024 rg\n36 738 523 4 re f\n');
  pushAscii(streamOps, '1 1 1 rg\nBT\n/F2 17 Tf\n52 764 Td\n(');
  streamOps.push(...toWinAnsiBytes(title));
  pushAscii(streamOps, ') Tj\nET\n');

  let y = 700;
  for (const row of rows) {
    if (y < (includeSignature ? 250 : 100)) break;
    pushAscii(streamOps, '0.35 0.35 0.35 rg\nBT\n/F1 11 Tf\n48 ' + y + ' Td\n(');
    streamOps.push(...toWinAnsiBytes(row.label));
    pushAscii(streamOps, ') Tj\nET\n');

    const font = row.bold ? '/F2' : '/F1';
    pushAscii(streamOps, '0.043 0.043 0.043 rg\nBT\n' + font + ' 11 Tf\n215 ' + y + ' Td\n(');
    streamOps.push(...toWinAnsiBytes(row.value));
    pushAscii(streamOps, ') Tj\nET\n');

    pushAscii(
      streamOps,
      '0.88 0.88 0.88 RG\n0.5 w\n48 ' + (y - 10) + ' m 547 ' + (y - 10) + ' l S\n'
    );
    y -= 28;
  }

  if (includeSignature) {
    pushAscii(streamOps, '0.78 0.78 0.78 RG\n0.8 w\n335 120 212 104 re S\n');
    pushAscii(streamOps, '0.35 0.35 0.35 rg\nBT\n/F1 9 Tf\n347 208 Td\n(');
    streamOps.push(...toWinAnsiBytes('Signature autorisee :'));
    pushAscii(streamOps, ') Tj\nET\n');

    if (signatureRaster) {
      pushAscii(streamOps, `q\n140 0 0 42 350 156 cm\n/Im1 Do\nQ\n`);
    } else {
      pushAscii(
        streamOps,
        '0.976 0.306 0.024 RG\n1.5 w\n352 174 m 378 190 404 166 432 184 c 458 196 476 172 510 182 c S\n'
      );
    }

    pushAscii(streamOps, '0.043 0.043 0.043 rg\nBT\n/F2 10 Tf\n347 142 Td\n(');
    streamOps.push(
      ...toWinAnsiBytes(branding.receipt_signer_name || DEFAULT_BRANDING.receipt_signer_name)
    );
    pushAscii(streamOps, ') Tj\nET\n');

    pushAscii(streamOps, '0.35 0.35 0.35 rg\nBT\n/F1 8 Tf\n347 130 Td\n(');
    streamOps.push(
      ...toWinAnsiBytes(branding.receipt_signer_title || DEFAULT_BRANDING.receipt_signer_title)
    );
    pushAscii(streamOps, ') Tj\nET\n');
  }

  pushAscii(streamOps, '0.45 0.45 0.45 rg\nBT\n/F1 9 Tf\n48 64 Td\n(');
  streamOps.push(...toWinAnsiBytes(footer));
  pushAscii(streamOps, ') Tj\nET\n');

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

export function buildReceiptPdfBytes(
  payment: PaymentItem,
  branding: ReceiptBranding = DEFAULT_BRANDING,
  exportedAtIso: string = new Date().toISOString(),
  signatureRaster: PdfRasterImage | null = null
): Uint8Array {
  const operationDateTime = formatReceiptDateTime(payment.created_at);
  const emissionDateTime = formatReceiptDateTime(exportedAtIso);

  const rows: PdfRow[] = [
    {
      label: 'Mission',
      value: `${payment.mission_reference} - ${payment.mission_title}`,
      bold: true,
    },
    { label: 'Etat du sequestre', value: payment.state },
    {
      label: 'Methode',
      value: payment.method === 'card' ? 'Carte bancaire (PSP)' : 'Mobile Money',
    },
    { label: 'Montant mission', value: `${payment.amount_xof.toLocaleString('fr-FR')} FCFA` },
    { label: 'Frais plateforme', value: `${payment.fee_xof.toLocaleString('fr-FR')} FCFA` },
    {
      label: 'Total regle',
      value: `${payment.total_xof.toLocaleString('fr-FR')} FCFA`,
      bold: true,
    },
    { label: 'Taux de change', value: payment.exchange_rate_note },
    { label: 'Reference versement', value: payment.payout_reference ?? 'En attente de liberation' },
    { label: 'Date & heure operation', value: operationDateTime },
    { label: 'Date & heure emission', value: emissionDateTime, bold: true },
  ];

  return buildKeyValuePdfBytes({
    title: 'Relais Diaspora - Recu de paiement securise',
    rows,
    footer: 'Recu genere par Relais Diaspora (mode securise sans exposition des coordonnees).',
    branding,
    includeSignature: true,
    signatureRaster,
  });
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

  const rows: PdfRow[] = [
    {
      label: 'Reference legale',
      value: String(data.law_reference ?? 'Loi n 2019-014 (protection des donnees)'),
      bold: true,
    },
    { label: 'Date & heure export', value: exportedAt, bold: true },
    { label: 'Pseudonyme', value: String(profile.pseudonym ?? '-') },
    { label: 'Role', value: String(profile.role ?? '-') },
    { label: 'Verification KYC', value: String(profile.verification_status ?? '-') },
    { label: 'Note moyenne', value: `${String(profile.rating_average ?? 5)} / 5` },
    {
      label: 'Demandes publiees',
      value: `${requests.length}${reqRefs ? ` (${reqRefs})` : ''}`,
    },
    {
      label: 'Missions liees',
      value: `${missions.length}${missionRefs ? ` (${missionRefs})` : ''}`,
    },
    { label: 'Paiements enregistres', value: `${payments.length}` },
    { label: 'Notifications', value: `${notifications.length}` },
  ];

  return buildKeyValuePdfBytes({
    title: 'Relais Diaspora - Export des donnees personnelles',
    rows,
    footer: 'Document PDF genere conformement a la Loi n 2019-014 sans fuite de coordonnees.',
    includeSignature: false,
  });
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
    ['Référence mission', payment.mission_reference],
    ['Mission', payment.mission_title],
    ['État du séquestre', payment.state],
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
