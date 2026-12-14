import React from 'react';
import { Link } from 'react-router-dom';
import { Plus, MapPin, ArrowRight } from 'lucide-react';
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
import { useRequests } from '../api/useRequestsQueries';

export function RequestsListPage() {
  const { t } = useTranslation();
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const { data: requests, isLoading, isError, refetch } = useRequests('all');

  const filtered = (requests ?? []).filter((r) =>
    matchesSearch(
      searchQuery,
      r.reference,
      r.title,
      r.description,
      r.public_zone,
      r.type,
      searchKeywordsForType(r.type),
      r.status,
      searchKeywordsForStatus(r.status),
      r.client?.pseudonym
    )
  );

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{t('requests.myRequestsTitle')}</h1>
          <Link to="/requests/new">
            <Button size="sm">
              <Plus className="h-4 w-4" />
              {t('requests.newTitle')}
            </Button>
          </Link>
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
            {filtered.map((req) => (
              <Card key={req.id} className="flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={req.status === 'cancelled' ? 'danger' : 'accent'}>
                      {req.type} · {req.reference}
                    </Badge>
                    <span className="text-xs font-bold text-[#f94e06]">
                      {formatCurrency(req.budget_max_xof, currency)}
                    </span>
                  </div>
                  <h2 className="text-base font-bold">{req.title}</h2>
                  <p className="line-clamp-2 text-xs text-neutral-600 dark:text-neutral-300">
                    {req.description}
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    <MapPin className="h-3.5 w-3.5 text-[#f94e06]" />
                    {req.public_zone}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-black/10 pt-3 dark:border-white/10">
                  <span className="text-xs font-semibold">
                    {t('offers.receivedCount', { count: req.offers_count })}
                  </span>
                  <div className="flex gap-2">
                    <Link to={`/requests/${req.id}`}>
                      <Button size="sm" variant="outline">
                        {t('extra.actionView')}
                      </Button>
                    </Link>
                    {req.mission_id ? (
                      <Link to={`/missions/${req.mission_id}`}>
                        <Button size="sm">
                          <ArrowRight className="h-3.5 w-3.5" />
                          {t('offers.seeMission')}
                        </Button>
                      </Link>
                    ) : (
                      req.status === 'published' && (
                        <Link to={`/offers/${req.id}`}>
                          <Button size="sm">
                            <ArrowRight className="h-3.5 w-3.5" />
                            {t('nav.offers')}
                          </Button>
                        </Link>
                      )
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
