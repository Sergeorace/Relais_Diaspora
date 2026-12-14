import { describe, expect, it } from 'vitest';
import { inspectMessageLocally, sanitizePublicUser } from '../../src/lib/contactFilter';
import {
  computeEscrowQuote,
  formatCurrency,
  matchesSearch,
  sanitizeSafeUrl,
  searchKeywordsForMethod,
  searchKeywordsForRole,
  searchKeywordsForStatus,
  searchKeywordsForType,
} from '../../src/lib/format';

describe('Security & Formatting helpers', () => {
  it('strips leaked PII fields from public user objects', () => {
    const dirty = {
      id: 99,
      pseudonym: 'Akouvi D.',
      role: 'client',
      verification_status: 'approved',
      rating_average: 4.9,
      rating_count: 10,
      is_restricted: false,
      email: 'secret@example.org',
      phone: '+22890112233',
      full_name: 'Akouvi Dupont',
      address_exact: 'Villa 12',
    };

    const clean = sanitizePublicUser(dirty);
    expect(clean.pseudonym).toBe('Akouvi D.');
    expect((clean as unknown as Record<string, unknown>).email).toBeUndefined();
    expect((clean as unknown as Record<string, unknown>).phone).toBeUndefined();
    expect((clean as unknown as Record<string, unknown>).full_name).toBeUndefined();
    expect((clean as unknown as Record<string, unknown>).address_exact).toBeUndefined();
  });

  it('masks phone numbers, emails and social bypass attempts in chat', () => {
    const phoneMsg = inspectMessageLocally('Appelle-moi sur +228 90 12 34 56 merci');
    expect(phoneMsg.action).toBe('masked');
    expect(phoneMsg.category).toBe('phone');
    expect(phoneMsg.filtered).not.toContain('90 12 34 56');

    const linkMsg = inspectMessageLocally('Ajoute moi sur wa.me/22890123456');
    expect(linkMsg.action).toBe('masked');
    expect(linkMsg.category).toBe('email_link_social');

    const okMsg = inspectMessageLocally('Bonjour, je suis au grand marché pour 10 kg de riz.');
    expect(okMsg.action).toBe('allowed');
    expect(okMsg.filtered).toContain('grand marché');
  });

  it('calculates escrow quote and formats multi-currency totals', () => {
    const quote = computeEscrowQuote(38500, 5);
    expect(quote.subtotalXof).toBe(38500);
    expect(quote.feeXof).toBe(1925);
    expect(quote.totalXof).toBe(40425);

    const zeroFeeQuote = computeEscrowQuote(38500, 0);
    expect(zeroFeeQuote.feeXof).toBe(0);
    expect(zeroFeeQuote.totalXof).toBe(38500);

    expect(formatCurrency(38500, 'XOF')).toContain('38');
    expect(formatCurrency(65596, 'EUR')).toContain('€');
  });

  it('matches multi-word queries accent-insensitively and case-insensitively', () => {
    expect(matchesSearch('', 'Course · Marché')).toBe(true);
    expect(matchesSearch('marche 1042', '#1042', 'Course · Marché', 'Lomé')).toBe(true);
    expect(matchesSearch('amele goli', 'Amélé Rolande GOLI', 'Direction')).toBe(true);
    expect(matchesSearch('inexistant', '#1042', 'Course · Marché')).toBe(false);
  });

  it('expands FR/EN search synonyms for statuses, types, roles and payment methods', () => {
    expect(matchesSearch('en cours', 'in_progress', searchKeywordsForStatus('in_progress'))).toBe(true);
    expect(matchesSearch('séquestré', 'escrowed', searchKeywordsForStatus('escrowed'))).toBe(true);
    expect(matchesSearch('travaux', 'construction', searchKeywordsForType('construction'))).toBe(true);
    expect(matchesSearch('prestataire', 'intervenant', searchKeywordsForRole('intervenant'))).toBe(true);
    expect(matchesSearch('tmoney', 'mobile_money', searchKeywordsForMethod('mobile_money'))).toBe(true);
  });

  it('blocks unsafe javascript/html/svg URLs and allows safe media URLs', () => {
    expect(sanitizeSafeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeSafeUrl('data:text/html;base64,PHNjcmlwdD4=')).toBeNull();
    expect(sanitizeSafeUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(sanitizeSafeUrl('http://insecure.example/img.png')).toBeNull();

    expect(sanitizeSafeUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(sanitizeSafeUrl('/icons/icon-192.svg')).toBe('/icons/icon-192.svg');
    expect(sanitizeSafeUrl('https://cdn.example.test/proof.jpg')).toBe(
      'https://cdn.example.test/proof.jpg'
    );
  });
});
