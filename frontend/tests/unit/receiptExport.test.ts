import { describe, expect, it } from 'vitest';
import {
  buildReceiptPdfBytes,
  buildReceiptXlsxBytes,
  formatReceiptDateTime,
} from '../../src/lib/receiptExport';
import type { PaymentItem, ReceiptBranding } from '../../src/types/domain';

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
  created_at: '2026-12-03T12:15:30Z',
};

const customBranding: ReceiptBranding = {
  receipt_signer_name: 'Koffi Mensah',
  receipt_signer_title: 'Responsable Financier',
  receipt_signature_data_url: null,
};

describe('Receipt PDF and Excel exports', () => {
  it('builds a valid PDF 1.4 receipt containing date/time and signer', () => {
    const exportedAt = '2026-12-03T20:11:56Z';
    const bytes = buildReceiptPdfBytes(samplePayment, customBranding, exportedAt);
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('xref');
    expect(text).toContain('%%EOF');
    expect(text).toContain('#2001');
    expect(text).toContain('Koffi Mensah');
    expect(text).toContain('Responsable Financier');
    expect(text).toContain(formatReceiptDateTime(exportedAt));
  });

  it('builds a valid PKZIP .xlsx workbook containing date/time and signer', () => {
    const exportedAt = '2026-12-03T20:11:56Z';
    const bytes = buildReceiptXlsxBytes(samplePayment, customBranding, exportedAt);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const decoded = new TextDecoder('utf-8').decode(bytes);
    expect(decoded).toContain('xl/worksheets/sheet1.xml');
    expect(decoded).toContain('#2001');
    expect(decoded).toContain('Koffi Mensah');
    expect(decoded).toContain(formatReceiptDateTime(samplePayment.created_at));
    expect(decoded).toContain(formatReceiptDateTime(exportedAt));
  });
});
