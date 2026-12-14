import { describe, expect, it } from 'vitest';
import {
  buildLedgerXlsxBytes,
  buildPersonalDataPdfBytes,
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
  client_pseudonym: 'Akouvi D.',
  intervenant_pseudonym: 'Intervenant K.',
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
  it('builds a valid PDF 1.4 receipt with background watermark and no signature section', () => {
    const exportedAt = '2026-12-03T20:11:56Z';
    const bytes = buildReceiptPdfBytes(samplePayment, customBranding, exportedAt);
    const text = new TextDecoder('latin1').decode(bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('xref');
    expect(text).toContain('%%EOF');
    expect(text).toContain('#2001');
    expect(text).toContain('Akouvi D.');
    expect(text).toContain('Intervenant K.');
    expect(text).toContain('diaspo');
    expect(text).toContain(formatReceiptDateTime(exportedAt));
    expect(text).not.toContain('Koffi Mensah');
    expect(text).not.toContain('Responsable Financier');
    expect(text).not.toContain('Valid');
  });

  it('builds a valid PKZIP .xlsx workbook without signature rows', () => {
    const exportedAt = '2026-12-03T20:11:56Z';
    const bytes = buildReceiptXlsxBytes(samplePayment, customBranding, exportedAt);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);

    const decoded = new TextDecoder('utf-8').decode(bytes);
    expect(decoded).toContain('xl/worksheets/sheet1.xml');
    expect(decoded).toContain('#2001');
    expect(decoded).toContain('Akouvi D.');
    expect(decoded).toContain('Intervenant K.');
    expect(decoded).not.toContain('Koffi Mensah');
    expect(decoded).not.toContain('Signataire');
    expect(decoded).toContain(formatReceiptDateTime(samplePayment.created_at));
    expect(decoded).toContain(formatReceiptDateTime(exportedAt));
  });

  it('builds a valid PDF for Loi n° 2019-014 personal data export and .xlsx for ledger', () => {
    const pdfBytes = buildPersonalDataPdfBytes({
      exported_at: '2026-12-03T20:11:56Z',
      law_reference: 'Loi n° 2019-014',
      profile: { pseudonym: 'Akouvi D.', role: 'client', verification_status: 'approved' },
      requests: [{ reference: '#REQ-201' }],
      missions: [],
      payments: [],
      notifications: [],
    });
    const pdfText = new TextDecoder('latin1').decode(pdfBytes);
    expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
    expect(pdfText).toContain('Akouvi D.');
    expect(pdfText).toContain('#REQ-201');

    const backendPayloadPdf = buildPersonalDataPdfBytes({
      exported_at: '2026-12-09T10:07:44Z',
      user: {
        pseudonym: 'Koffi M.',
        role: 'intervenant',
        verification_status: 'approved',
        rating_average: 4.9,
      },
      requests: [],
      missions: [{ reference: 'RD-2026-0001' }],
      payments: [],
    });
    const backendPdfText = new TextDecoder('latin1').decode(backendPayloadPdf);
    expect(backendPdfText).toContain('Koffi M.');
    expect(backendPdfText).toContain('intervenant');
    expect(backendPdfText).toContain('approved');
    expect(backendPdfText).toContain('4.9 / 5');

    const xlsxBytes = buildLedgerXlsxBytes([
      {
        id: 1,
        payment_id: 501,
        mission_reference: '#1042',
        from_state: 'escrowed',
        to_state: 'closed',
        event_type: 'mission.closed',
        amount_xof: 38500,
        external_event_id: 'evt_1',
        direction: 'debit',
        created_at: '2026-12-03T12:00:00Z',
      },
    ]);
    expect(xlsxBytes[0]).toBe(0x50);
    expect(xlsxBytes[1]).toBe(0x4b);
    const xlsxText = new TextDecoder('utf-8').decode(xlsxBytes);
    expect(xlsxText).toContain('<cols>');
    expect(xlsxText).toContain('customWidth="1"');
    expect(xlsxText).toContain('mission.closed');
    expect(xlsxText).toContain('#1042');
  });
});
