import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  CheckCheck,
  CheckSquare,
  Clock,
  Copy,
  Download,
  ImagePlus,
  MoreHorizontal,
  Pencil,
  Phone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Video,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/shared/ConfirmDialog';
import { ContactGuardNotice } from '../../../components/shared/ContactGuardNotice';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { formatShortDate, matchesSearch, sanitizeSafeUrl } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useOfflineQueue } from '../../../hooks/useOfflineQueue';
import { useMissions } from '../../missions';
import { MessageBackupModal } from '../components/MessageBackupModal';
import {
  useDeleteMessageMutation,
  useEditMessageMutation,
  useMissionMessages,
  useSendMessageMutation,
} from '../api/useMessagingQueries';

function imageExtensionFromUrl(url: string): string {
  const m = /^data:image\/(png|jpeg|jpg|webp)/i.exec(url);
  if (!m) return 'jpg';
  return m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
}

function downloadAttachment(url: string, id: number | string) {
  const safe = sanitizeSafeUrl(url);
  if (!safe) return;
  const link = document.createElement('a');
  link.href = safe;
  link.download = `photo-${id}.${imageExtensionFromUrl(safe)}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function ChatPage() {
  const { missionId: rawId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.currentUser);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);
  const { online, queueAction } = useOfflineQueue();

  const { data: missions } = useMissions();
  const requestedMissionId = Number(rawId) || undefined;
  const activeMissionId = requestedMissionId ?? missions?.[0]?.id;
  const activeMission = missions?.find((m) => m.id === activeMissionId);
  const isMissionInaccessible = Boolean(
    requestedMissionId && missions && !activeMission
  );

  const {
    data: messages = [],
    isLoading: isMessagesLoading,
    isError: isMessagesError,
  } = useMissionMessages(isMissionInaccessible ? undefined : activeMissionId);
  const canInteractWithMission = Boolean(
    activeMissionId && !isMissionInaccessible && !isMessagesError
  );
  const sendMutation = useSendMessageMutation(activeMissionId ?? 0);
  const editMutation = useEditMessageMutation(activeMissionId ?? 0);
  const deleteMutation = useDeleteMessageMutation(activeMissionId ?? 0);

  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState('');
  const [queuedLocal, setQueuedLocal] = useState<string[]>([]);
  const [menuId, setMenuId] = useState<number | string | null>(null);
  const [editingId, setEditingId] = useState<number | string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Array<number | string>>([]);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length, queuedLocal.length]);

  useEffect(() => {
    setSelectionMode(false);
    setSelectedIds([]);
  }, [activeMissionId]);

  const canViewBackup =
    user?.role === 'intervenant' || user?.role === 'admin' || user?.role === 'responsable';

  const handleImageAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAndStripExif(file);
      setAttachment(compressed.previewUrl);
      setAttachmentName(file.name);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    } finally {
      input.value = '';
    }
  };

  const clearAttachment = () => {
    setAttachment(null);
    setAttachmentName('');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canInteractWithMission || !activeMissionId) return;
    const trimmed = draft.trim();
    if (!trimmed && !attachment) return;

    if (!online) {
      await queueAction('send_message', {
        missionId: activeMissionId,
        body: trimmed || '[Image]',
        attachment_url: attachment,
      });
      setQueuedLocal((prev) => [...prev, trimmed]);
      setDraft('');
      clearAttachment();
      showToast(t('common.offlineActionQueued'), 'warning');
      return;
    }

    try {
      const res = await sendMutation.mutateAsync({
        body: trimmed || '[Photo]',
        attachment_url: attachment,
      });
      setDraft('');
      clearAttachment();
      if (res.moderated) {
        showToast(res.data.moderation_reason ?? t('messaging.blockedReason'), 'warning');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const startEdit = (id: number | string, currentText: string) => {
    setMenuId(null);
    setConfirmDeleteId(null);
    setEditingId(id);
    setEditDraft(currentText);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditDraft('');
  };

  const saveEdit = async (id: number | string) => {
    const text = editDraft.trim();
    if (!text) return;
    if (!online) {
      showToast(t('common.offlineActionQueued'), 'warning');
      return;
    }
    try {
      await editMutation.mutateAsync({ messageId: id, body: text });
      cancelEdit();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const confirmDelete = async (id: number | string) => {
    if (!online) {
      showToast(t('common.offlineActionQueued'), 'warning');
      return;
    }
    try {
      await deleteMutation.mutateAsync(id);
      setConfirmDeleteId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    }
  };

  const toggleSelected = (id: number | string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectionMode = () => {
    setSelectionMode((prev) => !prev);
    setSelectedIds([]);
    setMenuId(null);
    setConfirmDeleteId(null);
  };

  const filteredMissions = (missions ?? []).filter((m) =>
    matchesSearch(
      searchQuery,
      m.reference,
      m.request.title,
      m.request.public_zone,
      m.current_zone,
      m.intervenant.pseudonym,
      m.client.pseudonym
    )
  );
  const filteredMessages = searchQuery
    ? messages.filter((msg) =>
        matchesSearch(
          searchQuery,
          msg.body_filtered,
          msg.sender.pseudonym,
          msg.moderation_reason
        )
      )
    : messages;
  const visibleMissions = searchQuery.trim()
    ? filteredMissions.length > 0
      ? filteredMissions
      : filteredMessages.length > 0 && activeMission
        ? [activeMission]
        : []
    : (missions ?? []);

  const selectedMessages = filteredMessages.filter(
    (msg) => selectedIds.includes(msg.id) && !msg.deleted_at
  );
  const selectedWithPhotos = selectedMessages.filter((msg) => Boolean(msg.attachment_url));
  const deletableSelected = selectedMessages.filter(
    (msg) => msg.sender.id === user?.id && msg.moderation_action === 'allowed'
  );

  const handleCopySelected = async () => {
    if (selectedMessages.length === 0) return;
    const text = selectedMessages
      .map((m) => `[${m.sender.pseudonym} · ${formatShortDate(m.created_at)}] ${m.body_filtered}`)
      .join('\n');
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // Clipboard indisponible dans certains environnements sans HTTPS
    }
    showToast(t('extra.copiedToClipboard'), 'success');
    setSelectionMode(false);
    setSelectedIds([]);
  };

  const handleDownloadSelectedPhotos = () => {
    for (const msg of selectedWithPhotos) {
      if (msg.attachment_url) {
        downloadAttachment(msg.attachment_url, msg.id);
      }
    }
    setSelectionMode(false);
    setSelectedIds([]);
  };

  const handleBatchDelete = async () => {
    if (!online) {
      showToast(t('common.offlineActionQueued'), 'warning');
      return;
    }
    setBatchDeleting(true);
    try {
      for (const msg of deletableSelected) {
        await deleteMutation.mutateAsync(msg.id);
      }
      setBatchDeleteOpen(false);
      setSelectionMode(false);
      setSelectedIds([]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.retry'), 'error');
    } finally {
      setBatchDeleting(false);
    }
  };

  const peerName = activeMission
    ? user?.role === 'intervenant'
      ? activeMission.client.pseudonym
      : user?.role === 'responsable' || user?.role === 'admin'
        ? `${activeMission.client.pseudonym} ↔ ${activeMission.intervenant.pseudonym}`
        : activeMission.intervenant.pseudonym
    : '—';

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {visibleMissions.length === 0 ? (
              <span className="text-xs font-semibold text-neutral-500">
                {t('common.noResults')}
              </span>
            ) : (
              visibleMissions.map((m) => (
                <Button
                  key={m.id}
                  size="sm"
                  variant={m.id === activeMissionId ? 'secondary' : 'outline'}
                  onClick={() => navigate(`/messages/${m.id}`)}
                >
                  {m.reference} · {m.request.title}
                </Button>
              ))
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {canInteractWithMission && activeMissionId && (
              <>
                <Link to={`/call/${activeMissionId}?kind=audio`}>
                  <Button size="sm" variant="outline">
                    <Phone className="h-4 w-4" />
                    {t('missions.callAudioBtn')}
                  </Button>
                </Link>
                <Link to={`/call/${activeMissionId}?kind=video`}>
                  <Button size="sm" variant="outline">
                    <Video className="h-4 w-4" />
                    {t('missions.callVideoBtn')}
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        <ContactGuardNotice message={t('messaging.maskNotice')} />

        <Card className="flex h-[62vh] flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 pb-3 dark:border-white/10">
            <h1 className="text-lg font-extrabold">
              {t('messaging.chatWith', { name: peerName })}
            </h1>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={selectionMode ? 'secondary' : 'outline'}
                disabled={!canInteractWithMission}
                onClick={toggleSelectionMode}
              >
                <CheckSquare className="h-3.5 w-3.5" />
                {selectionMode ? t('common.cancel') : t('extra.selectMessages')}
              </Button>

              {canViewBackup && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canInteractWithMission}
                  onClick={() => setBackupOpen(true)}
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#f94e06]" />
                  {t('extra.messageBackupBtn')}
                </Button>
              )}
            </div>
          </div>

          {selectionMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/10 bg-black/5 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/5">
              <span className="font-bold">
                {t('extra.selectedCount', { count: selectedMessages.length })}
              </span>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={selectedMessages.length === 0}
                  onClick={() => void handleCopySelected()}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {t('extra.copySelected')}
                </Button>
                {selectedWithPhotos.length > 0 && (
                  <Button size="sm" variant="outline" onClick={handleDownloadSelectedPhotos}>
                    <Download className="h-3.5 w-3.5" />
                    {t('extra.downloadSelectedPhotos', { count: selectedWithPhotos.length })}
                  </Button>
                )}
                {deletableSelected.length > 0 && (
                  <Button size="sm" variant="danger" onClick={() => setBatchDeleteOpen(true)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('extra.deleteSelected', { count: deletableSelected.length })}
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {!activeMissionId ? (
              <p className="py-6 text-center text-sm text-neutral-500">
                {t('messaging.noMissionConversation')}
              </p>
            ) : isMissionInaccessible || isMessagesError ? (
              <p className="py-6 text-center text-sm text-neutral-500">
                {t('messaging.missionUnavailable')}
              </p>
            ) : isMessagesLoading ? (
              <p className="py-6 text-center text-sm text-neutral-500">{t('common.loading')}</p>
            ) : filteredMessages.length === 0 ? (
              <p className="py-6 text-center text-sm text-neutral-500">{t('common.noResults')}</p>
            ) : (
              filteredMessages.map((msg) => {
                const isMine = msg.sender.id === user?.id;
                const moderated = msg.moderation_action !== 'allowed';
                const isDeleted = Boolean(msg.deleted_at);
                const isEdited = Boolean(msg.edited_at) && !isDeleted;
                const canManage = isMine && !isDeleted && !moderated;
                const isEditing = editingId === msg.id;
                const isConfirmingDelete = confirmDeleteId === msg.id;
                const isSelected = selectedIds.includes(msg.id);

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex max-w-[88%] items-start gap-2">
                      {selectionMode && !isDeleted && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelected(msg.id)}
                          aria-label={`${t('extra.selectMessages')} ${msg.id}`}
                          className="mt-3 h-4 w-4 shrink-0 cursor-pointer accent-[#f94e06]"
                        />
                      )}

                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-sm ${
                          isDeleted
                            ? 'border border-dashed border-black/20 bg-transparent text-neutral-500 dark:border-white/20'
                            : moderated
                              ? 'border border-amber-500/50 bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100'
                              : isMine
                                ? 'bg-[#0b0b0b] text-white dark:bg-[#f94e06]'
                                : 'bg-[#cce5cf]/60 text-[#0b0b0b] dark:bg-white/10 dark:text-white'
                        } ${isSelected ? 'ring-2 ring-[#f94e06]' : ''}`}
                      >
                        <p className="mb-0.5 text-[11px] font-bold opacity-75">
                          {msg.sender.pseudonym}
                        </p>

                        {isDeleted ? (
                          <p className="italic">
                            {t('messaging.deleted', { defaultValue: 'Message supprimé' })}
                          </p>
                        ) : isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void saveEdit(msg.id);
                                }
                                if (e.key === 'Escape') cancelEdit();
                              }}
                              autoFocus
                              aria-label={t('messaging.edit', { defaultValue: 'Modifier' })}
                              className="w-full rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-sm text-[#0b0b0b]"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => void saveEdit(msg.id)}
                                disabled={editMutation.isPending || !editDraft.trim()}
                                className="cursor-pointer rounded-lg bg-[#f94e06] px-2.5 py-1 text-xs font-bold text-white disabled:opacity-60"
                              >
                                {t('common.save', { defaultValue: 'Enregistrer' })}
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                className="cursor-pointer rounded-lg border border-white/40 px-2.5 py-1 text-xs font-semibold"
                              >
                                {t('common.cancel')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap break-words">{msg.body_filtered}</p>
                        )}

                        {moderated && !isDeleted && (
                          <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                            <span>{msg.moderation_reason ?? t('messaging.blockedReason')}</span>
                          </p>
                        )}

                        {(() => {
                          const safeAttachment = sanitizeSafeUrl(msg.attachment_url);
                          if (!safeAttachment || isDeleted) return null;
                          return (
                            <div className="mt-2 space-y-1.5">
                              <img
                                src={safeAttachment}
                                alt={msg.sender.pseudonym}
                                className="max-h-40 rounded-lg object-cover"
                              />
                              <a
                                href={safeAttachment}
                                download={`photo-${msg.id}.${imageExtensionFromUrl(safeAttachment)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2"
                              >
                                <Download className="h-3.5 w-3.5" />
                                {t('messaging.download', { defaultValue: 'Télécharger' })}
                              </a>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <span className="mt-1 inline-flex items-center gap-1.5 text-[10px] text-neutral-500">
                      {formatShortDate(msg.created_at)}
                      {isEdited && (
                        <em>· {t('messaging.edited', { defaultValue: 'modifié' })}</em>
                      )}
                      {isMine &&
                        !isDeleted &&
                        (msg.status === 'read' ? (
                          <CheckCheck className="h-3 w-3 text-[#f94e06]" />
                        ) : (
                          <Check className="h-3 w-3" />
                        ))}
                      {!selectionMode && canManage && !isEditing && !isConfirmingDelete && (
                        <button
                          type="button"
                          onClick={() => setMenuId(menuId === msg.id ? null : msg.id)}
                          aria-label={t('messaging.options', { defaultValue: 'Options' })}
                          className="cursor-pointer rounded-md p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>

                    {!selectionMode &&
                      canManage &&
                      menuId === msg.id &&
                      !isEditing &&
                      !isConfirmingDelete && (
                        <div className="mt-1 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(msg.id, msg.body_filtered)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-black/15 px-2 py-1 text-[11px] font-semibold hover:border-[#f94e06] dark:border-white/15"
                          >
                            <Pencil className="h-3 w-3" />
                            {t('messaging.edit', { defaultValue: 'Modifier' })}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMenuId(null);
                              setConfirmDeleteId(msg.id);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-black/15 px-2 py-1 text-[11px] font-semibold text-red-700 hover:border-red-600 dark:border-white/15"
                          >
                            <Trash2 className="h-3 w-3" />
                            {t('messaging.delete', { defaultValue: 'Supprimer' })}
                          </button>
                        </div>
                      )}

                    {isConfirmingDelete && (
                      <div className="mt-1 flex items-center gap-2 text-[11px]">
                        <span className="font-semibold">
                          {t('messaging.deleteConfirm', {
                            defaultValue: 'Supprimer ce message ?',
                          })}
                        </span>
                        <button
                          type="button"
                          onClick={() => void confirmDelete(msg.id)}
                          disabled={deleteMutation.isPending}
                          className="cursor-pointer rounded-lg bg-red-600 px-2 py-1 font-bold text-white disabled:opacity-60"
                        >
                          {t('common.yes', { defaultValue: 'Oui' })}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="cursor-pointer rounded-lg border border-black/15 px-2 py-1 font-semibold dark:border-white/15"
                        >
                          {t('common.no', { defaultValue: 'Non' })}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {queuedLocal.map((qText, i) => (
              <div key={i} className="flex flex-col items-end opacity-75">
                <div className="max-w-[80%] rounded-2xl border border-dashed border-black/30 px-3.5 py-2 text-sm">
                  {qText}
                </div>
                <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-amber-700">
                  <Clock className="h-3 w-3" />
                  {t('common.offlineActionQueued')}
                </span>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSend}
            className="space-y-2 border-t border-black/10 pt-3 dark:border-white/10"
          >
            {attachment && (
              <div className="flex items-center gap-3 rounded-xl border border-black/10 p-2 dark:border-white/10">
                <img
                  src={attachment}
                  alt={attachmentName || 'attachment'}
                  className="h-16 w-16 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">{attachmentName}</p>
                  <p className="text-[11px] text-neutral-500">
                    {t('messaging.readyToSend', { defaultValue: 'Prête à être envoyée' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={clearAttachment}
                  className="cursor-pointer text-xs font-semibold text-red-700"
                >
                  {t('common.cancel')}
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <label
                className={`inline-flex items-center justify-center rounded-xl border border-black/15 p-2.5 dark:border-white/15 ${
                  canInteractWithMission
                    ? 'cursor-pointer hover:border-[#f94e06]'
                    : 'cursor-not-allowed opacity-50'
                }`}
              >
                <ImagePlus className="h-4 w-4 text-[#f94e06]" />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={!canInteractWithMission}
                  className="sr-only"
                  onChange={handleImageAttach}
                />
              </label>

              <input
                type="text"
                value={draft}
                disabled={!canInteractWithMission}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t('messaging.placeholder')}
                aria-label={t('messaging.placeholder')}
                className="flex-1 rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-[#0b0b0b] disabled:opacity-60 dark:border-white/15 dark:bg-[#0c120e] dark:text-white"
              />

              <Button
                type="submit"
                disabled={!canInteractWithMission}
                loading={sendMutation.isPending}
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">{t('messaging.send')}</span>
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <ConfirmDialog
        open={batchDeleteOpen}
        title={t('extra.batchDeleteTitle')}
        description={t('extra.batchDeleteDesc', { count: deletableSelected.length })}
        confirmLabel={t('extra.deleteSelected', { count: deletableSelected.length })}
        danger
        loading={batchDeleting}
        onCancel={() => setBatchDeleteOpen(false)}
        onConfirm={() => void handleBatchDelete()}
      />

      <MessageBackupModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        missionId={activeMissionId}
        missionReference={
          activeMission?.reference ?? (activeMissionId ? `#${activeMissionId}` : '—')
        }
      />
    </AppShell>
  );
}
