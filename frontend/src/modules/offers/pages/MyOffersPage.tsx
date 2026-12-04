import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { formatCurrency, matchesSearch } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useOffersList } from '../api/useOffersQueries';

export function MyOffersPage() {
  const { t } = useTranslation();
  const currency = useAppStore((s) => s.currency);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const { data: offers = [] } = useOffersList();
  const [filter, setFilter] = useState<'all' | 'pending' | 'accepted'>('all');

  const filtered = offers.filter(
    (o) =>
      (filter === 'all' || o.status === filter) &&
      matchesSearch(
        searchQuery,
        o.request_title,
        o.public_zone,
        o.proposal_note,
        o.status,
        o.amount_xof
      )
  );
  const pendingCount = offers.filter((o) => o.status === 'pending').length;
  const acceptedCount = offers.filter((o) => o.status === 'accepted').length;

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">{t('offers.myOffersTitle')}</h1>
          <Link to="/provider/missions">
            <Button size="sm">{t('offers.availableTitle')}</Button>
          </Link>
        </div>

        {/* Filter Pills matching PDF Page 15 */}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={filter === 'all' ? 'secondary' : 'outline'}
            onClick={() => setFilter('all')}
          >
            {t('extra.filterAll')} · {offers.length}
          </Button>
          <Button
            size="sm"
            variant={filter === 'pending' ? 'secondary' : 'outline'}
            onClick={() => setFilter('pending')}
          >
            {t('extra.filterPending')} · {pendingCount}
          </Button>
          <Button
            size="sm"
            variant={filter === 'accepted' ? 'secondary' : 'outline'}
            onClick={() => setFilter('accepted')}
          >
            {t('extra.filterAccepted')} · {acceptedCount}
          </Button>
        </div>

        {filtered.length === 0 ? (
          <Card className="text-center text-sm text-neutral-600">{t('common.noResults')}</Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((offer) => (
              <Card key={offer.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold">{offer.request_title}</h2>
                  <Badge
                    tone={
                      offer.status === 'accepted'
                        ? 'dark'
                        : offer.status === 'rejected'
                          ? 'neutral'
                          : 'accent'
                    }
                  >
                    {offer.status}
                  </Badge>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#f94e06]" />
                    {offer.public_zone}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-[#f94e06]" />
                    {offer.estimated_delay_hours} h
                  </span>
                </p>
                <p className="text-base font-extrabold text-[#f94e06]">
                  {formatCurrency(offer.amount_xof, currency)}
                </p>
                <Link to={`/offers/${offer.request_id}`}>
                  <Button size="sm" variant={offer.status === 'accepted' ? 'primary' : 'outline'}>
                    {offer.status === 'accepted' ? t('offers.seeMission') : t('offers.modifyOffer')}
                  </Button>
                </Link>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
