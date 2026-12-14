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
    subtotalXof === 0 || commissionPercent <= 0
      ? 0
      : Math.max(500, Math.round(subtotalXof * (commissionPercent / 100)));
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

const STATUS_SEARCH_SYNONYMS: Record<string, string> = {
  published: 'publiee publie published ouverte open',
  assigned: 'attribuee attribue assigned en attente',
  in_progress: 'en cours progress active',
  proof_submitted: 'preuve soumise recu proof submitted',
  en_route: 'en route livraison transit',
  delivered: 'livree livre delivered attente confirmation',
  confirmed: 'confirmee confirme confirmed terminee termine completed',
  completed: 'terminee termine completed validee',
  cancelled: 'annulee annule cancelled',
  pending: 'en attente pending',
  accepted: 'acceptee accepte retenue accepted',
  rejected: 'refusee refuse rejetee rejete rejected non retenue',
  approved: 'approuve approuvee valide validee approved',
  restricted: 'restreint restreinte suspendu suspendue restricted',
  open: 'ouvert ouverte a traiter open',
  resolved: 'resolu resolue cloture cloturee resolved',
  warned: 'averti avertie warned',
  dismissed: 'ignore ignoree archive dismissed',
  initiated: 'initiee initie initiated',
  awaiting_funds: 'en attente fonds awaiting funds',
  escrowed: 'sequestre sequestree bloquee escrowed',
  payout_sent: 'versement envoye payout sent',
  awaiting_confirmation: 'attente confirmation awaiting confirmation',
  closed: 'cloture cloturee closed',
  funded: 'finance financee funded',
};

const TYPE_SEARCH_SYNONYMS: Record<string, string> = {
  course: 'course courses achats marche',
  service: 'service services demarche demarches',
  maison: 'maison domicile garde surveillance',
  construction: 'construction travaux chantier batiment',
};

const ROLE_SEARCH_SYNONYMS: Record<string, string> = {
  client: 'client diaspora',
  intervenant: 'intervenant prestataire provider',
  responsable: 'responsable moderateur moderator',
  admin: 'admin administrateur',
};

const METHOD_SEARCH_SYNONYMS: Record<string, string> = {
  mobile_money: 'mobile money flooz tmoney mixx',
  card: 'carte bancaire visa mastercard card',
};

/**
 * Retourne les synonymes FR/EN d'un statut interne pour enrichir la recherche.
 */
export function searchKeywordsForStatus(status: string | undefined | null): string {
  if (!status) return '';
  return STATUS_SEARCH_SYNONYMS[status] ?? status;
}

/**
 * Retourne les synonymes FR/EN d'un type de demande pour enrichir la recherche.
 */
export function searchKeywordsForType(type: string | undefined | null): string {
  if (!type) return '';
  return TYPE_SEARCH_SYNONYMS[type] ?? type;
}

/**
 * Retourne les synonymes FR/EN d'un rôle utilisateur pour enrichir la recherche.
 */
export function searchKeywordsForRole(role: string | undefined | null): string {
  if (!role) return '';
  return ROLE_SEARCH_SYNONYMS[role] ?? role;
}

/**
 * Retourne les synonymes FR/EN d'une méthode de paiement pour enrichir la recherche.
 */
export function searchKeywordsForMethod(method: string | undefined | null): string {
  if (!method) return '';
  return METHOD_SEARCH_SYNONYMS[method] ?? method;
}

const SAFE_MEDIA_URL_RE =
  /^(?:data:(?:image\/(?:jpeg|jpg|png|webp)|text\/plain);base64,[A-Za-z0-9+/=]+|https:\/\/[^\s<>"']+|\/(?:icons|images)\/[A-Za-z0-9._/-]+)$/i;

/**
 * Filtre défensif contre les URLs actives (javascript:, data:text/html, SVG, etc.).
 */
export function sanitizeSafeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return SAFE_MEDIA_URL_RE.test(trimmed) ? trimmed : null;
}
