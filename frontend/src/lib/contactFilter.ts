import type { PublicUser } from '../types/domain';

const FORBIDDEN_PII_KEYS = ['email', 'phone', 'phone_encrypted', 'full_name', 'address_exact'];

/**
 * Garde-fou strict (section 6) : supprime tout champ PII d'un objet tiers
 * et avertit en console de dev si l'API en a renvoyé par erreur.
 */
export function sanitizePublicUser<T extends object>(raw: T): PublicUser {
  const rec = raw as Record<string, unknown>;
  const leaked = FORBIDDEN_PII_KEYS.filter((key) => rec[key] !== undefined && rec[key] !== null);
  if (leaked.length > 0 && import.meta.env.DEV) {
    console.warn(
      `[Confidentialité] Champ(s) PII ignoré(s) sur un profil tiers : ${leaked.join(', ')}`
    );
  }

  return {
    id: Number(rec.id),
    pseudonym: String(rec.pseudonym ?? 'Membre'),
    role: (rec.role as PublicUser['role']) ?? 'client',
    verification_status:
      (rec.verification_status as PublicUser['verification_status']) ?? 'approved',
    rating_average: Number(rec.rating_average ?? 5),
    rating_count: Number(rec.rating_count ?? 0),
    completed_missions_count:
      rec.completed_missions_count !== undefined ? Number(rec.completed_missions_count) : undefined,
    is_restricted: Boolean(rec.is_restricted),
    id_document_uploaded: Boolean(rec.id_document_uploaded),
  };
}

/**
 * Analyse locale anti-contournement (téléphone, e-mail, réseaux sociaux, hors plateforme).
 */
export function inspectMessageLocally(text: string): {
  action: 'allowed' | 'masked' | 'blocked';
  category: 'phone' | 'email_link_social' | 'manager_contact' | 'bypass' | null;
  score: number;
  filtered: string;
  reason: string | null;
} {
  const withoutLegit = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(?:rd|md)-\d{4}-\d{3,6}\b/gi, ' ')
    .replace(
      /\b\d[\d\s.,]*\s*(?:fcfa|xof|eur|euros|usd|kg|g|m2|cm|mm|litres?|heures?|jours?)\b/gi,
      ' '
    );

  const normalized = withoutLegit.replace(/[0-9oOlLiI|.\-_+]{2,}/g, (token) =>
    /\d/.test(token) ? token.replace(/[oO]/g, '0').replace(/[lLiI|]/g, '1') : token
  );

  const hasPhone =
    /(?:\+?228[\s.\-_]*)?(?:9[0-36-9]|7[019])(?:[\s.\-_]*\d){6}|\b(?:\d[\s.\-_]*){8,14}\b/.test(
      normalized
    );
  const hasSpokenDigits =
    /(z[e0]r[o0]|neuf|huit|sept|six|cinq|quatre|tr[o0]is|deux|un)\s+(z[e0]r[o0]|neuf|huit|sept|six|cinq|quatre|tr[o0]is|deux|un)/.test(
      text.toLowerCase()
    );
  const hasSocial =
    /(arobase|@|gmail|yahoo|whatsapp|telegram|t\.me|wa\.me|snap|instagram|facebook|fb\.com)/i.test(
      text
    );
  const asksManager =
    /(numero du responsable|contact du responsable|manager'?s contact|directeur)/i.test(text);
  const hasBypass = /(hors de l[' ]appli|en dehors|hors plateforme|sans passer par)/i.test(text);

  if (asksManager) {
    return {
      action: 'blocked',
      category: 'manager_contact',
      score: 0.94,
      filtered: '[Message bloqué : politique zéro contact]',
      reason: 'La demande de coordonnées d’un responsable est interdite.',
    };
  }

  if (hasPhone || hasSpokenDigits || hasSocial || hasBypass) {
    const masked = text
      .replace(
        /(?:\+?228[\s.\-_]*)?(?:9[0-36-9]|7[019])(?:[\s.\-_]*\d){6}|\b(?:\d[\s.\-_]*){8,14}\b/g,
        '●●●●●●●●'
      )
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '●●●●●●●●');
    return {
      action: 'masked',
      category: hasBypass ? 'bypass' : hasSocial ? 'email_link_social' : 'phone',
      score: 0.92,
      filtered: masked === text ? 'Mon message contient une coordonnée ●●●●●●●●' : masked,
      reason: 'Contact masqué : l’échange de coordonnées est interdit.',
    };
  }

  return {
    action: 'allowed',
    category: null,
    score: 0.04,
    filtered: text,
    reason: null,
  };
}
