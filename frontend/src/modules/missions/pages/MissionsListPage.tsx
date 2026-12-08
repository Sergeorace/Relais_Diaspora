import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { CardSkeleton } from '../../../components/ui/Skeleton';
import { formatCurrency, matchesSearch } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useMissions } from '../api/useMissionsQueries';

export function MissionsListPage() {
  const { t } = useTranslation();
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const { data: missions, isLoading } = useMissions();

  const filtered = (missions ?? []).filter((m) =>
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

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-extrabold">{t('nav.missions')}</h1>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : filtered.length === 0 ? (
          <Card className="text-center text-sm text-neutral-600">{t('common.noResults')}</Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((mission) => (
              <Card key={mission.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="dark">{mission.reference}</Badge>
                    <Badge tone={mission.status === 'confirmed' ? 'success' : 'accent'}>
                      {mission.status}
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
                    {mission.intervenant.pseudonym}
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
