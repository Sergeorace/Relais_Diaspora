import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ImagePlus,
  Phone,
  Send,
  ShieldAlert,
  Video,
  Check,
  CheckCheck,
  Clock,
  Download,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../../../components/layout/AppShell';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { ContactGuardNotice } from '../../../components/shared/ContactGuardNotice';
import { compressAndStripExif } from '../../../lib/imageCompression';
import { formatShortDate, matchesSearch } from '../../../lib/format';
import { useAppStore } from '../../../lib/store';
import { useOfflineQueue } from '../../../hooks/useOfflineQueue';
import { useMissions } from '../../missions';
import {
  useDeleteMessageMutation,
  useEditMessageMutation,
  useMissionMessages,
  useSendMessageMutation,
} from '../api/useMessagingQueries';

export function ChatPage() {
  const { missionId: rawId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.currentUser);
  const searchQuery = useAppStore((s) => s.searchQuery);
  const showToast = useAppStore((s) => s.showToast);
  const { online, queueAction } = useOfflineQueue();

  const { data: missions } = useMissions();
  const activeMissionId = Number(rawId) || missions?.[0]?.id || 1042;
  const activeMission = missions?.find((m) => m.id === activeMissionId);

  const { data: messages = [] } = useMissionMessages(activeMissionId);
  const sendMutation = useSendMessageMutation(activeMissionId);
  const editMutation = useEditMessageMutation(activeMissionId);
  const deleteMutation = useDeleteMessageMutation(activeMissionId);

  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState('');
  const [queuedLocal, setQueuedLocal] = useState<string[]>([]);
  const [menuId, setMenuId] = useState<number | string | null>(null);
  const [editingId, setEditingId] = useState<number | string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length, queuedLocal.length]);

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
      // Permet de re-sélectionner le même fichier après l'avoir annulé
      input.value = '';
    }
  };

  const clearAttachment = () => {
    setAttachment(null);
    setAttachmentName('');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const filteredMissions = (missions ?? []).filter((m) =>
    matchesSearch(
      searchQuery,
      m.reference,
      m.request.title,
      m.intervenant.pseudonym,
      m.client.pseudonym
    )
  );
  const visibleMissions = filteredMissions.length > 0 ? filteredMissions : (missions ?? []);
  const filteredMessages = searchQuery
    ? messages.filter((msg) =>
      matchesSearch(searchQuery, msg.body_filtered, msg.sender.pseudonym, msg.moderation_reason)
    )
    : messages;

  const peerName = activeMission
    ? user?.role === 'intervenant'
      ? activeMission.client.pseudonym
      : activeMission.intervenant.pseudonym
    : 'Intervenant K.';

  return (
    <AppShell>
      <div className="space-y-4">
        {/* Mission selector tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {visibleMissions.map((m) => (
              <Button
                key={m.id}
                size="sm"
                variant={m.id === activeMissionId ? 'secondary' : 'outline'}
                onClick={() => navigate(`/messages/${m.id}`)}
              >
                {m.reference} · {m.request.title}
              </Button>
            ))}
          </div>

          <div className="flex gap-2">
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
          </div>
        </div>

        <ContactGuardNotice message={t('messaging.maskNotice')} />

        <Card className="flex h-[62vh] flex-col justify-between gap-4">
          <div className="border-b border-black/10 pb-3 dark:border-white/10">
            <h1 className="text-lg font-extrabold">
              {t('messaging.chatWith', { name: peerName })}
            </h1>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {filteredMessages.length === 0 ? (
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

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ${isDeleted
                          ? 'border border-dashed border-black/20 bg-transparent text-neutral-500 dark:border-white/20'
                          : moderated
                            ? 'border border-amber-500/50 bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100'
                            : isMine
                              ? 'bg-[#0b0b0b] text-white dark:bg-[#f94e06]'
                              : 'bg-[#cce5cf]/60 text-[#0b0b0b] dark:bg-white/10 dark:text-white'
                        }`}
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
                              className="rounded-lg bg-[#f94e06] px-2.5 py-1 text-xs font-bold text-white disabled:opacity-60 cursor-pointer"
                            >
                              {t('common.save', { defaultValue: 'Enregistrer' })}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              className="rounded-lg border border-white/40 px-2.5 py-1 text-xs font-semibold cursor-pointer"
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

                      {msg.attachment_url && !isDeleted && (
                        <div className="mt-2 space-y-1.5">
                          <img
                            src={msg.attachment_url}
                            alt={msg.sender.pseudonym}
                            className="max-h-40 rounded-lg object-cover"
                          />
                          <a
                            href={msg.attachment_url}
                            download={`photo-${msg.id}.jpg`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {t('messaging.download', { defaultValue: 'Télécharger' })}
                          </a>
                        </div>
                      )}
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
                      {canManage && !isEditing && !isConfirmingDelete && (
                        <button
                          type="button"
                          onClick={() => setMenuId(menuId === msg.id ? null : msg.id)}
                          aria-label={t('messaging.options', { defaultValue: 'Options' })}
                          className="rounded-md p-0.5 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                        >
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>

                    {canManage && menuId === msg.id && !isEditing && !isConfirmingDelete && (
                      <div className="mt-1 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(msg.id, msg.body_filtered)}
                          className="inline-flex items-center gap-1 rounded-lg border border-black/15 px-2 py-1 text-[11px] font-semibold hover:border-[#f94e06] dark:border-white/15 cursor-pointer"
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
                          className="inline-flex items-center gap-1 rounded-lg border border-black/15 px-2 py-1 text-[11px] font-semibold text-red-700 hover:border-red-600 dark:border-white/15 cursor-pointer"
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
                          className="rounded-lg bg-red-600 px-2 py-1 font-bold text-white disabled:opacity-60 cursor-pointer"
                        >
                          {t('common.yes', { defaultValue: 'Oui' })}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-black/15 px-2 py-1 font-semibold dark:border-white/15 cursor-pointer"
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
                  className="text-xs font-semibold text-red-700 cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-black/15 p-2.5 hover:border-[#f94e06] dark:border-white/15">
                <ImagePlus className="h-4 w-4 text-[#f94e06]" />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleImageAttach}
                />
              </label>

              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t('messaging.placeholder')}
                aria-label={t('messaging.placeholder')}
                className="flex-1 rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-[#0b0b0b] dark:border-white/15 dark:bg-[#0c120e] dark:text-white"
              />

              <Button type="submit" loading={sendMutation.isPending}>
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">{t('messaging.send')}</span>
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}