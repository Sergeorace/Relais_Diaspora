import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import {
  formatCurrency,
  matchesSearch,
  searchKeywordsForStatus,
  searchKeywordsForType,
} from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useMissions } from '../api/useMissionsQueries';
import type { MissionStatus } from '../types';

type MissionTabFilter = 'in_progress' | 'completed' | 'all';

const isCompletedStatus = (status: MissionStatus) =>
  status === 'confirmed' || status === 'cancelled';

export function MissionsListPage() {
  const { t } = useTranslation();
  const user = useAppStore((s) => s.currentUser);
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const { data: missions, isLoading, isError, refetch } = useMissions();
  const [filter, setFilter] = useState<MissionTabFilter>('in_progress');

  const allMissions = missions ?? [];
  const inProgressCount = allMissions.filter((m) => !isCompletedStatus(m.status)).length;
  const completedCount = allMissions.filter((m) => isCompletedStatus(m.status)).length;

  const statusLabel = (status: MissionStatus) => {
    const map: Record<MissionStatus, string> = {
      published: t('extra.statusPublished'),
      assigned: t('extra.statusAssigned'),
      in_progress: t('extra.statusInProgress'),
      proof_submitted: t('extra.statusProofSubmitted'),
      en_route: t('extra.statusEnRoute'),
      delivered: t('extra.statusDelivered'),
      confirmed: t('extra.statusConfirmed'),
      cancelled: t('extra.statusCancelled'),
    };
    return map[status] ?? status;
  };

  const filtered = allMissions.filter((m) => {
    const matchesTab =
      filter === 'all' ||
      (filter === 'in_progress' ? !isCompletedStatus(m.status) : isCompletedStatus(m.status));

    return (
      matchesTab &&
      matchesSearch(
        searchQuery,
        m.reference,
        m.request.title,
        m.request.type,
        searchKeywordsForType(m.request.type),
        m.request.public_zone,
        m.current_zone,
        m.intervenant.pseudonym,
        m.client.pseudonym,
        m.status,
        searchKeywordsForStatus(m.status)
      )
    );
  });

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">{t('nav.missions')}</h1>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={filter === 'in_progress' ? 'secondary' : 'outline'}
            onClick={() => setFilter('in_progress')}
          >
            {t('extra.filterInProgress')} · {inProgressCount}
          </Button>
          <Button
            size="sm"
            variant={filter === 'completed' ? 'secondary' : 'outline'}
            onClick={() => setFilter('completed')}
          >
            {t('extra.filterCompleted')} · {completedCount}
          </Button>
          <Button
            size="sm"
            variant={filter === 'all' ? 'secondary' : 'outline'}
            onClick={() => setFilter('all')}
          >
            {t('extra.filterAll')} · {allMissions.length}
          </Button>
        </div>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : isError ? (
          <Card className="space-y-3 text-center">
            <p className="text-sm font-medium">{t('common.noResults')}</p>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t('common.retry')}
            </Button>
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="text-center text-sm text-neutral-600">{t('common.noResults')}</Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((mission) => (
              <Card key={mission.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="dark">{mission.reference}</Badge>
                    <Badge
                      tone={
                        mission.status === 'confirmed'
                          ? 'success'
                          : mission.status === 'cancelled'
                            ? 'neutral'
                            : 'accent'
                      }
                    >
                      {statusLabel(mission.status)}
                    </Badge>
                  </div>
                  <span className="text-sm font-extrabold text-[#f94e06]">
                    {formatCurrency(mission.amount_xof, currency)}
                  </span>
                </div>

                <div>
                  <h2 className="font-bold">{mission.request.title}</h2>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs text-neutral-600 dark:text-neutral-300">
                    <MapPin className="h-3.5 w-3.5 text-[#f94e06]" />
                    {mission.current_zone}
                  </p>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                  <div
                    className="h-full rounded-full bg-[#f94e06]"
                    style={{ width: `${mission.progress_percent}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-neutral-600 dark:text-neutral-300">
                    {user?.role === 'intervenant'
                      ? mission.client.pseudonym
                      : user?.role === 'responsable' || user?.role === 'admin'
                        ? `${mission.client.pseudonym} ↔ ${mission.intervenant.pseudonym}`
                        : mission.intervenant.pseudonym}
                  </span>
                  <Link to={`/missions/${mission.id}`}>
                    <Button size="sm">
                      {t('offers.seeMission')}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
