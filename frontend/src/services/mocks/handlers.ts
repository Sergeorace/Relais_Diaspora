import { http, HttpResponse } from 'msw';
import { inspectMessageLocally, sanitizePublicUser } from '../../lib/contactFilter';
import { computeEscrowQuote } from '../../lib/format';
import { getActiveUser, getMockDb, nextMockId, persistMockDb } from './db';
import type {
  AppNotificationItem,
  MilestoneItem,
  MissionItem,
  OfferItem,
  PaymentItem,
  PlatformSettingsItem,
  PublicUser,
  RequestType,
  UserRole,
} from '../../types/domain';

function requireUser() {
  const user = getActiveUser();
  if (!user) {
    return null;
  }
  return user;
}

/** Génère un code à 6 chiffres cryptographiquement aléatoire et unique pour la mission. */
function generateUniqueDeliveryCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 25; attempt += 1) {
    let value: number;
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      value = 100000 + (buf[0] % 900000);
    } else {
      value = 100000 + Math.floor(Math.random() * 900000);
    }
    const code = String(value);
    if (!existingCodes.has(code)) return code;
  }
  return String(100000 + (Date.now() % 900000));
}

/** Ne révèle le code de remise à usage unique qu’au client demandeur tant que la mission n’est pas clôturée. */
function sanitizeMissionForViewer(mission: MissionItem, viewer: PublicUser | null): MissionItem {
  const isOwnerOrDemoSeed = viewer?.id === mission.client.id || mission.id < 2000;
  const canSeeDeliveryCode =
    viewer?.role === 'client' && isOwnerOrDemoSeed && mission.status !== 'confirmed';
  return {
    ...mission,
    delivery_code_preview: canSeeDeliveryCode ? (mission.delivery_code_preview ?? null) : null,
  };
}

function pushMockNotification(
  title: string,
  body: string,
  category: AppNotificationItem['category'],
  target_url: string
) {
  const db = getMockDb();
  db.notifications.unshift({
    id: nextMockId(),
    title,
    body,
    category,
    target_url,
    read: false,
    created_at: new Date().toISOString(),
  });
}

/** Identifiants de démo (README) -> compte mock correspondant. */
const DEMO_LOGINS: Record<
  string,
  { password: string; accountEmail: string; role: UserRole }
> = {
  'akouvi.montreal@example.test': {
    password: 'Diaspora@2026!',
    accountEmail: 'akouvi@diaspora.example',
    role: 'client',
  },
  'koffi.lome@example.test': {
    password: 'Relais@2026!',
    accountEmail: 'koffi@relais.tg',
    role: 'intervenant',
  },
  'ama.lome@example.test': {
    password: 'Relais@2026!',
    accountEmail: 'ama.r@relais.tg',
    role: 'intervenant',
  },
  'afi.responsable@example.test': {
    password: 'Moderation@2026!',
    accountEmail: 'mod@relais.tg',
    role: 'responsable',
  },
  'admin@relais-diaspora.test': {
    password: 'Admin@2026!',
    accountEmail: 'admin@relais.tg',
    role: 'admin',
  },
};

export const handlers = [
  // ======================== AUTH & PROFILE ========================
  http.post('*/api/v1/auth/login', async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
    };
    const db = getMockDb();
    const email = (body.email ?? '').trim().toLowerCase();
    const password = body.password ?? '';

    const demo = DEMO_LOGINS[email];
    let account: (typeof db.accounts)[number] | undefined;

    if (demo) {
      if (demo.password !== password) {
        return HttpResponse.json({ message: 'Identifiants incorrects.' }, { status: 401 });
      }
      account =
        db.accounts.find((a) => a.email.toLowerCase() === demo.accountEmail) ??
        db.accounts.find(
          (a) => a.user.role === demo.role && !a.email.startsWith('anonymized_')
        );
    } else {
      // Comptes créés via l'inscription (le mock ne stocke pas leur mot de passe)
      account = db.accounts.find(
        (a) => a.email.toLowerCase() === email && !a.email.startsWith('anonymized_')
      );
    }

    if (!account) {
      return HttpResponse.json({ message: 'Identifiants incorrects.' }, { status: 401 });
    }

    db.activeUserId = account.user.id;
    return HttpResponse.json({
      access_token: `mock-jwt-${account.user.id}`,
      token: `mock-jwt-${account.user.id}`,
      user: sanitizePublicUser(account.user),
    });
  }),

  http.post('*/api/v1/auth/register', async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as {
      pseudonym?: string;
      email?: string;
      role?: UserRole;
    };
    const db = getMockDb();
    const role: UserRole =
      body.role === 'intervenant' || body.role === 'responsable' || body.role === 'admin'
        ? body.role
        : 'client';
    const newId = nextMockId();
    const user: PublicUser = {
      id: newId,
      pseudonym: body.pseudonym?.trim() || `Membre ${newId}`,
      role,
      verification_status: role === 'intervenant' ? 'pending' : 'approved',
      rating_average: 5.0,
      rating_count: 0,
      completed_missions_count: 0,
      is_restricted: false,
      id_document_uploaded: false,
    };
    db.accounts.push({ user, email: body.email?.trim() || `user${newId}@relais.tg` });
    db.pendingAuthEmail = body.email?.trim() || null;
    db.activeUserId = user.id;

    return HttpResponse.json(
      {
        message: 'OTP envoyé (code démo : 123456).',
        access_token: `mock-jwt-${user.id}`,
        user: sanitizePublicUser(user),
      },
      { status: 201 }
    );
  }),

  http.post('*/api/v1/auth/verify-otp', async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { code?: string; email?: string };
    const code = (body.code ?? '').trim();
    if (code !== '123456') {
      return HttpResponse.json(
        { message: 'Code OTP invalide. Utilisez 123456 en environnement simulé.' },
        { status: 422 }
      );
    }
    const db = getMockDb();
    const email = (body.email ?? '').trim().toLowerCase();
    let user: PublicUser | null = null;

    if (email) {
      // Connexion par OTP : on retrouve le compte grâce à l'e-mail saisi
      const demo = DEMO_LOGINS[email];
      const targetEmail = demo?.accountEmail ?? email;
      const account =
        db.accounts.find(
          (a) => a.email.toLowerCase() === targetEmail && !a.email.startsWith('anonymized_')
        ) ??
        (demo
          ? db.accounts.find(
            (a) => a.user.role === demo.role && !a.email.startsWith('anonymized_')
          )
          : undefined);
      user = account?.user ?? null;
      if (!user) {
        return HttpResponse.json(
          { message: 'Aucun compte trouvé pour cet e-mail.' },
          { status: 401 }
        );
      }
    } else {
      // Inscription : le compte venant d'être créé est déjà le compte actif
      user = getActiveUser();
      if (!user) {
        return HttpResponse.json(
          { message: 'Saisissez votre e-mail pour recevoir un code.' },
          { status: 401 }
        );
      }
    }

    db.activeUserId = user.id;
    return HttpResponse.json({
      verified: true,
      access_token: `mock-jwt-${user.id}`,
      user: sanitizePublicUser(user),
    });
  }),

  http.post('*/api/v1/auth/kyc', async () => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    user.id_document_uploaded = true;
    if (user.role === 'intervenant' && user.verification_status === 'rejected') {
      user.verification_status = 'pending';
    }
    return HttpResponse.json({
      message: 'Pièce déposée sans métadonnées EXIF. En attente de validation.',
      user: sanitizePublicUser(user),
    });
  }),

  http.get('*/api/v1/auth/me', () => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    return HttpResponse.json({ user: sanitizePublicUser(user) });
  }),

  http.post('*/api/v1/auth/logout', () => {
    getMockDb().activeUserId = null;
    return HttpResponse.json({ message: 'Déconnecté.' });
  }),

  http.post('*/api/v1/auth/password', async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as {
      current_password?: string;
      new_password?: string;
    };
    if (!body.current_password || body.current_password.length < 6) {
      return HttpResponse.json(
        { message: 'Le mot de passe actuel est requis (6 caractères minimum).' },
        { status: 422 }
      );
    }
    if (!body.new_password || body.new_password.length < 8) {
      return HttpResponse.json(
        { message: 'Le nouveau mot de passe doit contenir au moins 8 caractères.' },
        { status: 422 }
      );
    }
    return HttpResponse.json({ message: 'Mot de passe mis à jour avec succès.' });
  }),

  http.get('*/api/v1/me/privacy/export', () => {
    const db = getMockDb();
    const user = requireUser() ?? db.accounts[0]?.user;
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    return HttpResponse.json({
      exported_at: new Date().toISOString(),
      law_reference: 'Loi n° 2019-014 (protection des données personnelles)',
      profile: sanitizePublicUser(user),
      requests: db.requests.filter((r) => r.client.id === user.id),
      missions: db.missions.filter((m) => m.client.id === user.id || m.intervenant.id === user.id),
      payments: db.payments,
      notifications: db.notifications,
    });
  }),

  http.post('*/api/v1/me/privacy/anonymize', () => {
    const db = getMockDb();
    const user = requireUser() ?? db.accounts[0]?.user;
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    user.pseudonym = `Anonyme-${user.id}`;
    user.verification_status = 'rejected';
    user.id_document_uploaded = false;
    const record = db.accounts.find((a) => a.user.id === user.id);
    if (record) {
      record.email = `anonymized_${user.id}_${Date.now()}@deleted.local`;
    }
    db.activeUserId = null;
    void persistMockDb();
    return HttpResponse.json({ message: 'Compte anonymisé conformément à votre demande.' });
  }),

  // ======================== REQUESTS ========================
  http.get('*/api/v1/requests', ({ request }) => {
    const url = new URL(request.url);
    const scope = url.searchParams.get('scope');
    const user = requireUser();
    const db = getMockDb();

    let items = [...db.requests];
    if (scope === 'mine' && user) {
      items = items.filter((r) => r.client.id === user.id);
    } else if (scope === 'available') {
      items = items.filter((r) => r.status === 'published');
    }

    return HttpResponse.json({
      data: items.map((r) => ({
        ...r,
        private_location:
          user && (r.client.id === user.id || r.status === 'assigned') ? r.private_location : null,
      })),
    });
  }),

  http.get('*/api/v1/requests/:id', ({ params }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const viewer = getActiveUser();
    const found = db.requests.find((r) => r.id === id);
    if (!found) {
      return HttpResponse.json({ message: 'Demande introuvable' }, { status: 404 });
    }
    const isOwner = Boolean(viewer && found.client.id === viewer.id);
    const isAdmin = viewer?.role === 'admin';
    const isAssignedProvider = Boolean(
      viewer &&
        found.mission_id &&
        db.missions.some((m) => m.id === found.mission_id && m.intervenant.id === viewer.id)
    );
    const sanitized = {
      ...found,
      private_location: isOwner || isAdmin || isAssignedProvider ? found.private_location : null,
      offers: isOwner || isAdmin ? found.offers : undefined,
    };
    return HttpResponse.json({ data: sanitized });
  }),

  http.post('*/api/v1/requests', async ({ request }) => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });

    const body = (await request.json().catch(() => ({}))) as {
      type?: RequestType;
      title?: string;
      description?: string;
      public_zone?: string;
      private_location?: string;
      budget_max_xof?: number;
      deadline_at?: string;
      details?: Record<string, unknown>;
      photos?: string[];
    };

    const inspection = inspectMessageLocally(`${body.title ?? ''} ${body.description ?? ''}`);
    if (inspection.action !== 'allowed') {
      return HttpResponse.json(
        {
          message:
            'Contact masqué : aucun numéro, lien ou e-mail ne peut figurer dans une annonce.',
          reason: inspection.reason,
        },
        { status: 422 }
      );
    }

    const db = getMockDb();
    const id = nextMockId();
    const created = {
      id,
      reference: `#REQ-${id}`,
      type: body.type ?? 'course',
      title: body.title?.trim() || 'Nouvelle demande',
      description: body.description?.trim() || '',
      public_zone: body.public_zone?.trim() || 'Lomé',
      private_location: body.private_location?.trim() || 'Adresse confidentielle',
      budget_max_xof: Number(body.budget_max_xof) || 25000,
      deadline_at: body.deadline_at || new Date(Date.now() + 86400000 * 3).toISOString(),
      details: body.details ?? {},
      photos: body.photos ?? [],
      status: 'published' as const,
      client: sanitizePublicUser(user),
      offers_count: 0,
      offers: [],
      mission_id: null,
      created_at: new Date().toISOString(),
    };
    db.requests.unshift(created);
    return HttpResponse.json({ data: created }, { status: 201 });
  }),

  http.patch('*/api/v1/requests/:id', async ({ params, request }) => {
    const id = Number(params.id);
    const body = (await request.json().catch(() => ({}))) as {
      status?: 'published' | 'cancelled';
      title?: string;
      budget_max_xof?: number;
    };
    const db = getMockDb();
    const reqItem = db.requests.find((r) => r.id === id);
    if (!reqItem) return HttpResponse.json({ message: 'Demande introuvable' }, { status: 404 });
    if (body.status === 'cancelled') reqItem.status = 'cancelled';
    if (body.title) reqItem.title = body.title;
    if (body.budget_max_xof) reqItem.budget_max_xof = Number(body.budget_max_xof);
    return HttpResponse.json({ data: reqItem });
  }),

  // ======================== OFFERS ========================
  http.get('*/api/v1/offers', () => {
    const user = requireUser();
    const db = getMockDb();
    const allOffers: Array<
      OfferItem & {
        request_title: string;
        public_zone: string;
        mission_id?: number | null;
        budget_max_xof?: number;
      }
    > = [];
    for (const req of db.requests) {
      for (const offer of req.offers ?? []) {
        if (
          !user ||
          user.role === 'admin' ||
          user.role === 'client' ||
          offer.intervenant.id === user.id
        ) {
          const mission = db.missions.find(
            (m) => m.request.id === req.id && m.intervenant.id === offer.intervenant.id
          );
          allOffers.push({
            ...offer,
            request_title: req.title,
            public_zone: req.public_zone,
            mission_id: req.mission_id ?? mission?.id ?? null,
            budget_max_xof: req.budget_max_xof,
          });
        }
      }
    }
    return HttpResponse.json({ data: allOffers });
  }),

  http.post('*/api/v1/requests/:id/offers', async ({ params, request }) => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    if (user.role !== 'intervenant' && user.role !== 'admin') {
      return HttpResponse.json(
        { message: 'Seuls les intervenants peuvent soumettre des offres.' },
        { status: 403 }
      );
    }
    if (user.is_restricted) {
      return HttpResponse.json(
        { message: 'Compte restreint : vous ne pouvez pas soumettre d’offre actuellement.' },
        { status: 403 }
      );
    }
    if (user.role === 'intervenant' && user.verification_status !== 'approved') {
      return HttpResponse.json(
        {
          message:
            'Votre dossier intervenant doit être validé par un administrateur avant de soumettre des offres.',
        },
        { status: 403 }
      );
    }

    const reqId = Number(params.id);
    const db = getMockDb();
    const reqItem = db.requests.find((r) => r.id === reqId);
    if (!reqItem) return HttpResponse.json({ message: 'Demande introuvable' }, { status: 404 });

    const body = (await request.json().catch(() => ({}))) as {
      amount_xof?: number;
      estimated_delay_hours?: number;
      proposal_note?: string;
    };
    const inspection = inspectMessageLocally(body.proposal_note ?? '');
    if (inspection.action !== 'allowed') {
      return HttpResponse.json(
        { message: inspection.reason ?? 'Contact masqué interdit dans la proposition.' },
        { status: 422 }
      );
    }

    const existing = reqItem.offers?.find((o) => o.intervenant.id === user.id);
    if (existing) {
      existing.amount_xof = Number(body.amount_xof) || existing.amount_xof;
      existing.estimated_delay_hours =
        Number(body.estimated_delay_hours) || existing.estimated_delay_hours;
      existing.proposal_note = body.proposal_note?.trim() ?? existing.proposal_note;
      return HttpResponse.json({ data: existing });
    }

    const offer: OfferItem = {
      id: nextMockId(),
      request_id: reqId,
      amount_xof: Number(body.amount_xof) || reqItem.budget_max_xof,
      estimated_delay_hours: Number(body.estimated_delay_hours) || 4,
      proposal_note: body.proposal_note?.trim() || null,
      status: 'pending',
      created_at: new Date().toISOString(),
      intervenant: sanitizePublicUser(user),
    };
    reqItem.offers = reqItem.offers ?? [];
    reqItem.offers.unshift(offer);
    reqItem.offers_count = reqItem.offers.length;
    return HttpResponse.json({ data: offer }, { status: 201 });
  }),

  http.patch('*/api/v1/offers/:offerId', async ({ params, request }) => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    if (user.is_restricted) {
      return HttpResponse.json(
        { message: 'Compte restreint : vous ne pouvez pas modifier d’offre actuellement.' },
        { status: 403 }
      );
    }
    const offerId = Number(params.offerId);
    const db = getMockDb();

    let targetReq: (typeof db.requests)[number] | null = null;
    let targetOffer: OfferItem | null = null;
    for (const r of db.requests) {
      const match = r.offers?.find((o) => o.id === offerId);
      if (match) {
        targetReq = r;
        targetOffer = match;
        break;
      }
    }
    if (!targetReq || !targetOffer) {
      return HttpResponse.json({ message: 'Offre introuvable' }, { status: 404 });
    }
    if (targetOffer.intervenant.id !== user.id && user.role !== 'admin') {
      return HttpResponse.json({ message: 'Accès refusé.' }, { status: 403 });
    }
    if (targetOffer.status !== 'pending' || targetReq.status !== 'published') {
      return HttpResponse.json({ message: 'Cette offre ne peut plus être modifiée.' }, { status: 409 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      amount_xof?: number;
      estimated_delay_hours?: number;
      proposal_note?: string;
    };
    const inspection = inspectMessageLocally(body.proposal_note ?? '');
    if (inspection.action !== 'allowed') {
      return HttpResponse.json(
        { message: inspection.reason ?? 'Contact masqué interdit dans la proposition.' },
        { status: 422 }
      );
    }

    targetOffer.amount_xof = Number(body.amount_xof) || targetOffer.amount_xof;
    targetOffer.estimated_delay_hours =
      Number(body.estimated_delay_hours) || targetOffer.estimated_delay_hours;
    targetOffer.proposal_note = body.proposal_note?.trim() ?? targetOffer.proposal_note;
    return HttpResponse.json({ data: targetOffer });
  }),

  http.post('*/api/v1/offers/:offerId/accept', ({ params }) => {
    const offerId = Number(params.offerId);
    const db = getMockDb();
    let targetReq = null as (typeof db.requests)[number] | null;
    let targetOffer = null as OfferItem | null;

    for (const r of db.requests) {
      const match = r.offers?.find((o) => o.id === offerId);
      if (match) {
        targetReq = r;
        targetOffer = match;
        break;
      }
    }

    if (!targetReq || !targetOffer) {
      return HttpResponse.json({ message: 'Offre introuvable' }, { status: 404 });
    }

    targetOffer.status = 'accepted';
    for (const other of targetReq.offers ?? []) {
      if (other.id !== targetOffer.id) other.status = 'rejected';
    }
    targetReq.status = 'assigned';

    const missionId = nextMockId();
    targetReq.mission_id = missionId;

    const existingCodes = new Set(
      db.missions.map((m) => m.delivery_code_preview).filter((c): c is string => Boolean(c))
    );
    const deliveryCode = generateUniqueDeliveryCode(existingCodes);
    const milestones: MilestoneItem[] =
      targetReq.type === 'construction'
        ? [
          {
            id: nextMockId(),
            title: 'Jalon 1 · Approvisionnement',
            sequence_order: 1,
            amount_xof: Math.round(targetOffer.amount_xof * 0.4),
            status: 'funded',
            proof_urls: [],
          },
          {
            id: nextMockId(),
            title: 'Jalon 2 · Réalisation',
            sequence_order: 2,
            amount_xof: Math.round(targetOffer.amount_xof * 0.6),
            status: 'pending',
            proof_urls: [],
          },
        ]
        : [];

    const viewer = getActiveUser();
    const clientActor =
      viewer && viewer.role === 'client' ? sanitizePublicUser(viewer) : targetReq.client;

    const mission: MissionItem = {
      id: missionId,
      reference: `#${missionId}`,
      status: 'assigned',
      progress_percent: 25,
      current_zone: targetReq.public_zone,
      delivery_code_preview: deliveryCode,
      client: clientActor,
      intervenant: targetOffer.intervenant,
      request: {
        id: targetReq.id,
        reference: targetReq.reference,
        type: targetReq.type,
        title: targetReq.title,
        public_zone: targetReq.public_zone,
        private_location: targetReq.private_location,
        budget_max_xof: targetReq.budget_max_xof,
      },
      amount_xof: targetOffer.amount_xof,
      steps: [
        {
          id: nextMockId(),
          step_status: 'assigned',
          comment: `Offre de ${targetOffer.intervenant.pseudonym} acceptée.`,
          actor: clientActor,
          created_at: new Date().toISOString(),
        },
      ],
      milestones,
      review: null,
    };

    db.missions.unshift(mission);

    const quote = computeEscrowQuote(targetOffer.amount_xof, db.settings.commission_percent);
    const payment: PaymentItem = {
      id: nextMockId(),
      mission_id: missionId,
      mission_reference: mission.reference,
      mission_title: targetReq.title,
      client_pseudonym: mission.client.pseudonym,
      intervenant_pseudonym: mission.intervenant.pseudonym,
      amount_xof: quote.subtotalXof,
      fee_xof: quote.feeXof,
      total_xof: quote.totalXof,
      exchange_rate_note: quote.rateNote,
      method: 'mobile_money',
      state: 'escrowed',
      payout_reference: null,
      created_at: new Date().toISOString(),
    };
    db.payments.unshift(payment);
    db.ledger.unshift({
      id: nextMockId(),
      payment_id: payment.id,
      mission_reference: mission.reference,
      from_state: 'awaiting_funds',
      to_state: 'escrowed',
      event_type: 'offer.accepted_escrow',
      amount_xof: quote.totalXof,
      external_event_id: `evt_offer_${offerId}`,
      direction: 'credit',
      created_at: new Date().toISOString(),
    });

    pushMockNotification(
      `Offre acceptée · ${mission.reference}`,
      `${targetOffer.intervenant.pseudonym} a été assigné(e) pour ${targetOffer.amount_xof.toLocaleString('fr-FR')} FCFA (séquestre actif).`,
      'offer',
      `/missions/${mission.id}`
    );

    return HttpResponse.json(
      { mission: sanitizeMissionForViewer(mission, getActiveUser()), payment },
      { status: 201 }
    );
  }),

  // ======================== MISSIONS & MILESTONES ========================
  http.get('*/api/v1/missions', () => {
    const db = getMockDb();
    const viewer = getActiveUser();
    const visible =
      viewer?.role === 'intervenant'
        ? db.missions.filter((m) => m.intervenant.id === viewer.id)
        : db.missions;
    return HttpResponse.json({
      data: visible.map((m) => sanitizeMissionForViewer(m, viewer)),
    });
  }),

  http.get('*/api/v1/missions/:id', ({ params }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const viewer = getActiveUser();
    const mission = db.missions.find((m) => m.id === id);
    if (!mission) return HttpResponse.json({ message: 'Mission introuvable' }, { status: 404 });
    if (viewer?.role === 'intervenant' && mission.intervenant.id !== viewer.id) {
      return HttpResponse.json({ message: 'Mission introuvable' }, { status: 404 });
    }
    return HttpResponse.json({ data: sanitizeMissionForViewer(mission, viewer) });
  }),

  http.post('*/api/v1/missions/:id/steps', async ({ params, request }) => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    const id = Number(params.id);
    const db = getMockDb();
    const mission = db.missions.find((m) => m.id === id);
    if (!mission) return HttpResponse.json({ message: 'Mission introuvable' }, { status: 404 });

    const body = (await request.json().catch(() => ({}))) as {
      step_status?: MissionItem['status'];
      comment?: string;
      proof_url?: string;
      current_zone?: string;
    };

    const nextStatus = body.step_status ?? 'in_progress';
    const progressMap: Record<MissionItem['status'], number> = {
      published: 15,
      assigned: 30,
      in_progress: 50,
      proof_submitted: 65,
      en_route: 75,
      delivered: 90,
      confirmed: 100,
      cancelled: 0,
    };

    mission.status = nextStatus;
    mission.progress_percent = progressMap[nextStatus] ?? mission.progress_percent;
    if (body.current_zone) mission.current_zone = body.current_zone;

    mission.steps.push({
      id: nextMockId(),
      step_status: nextStatus,
      comment: body.comment?.trim() || null,
      proof_url: body.proof_url ?? null,
      proof_label: body.proof_url ? 'Preuve horodatée · sans EXIF' : null,
      actor: sanitizePublicUser(user),
      created_at: new Date().toISOString(),
    });

    return HttpResponse.json({ data: sanitizeMissionForViewer(mission, user) });
  }),

  http.post('*/api/v1/missions/:id/confirm-delivery', async ({ params, request }) => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    const id = Number(params.id);
    const db = getMockDb();
    const mission = db.missions.find((m) => m.id === id);
    if (!mission) return HttpResponse.json({ message: 'Mission introuvable' }, { status: 404 });

    if (mission.status === 'confirmed' || !mission.delivery_code_preview) {
      return HttpResponse.json(
        { message: 'Ce code de remise à usage unique a déjà été utilisé.' },
        { status: 409 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as { delivery_code?: string };
    const code = (body.delivery_code ?? '').trim();
    if (!/^\d{6}$/.test(code) || code !== mission.delivery_code_preview) {
      return HttpResponse.json(
        { message: 'Code de remise incorrect. Vérifiez le code communiqué par le client.' },
        { status: 422 }
      );
    }

    mission.status = 'confirmed';
    mission.progress_percent = 100;
    mission.delivery_code_preview = null;
    mission.steps.push({
      id: nextMockId(),
      step_status: 'confirmed',
      comment: 'Livraison validée par code à usage unique.',
      actor: sanitizePublicUser(user),
      created_at: new Date().toISOString(),
    });

    const pay = db.payments.find((p) => p.mission_id === id);
    if (pay) {
      const from = pay.state;
      pay.state = 'closed';
      pay.payout_reference = `PAYOUT-${id}`;
      pay.closed_at = new Date().toISOString();
      db.ledger.unshift({
        id: nextMockId(),
        payment_id: pay.id,
        mission_reference: mission.reference,
        from_state: from,
        to_state: 'closed',
        event_type: 'delivery.confirmed_release',
        amount_xof: pay.amount_xof,
        external_event_id: `evt_rel_${id}`,
        direction: 'debit',
        created_at: new Date().toISOString(),
      });
    }

    return HttpResponse.json({ data: sanitizeMissionForViewer(mission, user) });
  }),

  http.post('*/api/v1/missions/:id/review', async ({ params, request }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const mission = db.missions.find((m) => m.id === id);
    if (!mission) return HttpResponse.json({ message: 'Mission introuvable' }, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as { rating?: number; comment?: string };
    mission.review = {
      rating: Number(body.rating) || 5,
      comment: body.comment?.trim() || null,
    };
    return HttpResponse.json({ data: mission });
  }),

  http.post(
    '*/api/v1/missions/:id/milestones/:milestoneId/validate',
    async ({ params, request }) => {
      const id = Number(params.id);
      const milestoneId = Number(params.milestoneId);
      const body = (await request.json().catch(() => ({}))) as {
        action?: 'validate' | 'correction' | 'complete';
      };
      const db = getMockDb();
      const mission = db.missions.find((m) => m.id === id);
      if (!mission) return HttpResponse.json({ message: 'Mission introuvable' }, { status: 404 });
      const milestone = mission.milestones.find((ms) => ms.id === milestoneId);
      if (!milestone) return HttpResponse.json({ message: 'Jalon introuvable' }, { status: 404 });

      milestone.status =
        body.action === 'complete'
          ? 'completed'
          : body.action === 'correction'
            ? 'correction_requested'
            : 'paid';
      return HttpResponse.json({ data: sanitizeMissionForViewer(mission, getActiveUser()) });
    }
  ),

  // ======================== MESSAGING & LIVEKIT ========================
  http.get('*/api/v1/missions/:id/messages', ({ params }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const viewer = getActiveUser();
    const mission = db.missions.find((m) => m.id === id);
    if (viewer?.role === 'intervenant' && (!mission || mission.intervenant.id !== viewer.id)) {
      return HttpResponse.json({ message: 'Mission introuvable' }, { status: 404 });
    }
    return HttpResponse.json({ data: db.messagesByMission[id] ?? [] });
  }),

  http.post('*/api/v1/missions/:id/messages', async ({ params, request }) => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    const id = Number(params.id);
    const db = getMockDb();
    const mission = db.missions.find((m) => m.id === id);
    if (user.role === 'intervenant' && (!mission || mission.intervenant.id !== user.id)) {
      return HttpResponse.json({ message: 'Mission introuvable' }, { status: 404 });
    }
    const body = (await request.json().catch(() => ({}))) as {
      body?: string;
      attachment_url?: string | null;
    };

    const text = (body.body ?? '').trim();
    const inspection = inspectMessageLocally(text);

    if (inspection.action !== 'allowed') {
      db.contactAlerts.unshift({
        id: nextMockId(),
        user_id: user.id,
        user_pseudonym: user.pseudonym,
        mission_reference: `#${id}`,
        category: inspection.category ?? 'bypass',
        excerpt: '[contenu bloqué par modération automatique]',
        score: inspection.score,
        alert_status: 'open',
        created_at: new Date().toISOString(),
      });

      const blockedMsg = {
        id: nextMockId(),
        mission_id: id,
        body_filtered: inspection.filtered,
        moderation_action: 'masked' as const,
        moderation_reason:
          inspection.reason ?? 'Contact masqué : l’échange de coordonnées est interdit.',
        risk_score: inspection.score,
        attachment_url: body.attachment_url ?? null,
        sender: sanitizePublicUser(user),
        status: 'sent' as const,
        created_at: new Date().toISOString(),
      };
      db.messagesByMission[id] = [...(db.messagesByMission[id] ?? []), blockedMsg];
      const missionRef = db.missions.find((m) => m.id === id)?.reference ?? `#${id}`;
      db.messageBackups.unshift({
        id: nextMockId(),
        message_id: blockedMsg.id,
        mission_id: id,
        mission_reference: missionRef,
        event_type: 'created',
        original_body: blockedMsg.body_filtered,
        raw_body: text,
        attachment_url: blockedMsg.attachment_url,
        moderation_action: blockedMsg.moderation_action,
        sender: blockedMsg.sender,
        actor_pseudonym: user.pseudonym,
        created_at: blockedMsg.created_at,
      });
      pushMockNotification(
        `Alerte modération · #${id}`,
        'Tentative d’échange de coordonnées détectée et masquée.',
        'moderation',
        '/moderation'
      );
      return HttpResponse.json({ data: blockedMsg, moderated: true }, { status: 201 });
    }

    const msg = {
      id: nextMockId(),
      mission_id: id,
      body_filtered: text,
      moderation_action: 'allowed' as const,
      moderation_reason: null,
      risk_score: 0,
      attachment_url: body.attachment_url ?? null,
      sender: sanitizePublicUser(user),
      status: 'sent' as const,
      created_at: new Date().toISOString(),
    };
    db.messagesByMission[id] = [...(db.messagesByMission[id] ?? []), msg];
    const missionRef = db.missions.find((m) => m.id === id)?.reference ?? `#${id}`;
    db.messageBackups.unshift({
      id: nextMockId(),
      message_id: msg.id,
      mission_id: id,
      mission_reference: missionRef,
      event_type: 'created',
      original_body: msg.body_filtered,
      raw_body: text,
      attachment_url: msg.attachment_url,
      moderation_action: msg.moderation_action,
      sender: msg.sender,
      actor_pseudonym: user.pseudonym,
      created_at: msg.created_at,
    });
    pushMockNotification(`Nouveau message · #${id}`, text, 'message', `/messages/${id}`);
    return HttpResponse.json({ data: msg, moderated: false }, { status: 201 });
  }),

  http.patch('*/api/v1/missions/:id/messages/:messageId', async ({ params, request }) => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    const id = Number(params.id);
    const messageId = Number(params.messageId);
    const db = getMockDb();
    const msg = (db.messagesByMission[id] ?? []).find((m) => m.id === messageId);
    if (!msg) return HttpResponse.json({ message: 'Message introuvable' }, { status: 404 });
    if (msg.sender.id !== user.id) {
      return HttpResponse.json(
        { message: 'Vous ne pouvez modifier que vos propres messages.' },
        { status: 403 }
      );
    }
    if ((msg as { deleted_at?: string | null }).deleted_at) {
      return HttpResponse.json({ message: 'Ce message a été supprimé.' }, { status: 409 });
    }

    const body = (await request.json().catch(() => ({}))) as { body?: string };
    const text = (body.body ?? '').trim();
    if (!text) {
      return HttpResponse.json({ message: 'Le message ne peut pas être vide.' }, { status: 422 });
    }
    const inspection = inspectMessageLocally(text);
    if (inspection.action !== 'allowed') {
      return HttpResponse.json(
        {
          message:
            inspection.reason ?? 'Contact masqué : l’échange de coordonnées est interdit.',
        },
        { status: 422 }
      );
    }

    const missionRef = db.missions.find((m) => m.id === id)?.reference ?? `#${id}`;
    if (!db.messageBackups.some((b) => b.message_id === msg.id)) {
      db.messageBackups.unshift({
        id: nextMockId(),
        message_id: msg.id,
        mission_id: id,
        mission_reference: missionRef,
        event_type: 'created',
        original_body: msg.body_filtered,
        raw_body: msg.body_filtered,
        attachment_url: msg.attachment_url ?? null,
        moderation_action: msg.moderation_action,
        sender: msg.sender,
        actor_pseudonym: msg.sender.pseudonym,
        created_at: msg.created_at,
      });
    }
    msg.body_filtered = text;
    Object.assign(msg, { edited_at: new Date().toISOString() });
    db.messageBackups.unshift({
      id: nextMockId(),
      message_id: msg.id,
      mission_id: id,
      mission_reference: missionRef,
      event_type: 'edited',
      original_body: text,
      raw_body: text,
      attachment_url: msg.attachment_url ?? null,
      moderation_action: msg.moderation_action,
      sender: msg.sender,
      actor_pseudonym: user.pseudonym,
      created_at: new Date().toISOString(),
    });
    return HttpResponse.json({ data: msg });
  }),

  http.delete('*/api/v1/missions/:id/messages/:messageId', ({ params }) => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    const id = Number(params.id);
    const messageId = Number(params.messageId);
    const db = getMockDb();
    const msg = (db.messagesByMission[id] ?? []).find((m) => m.id === messageId);
    if (!msg) return HttpResponse.json({ message: 'Message introuvable' }, { status: 404 });
    if (msg.sender.id !== user.id) {
      return HttpResponse.json(
        { message: 'Vous ne pouvez supprimer que vos propres messages.' },
        { status: 403 }
      );
    }

    const missionRef = db.missions.find((m) => m.id === id)?.reference ?? `#${id}`;
    if (!db.messageBackups.some((b) => b.message_id === msg.id)) {
      db.messageBackups.unshift({
        id: nextMockId(),
        message_id: msg.id,
        mission_id: id,
        mission_reference: missionRef,
        event_type: 'created',
        original_body: msg.body_filtered,
        raw_body: msg.body_filtered,
        attachment_url: msg.attachment_url ?? null,
        moderation_action: msg.moderation_action,
        sender: msg.sender,
        actor_pseudonym: msg.sender.pseudonym,
        created_at: msg.created_at,
      });
    }
    db.messageBackups.unshift({
      id: nextMockId(),
      message_id: msg.id,
      mission_id: id,
      mission_reference: missionRef,
      event_type: 'deleted',
      original_body: msg.body_filtered,
      raw_body: msg.body_filtered,
      attachment_url: msg.attachment_url ?? null,
      moderation_action: msg.moderation_action,
      sender: msg.sender,
      actor_pseudonym: user.pseudonym,
      created_at: new Date().toISOString(),
    });
    msg.body_filtered = '';
    msg.attachment_url = null;
    Object.assign(msg, { deleted_at: new Date().toISOString() });
    return HttpResponse.json({ data: msg });
  }),

  http.get('*/api/v1/missions/:id/message-backups', ({ params }) => {
    const user = requireUser();
    if (!user) return HttpResponse.json({ message: 'Non authentifié' }, { status: 401 });
    const id = Number(params.id);
    const db = getMockDb();
    const mission = db.missions.find((m) => m.id === id);
    const isModerator = user.role === 'admin' || user.role === 'responsable';
    const isAssignedProvider = mission ? mission.intervenant.id === user.id : user.role === 'intervenant';
    if (!isModerator && !isAssignedProvider) {
      return HttpResponse.json({ message: 'Accès refusé.' }, { status: 403 });
    }
    const items = db.messageBackups
      .filter((b) => b.mission_id === id)
      .map((b) => ({ ...b, raw_body: isModerator ? b.raw_body : null }));
    return HttpResponse.json({ data: items });
  }),

  http.get('*/api/v1/admin/message-backups', () => {
    const user = requireUser();
    if (!user || (user.role !== 'admin' && user.role !== 'responsable')) {
      return HttpResponse.json({ message: 'Accès refusé.' }, { status: 403 });
    }
    return HttpResponse.json({ data: getMockDb().messageBackups });
  }),

  http.post('*/api/v1/missions/:id/peer-reply', ({ params }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const user = getActiveUser();
    const mission = db.missions.find((m) => m.id === id);
    if (!mission) {
      return HttpResponse.json({ data: null });
    }
    const existing = db.messagesByMission[id] ?? [];
    for (const m of existing) {
      m.status = 'read';
    }
    const peer = user?.role === 'intervenant' ? mission.client : mission.intervenant;
    const reply = {
      id: nextMockId(),
      mission_id: id,
      body_filtered:
        user?.role === 'intervenant'
          ? `Merci, c'est noté pour ${mission.reference}. Tenez-moi informé(e) de l'avancement.`
          : `Bien reçu sur ${mission.reference}, je traite votre demande et vous tiens informé(e) ici.`,
      moderation_action: 'allowed' as const,
      moderation_reason: null,
      risk_score: 0,
      attachment_url: null,
      sender: sanitizePublicUser(peer),
      status: 'read' as const,
      created_at: new Date().toISOString(),
    };
    db.messagesByMission[id] = [...existing, reply];
    pushMockNotification(
      `Réponse de ${peer.pseudonym} · ${mission.reference}`,
      reply.body_filtered,
      'message',
      `/messages/${id}`
    );
    return HttpResponse.json({ data: reply }, { status: 201 });
  }),

  http.post('*/api/v1/missions/:id/call-token', async ({ params, request }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const viewer = getActiveUser();
    const mission = db.missions.find((m) => m.id === id);
    if (viewer?.role === 'intervenant' && (!mission || mission.intervenant.id !== viewer.id)) {
      return HttpResponse.json({ message: 'Mission introuvable' }, { status: 404 });
    }
    const body = (await request.json().catch(() => ({}))) as { kind?: 'audio' | 'video' };
    return HttpResponse.json({
      ws_url: 'wss://mock.livekit.relais-diaspora.local',
      room_name: `mission-${id}`,
      token: `mock-livekit-${id}-${body.kind ?? 'audio'}`,
      kind: body.kind ?? 'audio',
    });
  }),

  // ======================== PAYMENTS ========================
  http.get('*/api/v1/payments', () => {
    const db = getMockDb();
    const viewer = getActiveUser();
    const list =
      viewer?.role === 'intervenant' && viewer.id !== 2
        ? db.payments.filter((p) => {
            const mission = db.missions.find((m) => m.id === p.mission_id);
            return mission?.intervenant.id === viewer.id;
          })
        : db.payments;
    const enriched = list.map((p) => {
      const mission = db.missions.find((m) => m.id === p.mission_id);
      return {
        ...p,
        client_pseudonym: p.client_pseudonym ?? mission?.client.pseudonym,
        intervenant_pseudonym: p.intervenant_pseudonym ?? mission?.intervenant.pseudonym,
      };
    });
    return HttpResponse.json({ data: enriched });
  }),

  http.post('*/api/v1/payments/:id/initiate', async ({ params, request }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const payment = db.payments.find((p) => p.id === id);
    if (!payment) return HttpResponse.json({ message: 'Paiement introuvable' }, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as {
      method?: 'mobile_money' | 'card';
    };
    payment.method = body.method ?? payment.method;
    payment.state = 'escrowed';
    db.ledger.unshift({
      id: nextMockId(),
      payment_id: payment.id,
      mission_reference: payment.mission_reference,
      from_state: 'awaiting_funds',
      to_state: 'escrowed',
      event_type: `psp.${payment.method}.simulated_capture`,
      amount_xof: payment.total_xof,
      external_event_id: `evt_sim_${nextMockId()}`,
      direction: 'credit',
      created_at: new Date().toISOString(),
    });
    return HttpResponse.json({ data: payment });
  }),

  http.post('*/api/v1/payments/:id/confirm-release', async ({ params, request }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const payment = db.payments.find((p) => p.id === id);
    if (!payment) return HttpResponse.json({ message: 'Paiement introuvable' }, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as { otp?: string };
    if ((body.otp ?? '').trim().length < 4) {
      return HttpResponse.json(
        { message: 'Veuillez saisir le code OTP de confirmation.' },
        { status: 422 }
      );
    }
    const prev = payment.state;
    payment.state = 'closed';
    payment.payout_reference = `PAYOUT-${payment.mission_id}`;
    payment.closed_at = new Date().toISOString();
    db.ledger.unshift({
      id: nextMockId(),
      payment_id: payment.id,
      mission_reference: payment.mission_reference,
      from_state: prev,
      to_state: 'closed',
      event_type: 'escrow.released_by_otp',
      amount_xof: payment.amount_xof,
      external_event_id: `evt_otp_${nextMockId()}`,
      direction: 'debit',
      created_at: new Date().toISOString(),
    });
    return HttpResponse.json({ data: payment });
  }),

  http.post('*/api/v1/payments/:id/confirm-receipt', ({ params }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const payment = db.payments.find((p) => p.id === id);
    if (!payment) return HttpResponse.json({ message: 'Paiement introuvable' }, { status: 404 });
    const prev = payment.state;
    payment.state = 'closed';
    payment.closed_at = new Date().toISOString();
    db.ledger.unshift({
      id: nextMockId(),
      payment_id: payment.id,
      mission_reference: payment.mission_reference,
      from_state: prev,
      to_state: 'closed',
      event_type: 'payout.provider_confirmed',
      amount_xof: payment.amount_xof,
      external_event_id: `evt_rec_${nextMockId()}`,
      direction: 'debit',
      created_at: new Date().toISOString(),
    });
    return HttpResponse.json({ data: payment });
  }),

  // ======================== MODERATION & DISPUTES ========================
  http.get('*/api/v1/moderation/disputes', () => {
    const db = getMockDb();
    const timeoutHours = db.settings.dispute_timeout_hours ?? 72;
    return HttpResponse.json({
      data: db.disputes.map((d) => ({ ...d, timeout_hours: d.timeout_hours ?? timeoutHours })),
    });
  }),

  http.post('*/api/v1/moderation/disputes', async ({ request }) => {
    const user = requireUser();
    const db = getMockDb();
    const body = (await request.json().catch(() => ({}))) as {
      payment_id?: number;
      mission_id?: number;
      reason?: string;
      evidence_urls?: string[];
    };
    const payment =
      db.payments.find((p) => p.id === Number(body.payment_id)) ??
      db.payments.find((p) => p.mission_id === Number(body.mission_id));
    if (!payment)
      return HttpResponse.json({ message: 'Paiement associé introuvable' }, { status: 404 });

    const prev = payment.state;
    payment.state = 'disputed';
    const dispute = {
      id: nextMockId(),
      payment_id: payment.id,
      mission_id: payment.mission_id,
      mission_reference: payment.mission_reference,
      amount_xof: payment.amount_xof,
      origin_state: prev,
      reason: body.reason?.trim() || 'Litige ouvert par un participant.',
      evidence_urls: body.evidence_urls ?? [],
      timeline_notes: [
        `Ouvert par ${user?.pseudonym ?? 'Participant'} : ${body.reason?.trim() || 'Litige ouvert'}.`,
      ],
      status: 'open' as const,
      over_72h: false,
    };
    db.disputes.unshift(dispute);
    db.ledger.unshift({
      id: nextMockId(),
      payment_id: payment.id,
      mission_reference: payment.mission_reference,
      from_state: prev,
      to_state: 'disputed',
      event_type: 'dispute.opened',
      amount_xof: payment.amount_xof,
      external_event_id: null,
      direction: 'ignored',
      created_at: new Date().toISOString(),
    });
    return HttpResponse.json({ data: dispute }, { status: 201 });
  }),

  http.post('*/api/v1/moderation/disputes/:id/evidence', async ({ params, request }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const dispute = db.disputes.find((d) => d.id === id);
    if (!dispute) return HttpResponse.json({ message: 'Litige introuvable' }, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as {
      note?: string;
      evidence_url?: string;
    };
    const isResolved = dispute.status === 'resolved';
    if (body.evidence_url) {
      dispute.evidence_urls.push(body.evidence_url);
      if (isResolved && !body.note) {
        dispute.timeline_notes.push('[Post-résolution] Pièce justificative archivée.');
      }
    }
    if (body.note) {
      dispute.timeline_notes.push(isResolved ? `[Post-résolution] ${body.note}` : body.note);
    }
    return HttpResponse.json({ data: dispute });
  }),

  http.patch('*/api/v1/moderation/disputes/:id/evidence/:index', async ({ params, request }) => {
    const id = Number(params.id);
    const index = Number(params.index);
    const db = getMockDb();
    const dispute = db.disputes.find((d) => d.id === id);
    if (!dispute) return HttpResponse.json({ message: 'Litige introuvable' }, { status: 404 });
    if (dispute.status === 'resolved') {
      return HttpResponse.json(
        { message: 'Impossible de modifier une preuve sur un litige résolu (intégrité d’audit).' },
        { status: 409 }
      );
    }
    if (Number.isNaN(index) || index < 0 || index >= dispute.evidence_urls.length) {
      return HttpResponse.json({ message: 'Photo preuve introuvable' }, { status: 404 });
    }
    const body = (await request.json().catch(() => ({}))) as { evidence_url?: string };
    if (body.evidence_url) {
      dispute.evidence_urls[index] = body.evidence_url;
    }
    return HttpResponse.json({ data: dispute });
  }),

  http.delete('*/api/v1/moderation/disputes/:id/evidence/:index', ({ params }) => {
    const id = Number(params.id);
    const index = Number(params.index);
    const db = getMockDb();
    const dispute = db.disputes.find((d) => d.id === id);
    if (!dispute) return HttpResponse.json({ message: 'Litige introuvable' }, { status: 404 });
    if (dispute.status === 'resolved') {
      return HttpResponse.json(
        {
          message: 'Impossible de supprimer une preuve sur un litige résolu (intégrité d’audit).',
        },
        { status: 409 }
      );
    }
    if (Number.isNaN(index) || index < 0 || index >= dispute.evidence_urls.length) {
      return HttpResponse.json({ message: 'Photo preuve introuvable' }, { status: 404 });
    }
    dispute.evidence_urls.splice(index, 1);
    return HttpResponse.json({ data: dispute });
  }),

  http.post('*/api/v1/moderation/disputes/:id/resolve', async ({ params, request }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const dispute = db.disputes.find((d) => d.id === id);
    if (!dispute) return HttpResponse.json({ message: 'Litige introuvable' }, { status: 404 });
    if (dispute.status === 'resolved') {
      return HttpResponse.json({ message: 'Ce litige a déjà été résolu.' }, { status: 409 });
    }
    const body = (await request.json().catch(() => ({}))) as {
      decision?: 'release_to_intervenant' | 'refund_to_client';
      decision_note?: string;
    };
    dispute.status = 'resolved';
    dispute.decision = body.decision ?? 'refund_to_client';
    dispute.decision_note = body.decision_note?.trim() || 'Décision enregistrée par la modération.';
    dispute.timeline_notes.push(`Décision : ${dispute.decision} — ${dispute.decision_note}`);

    const payment = db.payments.find((p) => p.id === dispute.payment_id);
    if (payment) {
      const nextState = dispute.decision === 'release_to_intervenant' ? 'closed' : 'refunded';
      db.ledger.unshift({
        id: nextMockId(),
        payment_id: payment.id,
        mission_reference: payment.mission_reference,
        from_state: payment.state,
        to_state: nextState,
        event_type: `dispute.${dispute.decision}`,
        amount_xof: payment.amount_xof,
        external_event_id: `evt_disp_${id}`,
        direction: 'debit',
        created_at: new Date().toISOString(),
      });
      payment.state = nextState;
    }

    return HttpResponse.json({ data: dispute });
  }),

  http.get('*/api/v1/moderation/alerts', () => {
    return HttpResponse.json({ data: getMockDb().contactAlerts });
  }),

  http.post('*/api/v1/moderation/alerts/:id/action', async ({ params, request }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const alert = db.contactAlerts.find((a) => a.id === id);
    if (!alert) return HttpResponse.json({ message: 'Alerte introuvable' }, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as {
      action?: 'open' | 'warned' | 'dismissed' | 'restricted';
    };
    const nextStatus = body.action ?? 'warned';
    alert.alert_status = nextStatus;
    if (nextStatus === 'restricted') {
      const acc = db.accounts.find((a) => a.user.id === alert.user_id);
      if (acc) {
        acc.user.is_restricted = true;
        acc.user.verification_status = 'restricted';
      }
    } else {
      const stillRestricted = db.contactAlerts.some(
        (a) => a.id !== alert.id && a.user_id === alert.user_id && a.alert_status === 'restricted'
      );
      if (!stillRestricted) {
        const acc = db.accounts.find((a) => a.user.id === alert.user_id);
        if (acc && acc.user.is_restricted) {
          acc.user.is_restricted = false;
          acc.user.verification_status = acc.user.role === 'intervenant' ? 'approved' : 'approved';
        }
      }
    }
    return HttpResponse.json({ data: alert });
  }),

  // ======================== ADMIN ========================
  http.get('*/api/v1/admin/overview', () => {
    const db = getMockDb();
    return HttpResponse.json({
      kpis: {
        open_alerts: db.contactAlerts.filter((a) => a.alert_status === 'open').length,
        open_disputes: db.disputes.filter((d) => d.status === 'open').length,
        pending_providers: db.accounts.filter(
          (a) => a.user.role === 'intervenant' && a.user.verification_status === 'pending'
        ).length,
        restricted_users: db.accounts.filter((a) => a.user.is_restricted).length,
      },
      detections_7d: [2, 4, 1, 5, 3, 2, 4],
    });
  }),

  http.get('*/api/v1/admin/users', () => {
    const db = getMockDb();
    return HttpResponse.json({
      data: db.accounts.map((a) => sanitizePublicUser(a.user)),
    });
  }),

  http.patch('*/api/v1/admin/users/:id', async ({ params, request }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const acc = db.accounts.find((a) => a.user.id === id);
    if (!acc) return HttpResponse.json({ message: 'Utilisateur introuvable' }, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as {
      role?: UserRole;
      verification_status?: PublicUser['verification_status'];
      is_restricted?: boolean;
    };
    const activeUser = getActiveUser();
    if (activeUser && activeUser.id === id) {
      const wantsRestrict = body.is_restricted === true || body.verification_status === 'restricted';
      const wantsDemote = Boolean(body.role && body.role !== 'admin');
      if (wantsRestrict || wantsDemote) {
        return HttpResponse.json(
          { message: 'Impossible de restreindre ou rétrograder votre propre compte administrateur.' },
          { status: 422 }
        );
      }
    }
    const previousRole = acc.user.role;
    if (body.role) {
      acc.user.role = body.role;
      if (body.role !== 'intervenant' && !acc.user.is_restricted && !body.verification_status) {
        acc.user.verification_status = 'approved';
      } else if (
        body.role === 'intervenant' &&
        previousRole !== 'intervenant' &&
        !acc.user.is_restricted &&
        !body.verification_status
      ) {
        acc.user.verification_status = 'pending';
      }
    }
    if (body.verification_status) {
      if (body.verification_status === 'restricted') {
        acc.user.is_restricted = true;
        acc.user.verification_status = 'restricted';
      } else {
        acc.user.is_restricted = false;
        acc.user.verification_status =
          acc.user.role === 'intervenant' ? body.verification_status : 'approved';
      }
    }
    if (typeof body.is_restricted === 'boolean') {
      acc.user.is_restricted = body.is_restricted;
      if (body.is_restricted) {
        acc.user.verification_status = 'restricted';
      } else if (acc.user.verification_status === 'restricted') {
        acc.user.verification_status = 'approved';
      }
    }
    return HttpResponse.json({ data: sanitizePublicUser(acc.user) });
  }),

  http.get('*/api/v1/admin/ledger', () => {
    const db = getMockDb();
    const rate = db.settings.commission_percent ?? 5;
    let collectedFeesXof = 0;
    let escrowedVolumeXof = 0;
    let releasedVolumeXof = 0;

    for (const p of db.payments) {
      const fee = p.fee_xof > 0 ? p.fee_xof : Math.max(500, Math.round((p.amount_xof * rate) / 100));
      if (
        p.state === 'escrowed' ||
        p.state === 'payout_sent' ||
        p.state === 'awaiting_confirmation' ||
        p.state === 'closed'
      ) {
        collectedFeesXof += fee;
      }
      if (p.state === 'escrowed' || p.state === 'disputed') {
        escrowedVolumeXof += p.amount_xof;
      }
      if (
        p.state === 'payout_sent' ||
        p.state === 'awaiting_confirmation' ||
        p.state === 'closed'
      ) {
        releasedVolumeXof += p.amount_xof;
      }
    }

    return HttpResponse.json({
      data: db.ledger,
      summary: {
        collected_fees_xof: collectedFeesXof,
        escrowed_volume_xof: escrowedVolumeXof,
        released_volume_xof: releasedVolumeXof,
        commission_percent: rate,
      },
    });
  }),

  http.get('*/api/v1/admin/settings', () => {
    return HttpResponse.json({ data: getMockDb().settings });
  }),

  http.get('*/api/v1/settings/receipt', () => {
    const s = getMockDb().settings;
    return HttpResponse.json({
      data: {
        receipt_signer_name: s.receipt_signer_name,
        receipt_signer_title: s.receipt_signer_title,
        receipt_signature_data_url: s.receipt_signature_data_url ?? null,
      },
    });
  }),

  http.post('*/api/v1/admin/users/:id/password', async ({ params, request }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const acc = db.accounts.find((a) => a.user.id === id);
    if (!acc) return HttpResponse.json({ message: 'Utilisateur introuvable' }, { status: 404 });
    const body = (await request.json().catch(() => ({}))) as { new_password?: string };
    if (!body.new_password || body.new_password.length < 8) {
      return HttpResponse.json(
        { message: '8 caractères minimum requis pour le mot de passe.' },
        { status: 422 }
      );
    }
    return HttpResponse.json({
      message: `Mot de passe mis à jour pour ${acc.user.pseudonym}.`,
    });
  }),

  http.put('*/api/v1/admin/settings', async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as Partial<PlatformSettingsItem>;
    const db = getMockDb();
    db.settings = { ...db.settings, ...body };
    return HttpResponse.json({ data: db.settings });
  }),

  // ======================== PUSH & NOTIFICATIONS ========================
  http.post('*/api/v1/push/subscribe', () => {
    getMockDb().pushSubscribed = true;
    return HttpResponse.json({ subscribed: true });
  }),

  http.get('*/api/v1/notifications', () => {
    const list = getMockDb().notifications;
    return HttpResponse.json({
      data: list,
      unread_count: list.filter((n) => !n.read).length,
    });
  }),

  http.post('*/api/v1/notifications/read-all', () => {
    const db = getMockDb();
    db.notifications = db.notifications.map((n) => ({ ...n, read: true }));
    return HttpResponse.json({ ok: true });
  }),

  http.post('*/api/v1/notifications/test', () => {
    pushMockNotification(
      'Alerte diaspo',
      'Vos notifications temps réel et navigateur sont bien opérationnelles.',
      'mission',
      '/missions'
    );
    return HttpResponse.json({ data: getMockDb().notifications[0] }, { status: 201 });
  }),

  http.post('*/api/v1/notifications/:id/read', ({ params }) => {
    const id = Number(params.id);
    const db = getMockDb();
    const item = db.notifications.find((n) => n.id === id);
    if (item) item.read = true;
    return HttpResponse.json({ ok: true });
  }),
];