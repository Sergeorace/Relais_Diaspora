import React from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { formatCurrency, formatShortDate } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useLedgerEntries } from '../api/useAdminQueries';

export function AdminLedgerPage() {
  const { t } = useTranslation();
  const currency = useAppStore((s) => s.currency);
  const { data: entries = [] } = useLedgerEntries();

  const exportCsv = () => {
    const header =
      'id,mission_reference,from_state,to_state,event_type,amount_xof,direction,created_at\n';
    const rows = entries
      .map(
        (e) =>
          `${e.id},${e.mission_reference},${e.from_state ?? ''},${e.to_state},${e.event_type},${e.amount_xof},${e.direction},${e.created_at}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'relais-ledger.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{t('admin.ledgerTitle')}</h1>
            <p className="text-xs text-neutral-600 dark:text-neutral-300">
              {t('admin.ledgerReadonly')}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            {t('admin.exportJournal')}
          </Button>
        </div>

        <Card padded={false} className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-black/10 bg-black/5 dark:border-white/10 dark:bg-white/5">
              <tr>
                <th className="px-4 py-3 font-bold">Mission</th>
                <th className="px-4 py-3 font-bold">Transition</th>
                <th className="px-4 py-3 font-bold">Event</th>
                <th className="px-4 py-3 font-bold">Montant</th>
                <th className="px-4 py-3 font-bold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5">
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 font-bold">{e.mission_reference}</td>
                  <td className="px-4 py-3">
                    {e.from_state ?? '—'} → <Badge tone="accent">{e.to_state}</Badge>
                  </td>
                  <td className="px-4 py-3 font-mono">{e.event_type}</td>
                  <td className="px-4 py-3 font-bold">{formatCurrency(e.amount_xof, currency)}</td>
                  <td className="px-4 py-3 text-neutral-500">{formatShortDate(e.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </AppShell>
  );
}
