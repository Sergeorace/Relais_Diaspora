import React from 'react';
import { Link } from 'react-router-dom';
import { Plus, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../components/layout/AppShell';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ZoneMap } from '../../components/shared/ZoneMap';
import { formatCurrency, matchesSearch } from '../../lib/format';
import { useAppStore } from '../../lib/store';
import { useRequests } from '../../modules/requests';
import { useMissions } from '../../modules/missions';
import { usePayments } from '../../modules/payments';

export function DashboardPage() {
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);

  const { data: requests = [] } = useRequests('all');
  const { data: missions = [] } = useMissions();
  const { data: payments = [] } = usePayments();

  const firstName = (user?.pseudonym ?? 'Akouvi D.').split(' ')[0];
  const escrowedTotal = payments
    .filter((p) => p.state === 'escrowed' || p.state === 'payout_sent')
    .reduce((acc, p) => acc + p.amount_xof, 0);
  const pendingOffersCount = requests.reduce((acc, r) => acc + r.offers_count, 0);
  const closedCount = missions.filter((m) => m.status === 'confirmed').length;
  const filteredMissions = missions.filter((m) =>
    matchesSearch(
      searchQuery,
      m.reference,
      m.request.title,
      m.request.type,
      m.request.public_zone,
      m.current_zone,
      m.intervenant.pseudonym,
      m.client.pseudonym,
      m.status
    )
  );
  const filteredPublishedRequests = requests
    .filter(
      (r) =>
        r.status === 'published' &&
        r.offers_count > 0 &&
        matchesSearch(searchQuery, r.reference, r.title, r.type, r.public_zone)
    )
    .slice(0, 1);
  const activeMission =
    filteredMissions.find((m) => m.status !== 'confirmed') ?? filteredMissions[0];

  const miniSteps = [
    { key: 'assigned', label: `${t('extra.statusPublished')} · ${t('extra.statusAssigned')}` },
    { key: 'proof_submitted', label: t('extra.statusProofSubmitted') },
    { key: 'en_route', label: t('extra.statusEnRoute') },
    { key: 'confirmed', label: `${t('extra.statusDelivered')} · ${t('extra.statusConfirmed')}` },
  ];

  const statusLabel = (status: string) => {
    const map: Record<string, string> = {
      published: t('extra.statusPublished'),
      assigned: t('extra.statusAssigned'),
      in_progress: t('extra.statusInProgress'),
      proof_submitted: t('extra.statusProofSubmitted'),
      en_route: t('extra.statusEnRoute'),
      delivered: t('extra.statusDelivered'),
      confirmed: t('extra.statusConfirmed'),
    };
    return map[status] ?? status;
  };

  const typeLabel = (type: string) => {
    const map: Record<string, string> = {
      course: t('requests.catCourse'),
      service: t('requests.catService'),
      maison: t('requests.catMaison'),
      construction: t('requests.catConstruction'),
    };
    return map[type] ?? type;
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Top Greeting Row (PDF Page 22) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black sm:text-3xl">
              {t('extra.dashboardHello', { name: firstName })}
            </h1>
            <p className="mt-0.5 text-sm text-neutral-700 dark:text-neutral-300">
              {t('extra.dashboardSub')}
            </p>
          </div>
          {user?.role === 'intervenant' ? (
            <Link to="/provider/missions">
              <Button size="sm">{t('offers.availableTitle')}</Button>
            </Link>
          ) : (
            <Link to="/requests/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                {t('requests.newTitle')}
              </Button>
            </Link>
          )}
        </div>

        {/* 4 KPI Cards matching PDF Page 22 */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              {t('extra.activeRequestsCount')}
            </p>
            <p className="mt-1.5 text-3xl font-black">{requests.length}</p>
          </Card>
          <Card>
            <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              {t('extra.escrowedTotal')}
            </p>
            <p className="mt-1.5 text-2xl font-black text-[#f94e06]">
              {formatCurrency(escrowedTotal, currency)}
            </p>
          </Card>
          <Card>
            <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              {t('extra.offersToReview')}
            </p>
            <p className="mt-1.5 text-3xl font-black">{pendingOffersCount}</p>
          </Card>
          <Card>
            <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
              {t('extra.closedMissions')}
            </p>
            <p className="mt-1.5 text-3xl font-black">{closedCount}</p>
          </Card>
        </div>

        {/* 2-Column Main Grid: Missions Table (left) + Active Mission Right Card (PDF Page 22) */}
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="overflow-x-auto lg:col-span-8">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">{t('nav.missions')}</h2>
              <Link to="/requests" className="text-xs font-bold text-[#f94e06] hover:underline">
                {t('nav.myRequests')}
              </Link>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 text-neutral-500 dark:border-white/10">
                <tr>
                  <th className="pb-2.5 font-semibold">{t('extra.colType')}</th>
                  <th className="pb-2.5 font-semibold">{t('extra.colMission')}</th>
                  <th className="pb-2.5 font-semibold">{t('extra.colProvider')}</th>
                  <th className="pb-2.5 font-semibold">{t('extra.colState')}</th>
                  <th className="pb-2.5 font-semibold">{t('extra.colAmount')}</th>
                  <th className="pb-2.5 text-right font-semibold" />
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5">
                {filteredMissions.length === 0 && filteredPublishedRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-neutral-500">
                      {t('common.noResults')}
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredMissions.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3.5 pr-3 whitespace-nowrap">
                          <Badge tone="neutral">{typeLabel(m.request.type)}</Badge>
                        </td>
                        <td className="py-3.5 pr-3 font-bold">{m.request.title}</td>
                        <td className="py-3.5 pr-3 text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                          {m.intervenant.pseudonym}
                        </td>
                        <td className="py-3.5 pr-3 whitespace-nowrap">
                          <Badge
                            tone={
                              m.status === 'confirmed'
                                ? 'dark'
                                : m.status === 'proof_submitted' || m.status === 'in_progress'
                                  ? 'accent'
                                  : 'neutral'
                            }
                          >
                            {statusLabel(m.status)}
                          </Badge>
                        </td>
                        <td className="py-3.5 pr-3 font-bold whitespace-nowrap">
                          {formatCurrency(m.amount_xof, currency)}
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          <Link to={`/missions/${m.id}`}>
                            <Button size="sm" variant="outline">
                              {m.status === 'confirmed'
                                ? t('extra.actionReceipt')
                                : t('extra.actionTrack')}
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    ))}
                    {filteredPublishedRequests.map((r) => (
                      <tr key={`req-${r.id}`}>
                        <td className="py-3.5 pr-3 whitespace-nowrap">
                          <Badge tone="neutral">{typeLabel(r.type)}</Badge>
                        </td>
                        <td className="py-3.5 pr-3 font-bold">{r.title}</td>
                        <td className="py-3.5 pr-3 text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                          {t('offers.receivedCount', { count: r.offers_count })}
                        </td>
                        <td className="py-3.5 pr-3 whitespace-nowrap">
                          <Badge tone="accent">{t('extra.statusPublished')}</Badge>
                        </td>
                        <td className="py-3.5 pr-3">—</td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          <Link to={`/offers/${r.id}`}>
                            <Button size="sm" variant="outline">
                              {t('extra.actionCompare')}
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </>
                )}
              </tbody>
            </table>
          </Card>

          {activeMission && (
            <Card className="space-y-4 lg:col-span-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold">{t('extra.currentMissionCard')}</h2>
                <Badge tone="dark">{activeMission.reference}</Badge>
              </div>

              <ZoneMap
                mode="route"
                zoneLabel={activeMission.request.public_zone}
                secondaryLabel={activeMission.current_zone}
              />

              <ul className="space-y-2 text-xs">
                {miniSteps.map((st, idx) => {
                  const active = idx <= 1;
                  return (
                    <li key={st.key} className="flex items-center gap-2">
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#0b0b0b] dark:text-[#f94e06]' : 'text-neutral-300'
                        }`}
                      />
                      <span className={active ? 'font-bold' : 'text-neutral-500'}>{st.label}</span>
                    </li>
                  );
                })}
              </ul>

              {activeMission.delivery_code_preview &&
                user?.role === 'client' &&
                activeMission.status !== 'confirmed' && (
                  <div className="rounded-2xl bg-neutral-100 p-3.5 text-center dark:bg-white/5">
                    <p className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                      {t('missions.deliveryCodeTitle')}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-black tracking-[0.35em]">
                      {activeMission.delivery_code_preview}
                    </p>
                  </div>
                )}

              <Link to={`/missions/${activeMission.id}`} className="block">
                <Button className="w-full" size="sm">
                  {t('offers.seeMission')}
                </Button>
              </Link>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
