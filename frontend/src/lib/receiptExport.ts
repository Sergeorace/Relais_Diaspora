import type { PaymentItem } from '../types/domain';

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

function triggerDownload(blob: Blob, filename: string): void {
  triggerBlobDownload(blob, filename);
}

function receiptSlug(payment: PaymentItem): string {
  return `recu-${payment.mission_reference.replace('#', '')}`;
}

export function downloadReceiptJson(payment: PaymentItem): void {
  const blob = new Blob([JSON.stringify(payment, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${receiptSlug(payment)}.json`);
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

export function buildReceiptPdfBytes(payment: PaymentItem): Uint8Array {
  const lines: Array<{ label: string; value: string; bold?: boolean }> = [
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
    { label: 'Date creation', value: new Date(payment.created_at).toLocaleString('fr-FR') },
  ];

  const streamOps: number[] = [];
  pushAscii(streamOps, '0.043 0.043 0.043 rg\n36 742 523 58 re f\n');
  pushAscii(streamOps, '0.976 0.306 0.024 rg\n36 738 523 4 re f\n');
  pushAscii(streamOps, '1 1 1 rg\nBT\n/F2 18 Tf\n52 764 Td\n(');
  streamOps.push(...toWinAnsiBytes('Relais Diaspora - Recu de paiement securise'));
  pushAscii(streamOps, ') Tj\nET\n');

  let y = 700;
  for (const row of lines) {
    pushAscii(streamOps, '0.35 0.35 0.35 rg\nBT\n/F1 11 Tf\n48 ' + y + ' Td\n(');
    streamOps.push(...toWinAnsiBytes(row.label));
    pushAscii(streamOps, ') Tj\nET\n');

    const font = row.bold ? '/F2' : '/F1';
    pushAscii(streamOps, '0.043 0.043 0.043 rg\nBT\n' + font + ' 11 Tf\n210 ' + y + ' Td\n(');
    streamOps.push(...toWinAnsiBytes(row.value));
    pushAscii(streamOps, ') Tj\nET\n');

    pushAscii(
      streamOps,
      '0.88 0.88 0.88 RG\n0.5 w\n48 ' + (y - 10) + ' m 547 ' + (y - 10) + ' l S\n'
    );
    y -= 28;
  }

  pushAscii(streamOps, '0.45 0.45 0.45 rg\nBT\n/F1 9 Tf\n48 64 Td\n(');
  streamOps.push(
    ...toWinAnsiBytes(
      'Recu genere par Relais Diaspora (mode securise sans exposition des coordonnees).'
    )
  );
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
  writeObj(
    3,
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>'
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

export function downloadReceiptPdf(payment: PaymentItem): void {
  const bytes = buildReceiptPdfBytes(payment);
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
  triggerDownload(blob, `${receiptSlug(payment)}.pdf`);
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

export function buildReceiptXlsxBytes(payment: PaymentItem): Uint8Array {
  const rows: Array<[string, string | number]> = [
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
    ['Date de création', payment.created_at],
  ];

  const rowsXml = rows
    .map(([label, val], idx) => {
      const r = idx + 1;
      const cellB =
        typeof val === 'number'
          ? `<c r="B${r}" t="n"><v>${val}</v></c>`
          : `<c r="B${r}" t="inlineStr"><is><t>${escapeXml(String(val))}</t></is></c>`;
      return `<row r="${r}"><c r="A${r}" t="inlineStr"><is><t>${escapeXml(label)}</t></is></c>${cellB}</row>`;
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
    '<sheets><sheet name="Recu" sheetId="1" r:id="rId1"/></sheets>' +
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

export function downloadReceiptExcel(payment: PaymentItem): void {
  const bytes = buildReceiptXlsxBytes(payment);
  const blob = new Blob([bytes as unknown as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `${receiptSlug(payment)}.xlsx`);
}
