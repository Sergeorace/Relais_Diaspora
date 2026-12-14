import type {
  AppNotificationItem,
  ChatMessageItem,
  ContactAlertItem,
  DisputeItem,
  LedgerEntryItem,
  MessageBackupItem,
  MilestoneItem,
  MissionItem,
  OfferItem,
  PaymentItem,
  PlatformSettingsItem,
  PublicUser,
  ServiceRequestItem,
} from '../../types/domain';
import { readOfflineMeta, writeOfflineMeta } from '../../lib/offlineStore';
import { computeEscrowQuote } from '../../lib/format';

export interface MockAccountRecord {
  user: PublicUser;
  email: string;
}

export interface MockDbState {
  accounts: MockAccountRecord[];
  activeUserId: number | null;
  pendingAuthEmail: string | null;
  requests: ServiceRequestItem[];
  missions: MissionItem[];
  messagesByMission: Record<number, ChatMessageItem[]>;
  messageBackups: MessageBackupItem[];
  payments: PaymentItem[];
  ledger: LedgerEntryItem[];
  contactAlerts: ContactAlertItem[];
  disputes: DisputeItem[];
  notifications: AppNotificationItem[];
  settings: PlatformSettingsItem;
  pushSubscribed: boolean;
  nextId: number;
}

function createInitialDb(): MockDbState {
  const akouvi: PublicUser = {
    id: 1,
    pseudonym: 'Akouvi D.',
    role: 'client',
    verification_status: 'approved',
    rating_average: 4.9,
    rating_count: 14,
    completed_missions_count: 12,
    is_restricted: false,
  };

  const intervenantK: PublicUser = {
    id: 2,
    pseudonym: 'Intervenant K.',
    role: 'intervenant',
    verification_status: 'approved',
    rating_average: 4.8,
    rating_count: 31,
    completed_missions_count: 31,
    is_restricted: false,
    id_document_uploaded: true,
  };

  const intervenantA: PublicUser = {
    id: 3,
    pseudonym: 'Intervenant A.',
    role: 'intervenant',
    verification_status: 'approved',
    rating_average: 4.6,
    rating_count: 18,
    completed_missions_count: 18,
    is_restricted: false,
    id_document_uploaded: true,
  };

  const intervenantM: PublicUser = {
    id: 4,
    pseudonym: 'Intervenant M.',
    role: 'intervenant',
    verification_status: 'approved',
    rating_average: 4.5,
    rating_count: 9,
    completed_missions_count: 9,
    is_restricted: false,
    id_document_uploaded: true,
  };

  const amaPending: PublicUser = {
    id: 5,
    pseudonym: 'Ama R.',
    role: 'intervenant',
    verification_status: 'pending',
    rating_average: 0,
    rating_count: 0,
    completed_missions_count: 0,
    is_restricted: false,
    id_document_uploaded: true,
  };

  const yaoRestricted: PublicUser = {
    id: 6,
    pseudonym: 'Yao B.',
    role: 'intervenant',
    verification_status: 'restricted',
    rating_average: 4.2,
    rating_count: 6,
    completed_missions_count: 6,
    is_restricted: true,
    id_document_uploaded: true,
  };

  const moderatorS: PublicUser = {
    id: 7,
    pseudonym: 'Modérateur S.',
    role: 'responsable',
    verification_status: 'approved',
    rating_average: 5.0,
    rating_count: 2,
    completed_missions_count: 0,
    is_restricted: false,
  };

  const adminR: PublicUser = {
    id: 8,
    pseudonym: 'Admin R.',
    role: 'admin',
    verification_status: 'approved',
    rating_average: 5.0,
    rating_count: 5,
    completed_missions_count: 0,
    is_restricted: false,
  };

  const offers101: OfferItem[] = [
    {
      id: 301,
      request_id: 101,
      amount_xof: 38500,
      estimated_delay_hours: 3,
      proposal_note: 'Disponible immédiatement autour du grand marché Adawlato.',
      status: 'pending',
      created_at: '2026-12-02T09:10:00Z',
      intervenant: intervenantK,
    },
    {
      id: 302,
      request_id: 101,
      amount_xof: 35000,
      estimated_delay_hours: 6,
      proposal_note: 'Achat en début d’après-midi avec ticket photo.',
      status: 'pending',
      created_at: '2026-12-02T09:40:00Z',
      intervenant: intervenantA,
    },
    {
      id: 303,
      request_id: 101,
      amount_xof: 42000,
      estimated_delay_hours: 2,
      proposal_note: 'Livraison express possible dans le quartier.',
      status: 'pending',
      created_at: '2026-12-02T10:05:00Z',
      intervenant: intervenantM,
    },
  ];

  const offers102: OfferItem[] = [
    {
      id: 304,
      request_id: 102,
      amount_xof: 24000,
      estimated_delay_hours: 24,
      proposal_note: 'Visite complète chaque samedi avec relevé CEET et photos datées.',
      status: 'pending',
      created_at: '2026-12-02T11:00:00Z',
      intervenant: intervenantK,
    },
  ];

  const milestones1048: MilestoneItem[] = [
    {
      id: 401,
      title: 'Fondation et fouilles',
      sequence_order: 1,
      amount_xof: 40000,
      status: 'paid',
      proof_urls: ['/icons/icon-192.svg'],
    },
    {
      id: 402,
      title: 'Élévation des murs',
      sequence_order: 2,
      amount_xof: 40000,
      status: 'completed',
      proof_urls: ['/icons/icon-192.svg'],
    },
    {
      id: 403,
      title: 'Enduit et finition',
      sequence_order: 3,
      amount_xof: 40000,
      status: 'pending',
      proof_urls: [],
    },
  ];

  const q1042 = computeEscrowQuote(38500, 5);
  const q1048 = computeEscrowQuote(120000, 5);
  const q1031 = computeEscrowQuote(25000, 5);
  const q1019 = computeEscrowQuote(22000, 5);

  return {
    accounts: [
      { user: akouvi, email: 'akouvi@diaspora.example' },
      { user: intervenantK, email: 'koffi@relais.tg' },
      { user: intervenantA, email: 'ama.pro@relais.tg' },
      { user: intervenantM, email: 'moussa@relais.tg' },
      { user: amaPending, email: 'ama.r@relais.tg' },
      { user: yaoRestricted, email: 'yao.b@relais.tg' },
      { user: moderatorS, email: 'mod@relais.tg' },
      { user: adminR, email: 'admin@relais.tg' },
    ],
    activeUserId: 1,
    pendingAuthEmail: null,
    requests: [
      {
        id: 101,
        reference: '#REQ-201',
        type: 'course',
        title: 'Course · Marché Adawlato',
        description:
          'Acheter 10 kg de riz parfumé, 2 L d’huile végétale et déposer au domicile familial à Tokoin.',
        public_zone: 'Lomé · Adawlato',
        private_location: 'Tokoin Solidarité, Villa 12 (masqué avant acceptation)',
        budget_max_xof: 40000,
        deadline_at: '2026-12-08T18:00:00Z',
        details: { articles: 'Riz 10 kg, Huile 2 L, Tomates' },
        photos: [],
        status: 'published',
        client: akouvi,
        offers_count: offers101.length,
        offers: offers101,
        mission_id: null,
        created_at: '2026-12-02T08:30:00Z',
      },
      {
        id: 102,
        reference: '#REQ-202',
        type: 'maison',
        title: 'Maison vide · Kpalimé',
        description:
          'Contrôle hebdomadaire : relevé compteur CEET, vérification portail, toiture et photos horodatées.',
        public_zone: 'Kpalimé',
        private_location: 'Quartier Zongo, Lot 44 (masqué avant acceptation)',
        budget_max_xof: 25000,
        deadline_at: '2026-12-15T18:00:00Z',
        details: { periode: '3 mois', frequence: 'Chaque samedi' },
        photos: [],
        status: 'published',
        client: akouvi,
        offers_count: offers102.length,
        offers: offers102,
        mission_id: null,
        created_at: '2026-12-01T14:20:00Z',
      },
      {
        id: 103,
        reference: '#REQ-203',
        type: 'service',
        title: 'Pharmacie · Ordonnance Tokoin',
        description: 'Retrait de boîte d’antipaludéen et tensiomètre électronique.',
        public_zone: 'Lomé · Tokoin',
        private_location: 'Tokoin Ramco, Maison 8',
        budget_max_xof: 18000,
        deadline_at: '2026-12-06T16:00:00Z',
        details: { pharmacie: 'Pharmacie du Centre' },
        photos: [],
        status: 'published',
        client: akouvi,
        offers_count: 0,
        offers: [],
        mission_id: null,
        created_at: '2026-12-02T12:00:00Z',
      },
    ],
    missions: [
      {
        id: 1042,
        reference: '#1042',
        status: 'in_progress',
        progress_percent: 50,
        current_zone: 'Lomé · En route vers Adawlato',
        delivery_code_preview: '482917',
        client: akouvi,
        intervenant: intervenantK,
        request: {
          id: 942,
          reference: '#REQ-142',
          type: 'course',
          title: 'Course · Marché',
          public_zone: 'Lomé · Adawlato',
          private_location: 'Tokoin Ramco, Rue des Hibiscus 14',
          budget_max_xof: 40000,
        },
        amount_xof: 38500,
        steps: [
          {
            id: 1,
            step_status: 'published',
            comment: 'Demande publiée par Akouvi D.',
            actor: akouvi,
            created_at: '2026-12-01T08:00:00Z',
          },
          {
            id: 2,
            step_status: 'assigned',
            comment: 'Offre de 38 500 FCFA acceptée · fonds séquestrés.',
            actor: akouvi,
            created_at: '2026-12-01T09:15:00Z',
          },
          {
            id: 3,
            step_status: 'in_progress',
            comment: 'Achats en cours au grand marché.',
            actor: intervenantK,
            created_at: '2026-12-01T10:30:00Z',
          },
        ],
        milestones: [],
        review: null,
      },
      {
        id: 1048,
        reference: '#1048',
        status: 'in_progress',
        progress_percent: 65,
        current_zone: 'Lomé · Agoè-Nyivé',
        delivery_code_preview: '739104',
        client: akouvi,
        intervenant: intervenantA,
        request: {
          id: 948,
          reference: '#REQ-148',
          type: 'construction',
          title: 'Construction · Mur de clôture',
          public_zone: 'Lomé · Agoè',
          private_location: 'Agoè Démakpoè, Parcelle 210',
          budget_max_xof: 120000,
        },
        amount_xof: 120000,
        steps: [
          {
            id: 11,
            step_status: 'published',
            comment: 'Chantier publié en 3 jalons.',
            actor: akouvi,
            created_at: '2026-11-20T09:00:00Z',
          },
          {
            id: 12,
            step_status: 'assigned',
            comment: 'Intervenant A. sélectionné.',
            actor: akouvi,
            created_at: '2026-11-21T11:00:00Z',
          },
          {
            id: 13,
            step_status: 'proof_submitted',
            comment: 'Jalon 2 terminé — photos d’élévation déposées.',
            actor: intervenantA,
            created_at: '2026-12-01T16:45:00Z',
          },
        ],
        milestones: milestones1048,
        review: null,
      },
      {
        id: 1031,
        reference: '#1031',
        status: 'delivered',
        progress_percent: 85,
        current_zone: 'Kpalimé',
        delivery_code_preview: '190442',
        client: akouvi,
        intervenant: intervenantM,
        request: {
          id: 931,
          reference: '#REQ-131',
          type: 'maison',
          title: 'Maison vide · Visite mensuelle',
          public_zone: 'Kpalimé',
          private_location: 'Quartier Zongo, Villa 44',
          budget_max_xof: 25000,
        },
        amount_xof: 25000,
        steps: [
          {
            id: 21,
            step_status: 'delivered',
            comment: 'Visite effectuée avec 3 photos déposées.',
            actor: intervenantM,
            created_at: '2026-11-28T15:00:00Z',
          },
        ],
        milestones: [],
        review: null,
      },
      {
        id: 1019,
        reference: '#1019',
        status: 'confirmed',
        progress_percent: 100,
        current_zone: 'Lomé · Bè',
        delivery_code_preview: '615820',
        client: akouvi,
        intervenant: intervenantK,
        request: {
          id: 919,
          reference: '#REQ-119',
          type: 'service',
          title: 'Livraison colis scolaire',
          public_zone: 'Lomé · Bè',
          private_location: 'Bè Klikamé, Rue 18',
          budget_max_xof: 25000,
        },
        amount_xof: 22000,
        steps: [
          {
            id: 31,
            step_status: 'confirmed',
            comment: 'Remise confirmée par code 615820.',
            actor: akouvi,
            created_at: '2026-11-18T14:00:00Z',
          },
        ],
        milestones: [],
        review: { rating: 5, comment: 'Très ponctuel et photos nettes.' },
      },
    ],
    messagesByMission: {
      1042: [
        {
          id: 701,
          mission_id: 1042,
          body_filtered: 'Bonjour, je suis arrivé au marché d’Adawlato pour les courses.',
          moderation_action: 'allowed',
          risk_score: 0,
          sender: intervenantK,
          status: 'read',
          created_at: '2026-12-02T10:12:00Z',
        },
        {
          id: 702,
          mission_id: 1042,
          body_filtered: 'Merci beaucoup ! Pensez à vérifier la date sur l’huile.',
          moderation_action: 'allowed',
          risk_score: 0,
          sender: akouvi,
          status: 'read',
          created_at: '2026-12-02T10:14:00Z',
        },
        {
          id: 703,
          mission_id: 1042,
          body_filtered: 'C’est noté, je vous envoie le ticket dès la caisse.',
          moderation_action: 'allowed',
          risk_score: 0,
          sender: intervenantK,
          status: 'sent',
          created_at: '2026-12-02T10:15:00Z',
        },
      ],
      1048: [
        {
          id: 704,
          mission_id: 1048,
          body_filtered: 'Les photos du jalon 2 (élévation) sont prêtes pour validation.',
          moderation_action: 'allowed',
          risk_score: 0,
          sender: intervenantA,
          status: 'read',
          created_at: '2026-12-01T16:50:00Z',
        },
      ],
      1031: [
        {
          id: 705,
          mission_id: 1031,
          body_filtered: '[contact masqué]',
          moderation_action: 'masked',
          moderation_reason: 'Contact masqué : l’échange de coordonnées est interdit.',
          risk_score: 80,
          sender: intervenantM,
          status: 'sent',
          created_at: '2026-11-28T15:10:00Z',
        },
      ],
    },
    payments: [
      {
        id: 501,
        mission_id: 1042,
        mission_reference: '#1042',
        mission_title: 'Course · Marché',
        client_pseudonym: akouvi.pseudonym,
        intervenant_pseudonym: intervenantK.pseudonym,
        amount_xof: q1042.subtotalXof,
        fee_xof: q1042.feeXof,
        total_xof: q1042.totalXof,
        exchange_rate_note: q1042.rateNote,
        method: 'mobile_money',
        state: 'escrowed',
        payout_reference: null,
        created_at: '2026-12-01T09:15:00Z',
      },
      {
        id: 502,
        mission_id: 1048,
        mission_reference: '#1048',
        mission_title: 'Construction · Mur de clôture',
        client_pseudonym: akouvi.pseudonym,
        intervenant_pseudonym: intervenantA.pseudonym,
        amount_xof: q1048.subtotalXof,
        fee_xof: q1048.feeXof,
        total_xof: q1048.totalXof,
        exchange_rate_note: q1048.rateNote,
        method: 'card',
        state: 'payout_sent',
        payout_reference: 'PAYOUT-8841',
        created_at: '2026-11-21T11:00:00Z',
      },
      {
        id: 503,
        mission_id: 1031,
        mission_reference: '#1031',
        mission_title: 'Maison vide · Visite mensuelle',
        client_pseudonym: akouvi.pseudonym,
        intervenant_pseudonym: intervenantM.pseudonym,
        amount_xof: q1031.subtotalXof,
        fee_xof: q1031.feeXof,
        total_xof: q1031.totalXof,
        exchange_rate_note: q1031.rateNote,
        method: 'mobile_money',
        state: 'disputed',
        payout_reference: null,
        created_at: '2026-11-27T10:00:00Z',
      },
      {
        id: 504,
        mission_id: 1019,
        mission_reference: '#1019',
        mission_title: 'Livraison colis scolaire',
        client_pseudonym: akouvi.pseudonym,
        intervenant_pseudonym: intervenantK.pseudonym,
        amount_xof: q1019.subtotalXof,
        fee_xof: q1019.feeXof,
        total_xof: q1019.totalXof,
        exchange_rate_note: q1019.rateNote,
        method: 'mobile_money',
        state: 'closed',
        payout_reference: 'PAYOUT-8790',
        created_at: '2026-11-18T14:00:00Z',
        closed_at: '2026-11-18T16:20:00Z',
      },
    ],
    ledger: [
      {
        id: 901,
        payment_id: 501,
        mission_reference: '#1042',
        from_state: 'awaiting_funds',
        to_state: 'escrowed',
        event_type: 'psp.funds_captured',
        amount_xof: q1042.totalXof,
        external_event_id: 'evt_psp_1042_cap',
        direction: 'credit',
        created_at: '2026-12-01T09:15:10Z',
      },
      {
        id: 902,
        payment_id: 502,
        mission_reference: '#1048',
        from_state: 'escrowed',
        to_state: 'payout_sent',
        event_type: 'milestone.payout_sent',
        amount_xof: 40000,
        external_event_id: 'evt_payout_8841',
        direction: 'debit',
        created_at: '2026-11-29T17:00:00Z',
      },
      {
        id: 903,
        payment_id: 503,
        mission_reference: '#1031',
        from_state: 'escrowed',
        to_state: 'disputed',
        event_type: 'dispute.opened',
        amount_xof: 25000,
        external_event_id: null,
        direction: 'ignored',
        created_at: '2026-11-29T18:30:00Z',
      },
      {
        id: 904,
        payment_id: 504,
        mission_reference: '#1019',
        from_state: 'awaiting_confirmation',
        to_state: 'closed',
        event_type: 'delivery.code_confirmed',
        amount_xof: 22000,
        external_event_id: 'evt_close_1019',
        direction: 'debit',
        created_at: '2026-11-18T16:20:00Z',
      },
    ],
    contactAlerts: [
      {
        id: 801,
        user_id: 6,
        user_pseudonym: 'Yao B.',
        mission_reference: '#1035',
        category: 'phone',
        excerpt: 'Appelez-moi sur +228 90 ** ** **',
        score: 80,
        alert_status: 'open',
        created_at: '2026-12-02T07:45:00Z',
      },
      {
        id: 802,
        user_id: 4,
        user_pseudonym: 'Intervenant M.',
        mission_reference: '#1031',
        category: 'email_link_social',
        excerpt: 'Envoyé vers wa.me/[lien masqué]',
        score: 65,
        alert_status: 'open',
        created_at: '2026-11-28T15:10:00Z',
      },
      {
        id: 803,
        user_id: 1,
        user_pseudonym: 'Akouvi D.',
        mission_reference: '#1042',
        category: 'bypass',
        excerpt: 'Mon mail est [masqué]',
        score: 40,
        alert_status: 'warned',
        created_at: '2026-11-25T11:20:00Z',
      },
    ],
    disputes: [
      {
        id: 601,
        payment_id: 503,
        mission_id: 1031,
        mission_reference: '#1031',
        amount_xof: 25000,
        origin_state: 'escrowed',
        reason: 'Photos partielles du jardin manquantes et relevé CEET illisible.',
        evidence_urls: ['/icons/icon-192.svg'],
        timeline_notes: [
          '29/11 · Client Akouvi D. a signalé des photos incomplètes.',
          '02/12 · Dépassement du délai de 72h : escalade modération.',
        ],
        status: 'open',
        over_72h: true,
      },
    ],
    settings: {
      recidive_threshold: 3,
      recidive_window_days: 7,
      dispute_timeout_hours: 72,
      retention_months: 12,
      commission_percent: 5,
      receipt_signer_name: 'Amélé Rolande GOLI',
      receipt_signer_title: 'Direction · diaspo',
      receipt_signature_data_url: null,
    },
    notifications: [
      {
        id: 1,
        title: '3 offres reçues sur #REQ-201',
        body: 'Intervenant K. propose 38 500 FCFA avec livraison en 3 h.',
        category: 'offer',
        target_url: '/offers/101',
        read: false,
        created_at: '2026-12-02T10:15:00Z',
      },
      {
        id: 2,
        title: 'Preuve déposée · Mission #1042',
        body: 'Intervenant K. a envoyé un nouveau message au marché Adawlato.',
        category: 'message',
        target_url: '/messages/1042',
        read: false,
        created_at: '2026-12-02T10:16:00Z',
      },
      {
        id: 3,
        title: 'Jalon 2 à valider · #1048',
        body: 'Élévation des murs terminée — 40 000 FCFA en attente de validation.',
        category: 'mission',
        target_url: '/missions/1048',
        read: false,
        created_at: '2026-12-01T16:50:00Z',
      },
    ],
    pushSubscribed: false,
    messageBackups: [],
    nextId: 2000,
  };
}

const globalDbHolder = globalThis as {
  __RELAIS_MOCK_DB__?: MockDbState;
  __RELAIS_MOCK_DB_HYDRATED__?: Promise<void>;
};
let db: MockDbState =
  !import.meta.env.VITEST && globalDbHolder.__RELAIS_MOCK_DB__
    ? globalDbHolder.__RELAIS_MOCK_DB__
    : (globalDbHolder.__RELAIS_MOCK_DB__ = createInitialDb());

export function getMockDb(): MockDbState {
  return db;
}

export function resetMockDb(): MockDbState {
  db = createInitialDb();
  globalDbHolder.__RELAIS_MOCK_DB__ = db;
  globalDbHolder.__RELAIS_MOCK_DB_HYDRATED__ = undefined;
  return db;
}

export async function ensureMockDbHydrated(): Promise<void> {
  if (import.meta.env.VITEST || typeof window === 'undefined') return;
  if (!globalDbHolder.__RELAIS_MOCK_DB_HYDRATED__) {
    globalDbHolder.__RELAIS_MOCK_DB_HYDRATED__ = (async () => {
      try {
        const saved = await readOfflineMeta<Partial<MockDbState>>('mock_db_state');
        if (saved && Array.isArray(saved.accounts) && Array.isArray(saved.contactAlerts)) {
          db = { ...createInitialDb(), ...saved };
          globalDbHolder.__RELAIS_MOCK_DB__ = db;
        }
      } catch {
        // Keep in-memory initial DB when IndexedDB is unavailable
      }
    })();
  }
  await globalDbHolder.__RELAIS_MOCK_DB_HYDRATED__;
}

export async function persistMockDb(): Promise<void> {
  if (import.meta.env.VITEST || typeof window === 'undefined') return;
  try {
    await writeOfflineMeta('mock_db_state', db);
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}

export function getActiveUser(): PublicUser | null {
  if (db.activeUserId == null) return null;
  return db.accounts.find((a) => a.user.id === db.activeUserId)?.user ?? null;
}

export function nextMockId(): number {
  db.nextId += 1;
  return db.nextId;
}
