import React from 'react';
import { Download, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../../../components/ui/Modal';
import { Badge } from '../../../components/ui/Badge';
import { formatShortDate, sanitizeSafeUrl } from '../../../lib/format';
import { useMissionMessageBackups } from '../api/useMessagingQueries';

export interface MessageBackupModalProps {
  open: boolean;
  onClose: () => void;
  missionId: number | undefined;
  missionReference: string;
}

export function MessageBackupModal({
  open,
  onClose,
  missionId,
  missionReference,
}: MessageBackupModalProps) {
  const { t } = useTranslation();
  const { data: backups = [], isLoading } = useMissionMessageBackups(missionId, open);

  const labelForEvent = (eventType: 'created' | 'edited' | 'deleted') => {
    if (eventType === 'deleted') return t('extra.backupEventDeleted');
    if (eventType === 'edited') return t('extra.backupEventEdited');
    return t('extra.backupEventCreated');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('extra.messageBackupTitle', { ref: missionReference })}
    >
      <div className="space-y-3">
        <p className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{t('extra.messageBackupReadonly')}</span>
        </p>

        <div className="max-h-[55vh] space-y-2.5 overflow-y-auto pr-1">
          {isLoading ? (
            <p className="py-4 text-center text-xs text-neutral-500">{t('common.loading')}</p>
          ) : backups.length === 0 ? (
            <p className="py-4 text-center text-xs text-neutral-500">{t('common.noResults')}</p>
          ) : (
            backups.map((b) => (
              <div
                key={b.id}
                className="space-y-1.5 rounded-xl border border-black/10 bg-black/5 p-3 text-xs dark:border-white/10 dark:bg-white/5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold">{b.sender?.pseudonym ?? '—'}</span>
                    <Badge
                      tone={
                        b.event_type === 'deleted'
                          ? 'danger'
                          : b.event_type === 'edited'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {labelForEvent(b.event_type)}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-neutral-500">
                    {formatShortDate(b.created_at)}
                  </span>
                </div>

                <p className="whitespace-pre-wrap break-words text-sm text-[#0b0b0b] dark:text-neutral-100">
                  {b.original_body}
                </p>

                {b.raw_body && b.raw_body !== b.original_body && (
                  <p className="rounded-lg bg-amber-100/70 px-2 py-1 text-[11px] font-medium text-amber-950 dark:bg-amber-950/50 dark:text-amber-200">
                    Brut (audit modération) : {b.raw_body}
                  </p>
                )}

                {(() => {
                  const safeAttachment = sanitizeSafeUrl(b.attachment_url);
                  if (!safeAttachment) return null;
                  return (
                    <div className="space-y-1 pt-1">
                      <img
                        src={safeAttachment}
                        alt={`backup-${b.id}`}
                        className="max-h-32 rounded-lg border border-black/10 object-cover dark:border-white/10"
                      />
                      <a
                        href={safeAttachment}
                        download={`sauvegarde-${b.mission_reference}-${b.id}.jpg`}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold underline"
                      >
                        <Download className="h-3 w-3" />
                        {t('extra.downloadPhoto')}
                      </a>
                    </div>
                  );
                })()}
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
