import type { CurrencyCode } from '../types/domain';

const EXCHANGE_RATES_FROM_XOF: Record<CurrencyCode, number> = {
  XOF: 1,
  EUR: 1 / 655.957,
  USD: 1 / 610,
  CAD: 1 / 445,
};

/**
 * Formate un montant entier en FCFA (ou équivalent devise) via Intl.NumberFormat.
 */
export function formatCurrency(
  amountXof: number,
  currency: CurrencyCode = 'XOF',
  locale = 'fr-FR'
): string {
  const safe = Math.round(amountXof);
  if (currency === 'XOF') {
    return `${new Intl.NumberFormat(locale).format(safe)} FCFA`;
  }
  const converted = safe * EXCHANGE_RATES_FROM_XOF[currency];
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(converted);
}

/**
 * Calcule les frais de séquestre/plateforme en FCFA entiers selon le taux configuré.
 */
export function computeEscrowQuote(
  amountXof: number,
  commissionPercent = 5
): {
  subtotalXof: number;
  feeXof: number;
  totalXof: number;
  rateNote: string;
} {
  const subtotalXof = Math.max(0, Math.round(amountXof));
  const feeXof =
    subtotalXof === 0 ? 0 : Math.max(500, Math.round(subtotalXof * (commissionPercent / 100)));
  return {
    subtotalXof,
    feeXof,
    totalXof: subtotalXof + feeXof,
    rateNote: '1 EUR = 655,96 FCFA (taux fixe BCEAO)',
  };
}

/**
 * Formate une date courte lisible via Intl.DateTimeFormat.
 */
export function formatShortDate(iso: string, locale = 'fr-FR'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

/**
 * Normalise une chaîne pour une recherche insensible aux accents et à la casse.
 */
export function normalizeSearchText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Vérifie si tous les mots saisis apparaissent dans au moins un des champs fournis.
 */
export function matchesSearch(query: string, ...fields: Array<unknown>): boolean {
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = fields.map(normalizeSearchText).join(' ');
  return terms.every((term) => haystack.includes(term));
}
