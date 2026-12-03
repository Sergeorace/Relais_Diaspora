import { describe, expect, it } from 'vitest';
import { buildReceiptPdfBytes, buildReceiptXlsxBytes } from '../../src/lib/receiptExport';
import type { PaymentItem } from '../../src/types/domain';

const samplePayment: PaymentItem = {
  id: 501,
  mission_id: 2001,
  mission_reference: '#2001',
  mission_title: 'Course · Pharmacie & Riz',
  amount_xof: 38500,
  fee_xof: 1925,
  total_xof: 40425,
  exchange_rate_note: '1 EUR = 655,96 FCFA (taux fixe BCEAO)',
  method: 'mobile_money',
  state: 'escrowed',
  payout_reference: 'PAYOUT-2001',
  created_at: '2026-12-03T12:00:00Z',
};

describe('Receipt PDF and Excel exports', () => {
  it('builds a valid PDF 1.4 receipt containing mission and totals', () => {
    const bytes = buildReceiptPdfBytes(samplePayment);
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('xref');
    expect(text).toContain('%%EOF');
    expect(text).toContain('#2001');
    expect(text).toContain('40');
  });

  it('builds a valid PKZIP .xlsx workbook containing spreadsheet rows', () => {
    const bytes = buildReceiptXlsxBytes(samplePayment);
    expect(bytes[0]).toBe(0x50); // P
    expect(bytes[1]).toBe(0x4b); // K
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const decoded = new TextDecoder('utf-8').decode(bytes);
    expect(decoded).toContain('xl/worksheets/sheet1.xml');
    expect(decoded).toContain('#2001');
    expect(decoded).toContain('38500');
    expect(decoded).toContain('PAYOUT-2001');
  });
});
