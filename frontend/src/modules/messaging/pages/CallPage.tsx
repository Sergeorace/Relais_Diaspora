import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Mic,
  MicOff,
  PhoneOff,
  Volume2,
  MessageSquare,
  ShieldCheck,
  Video,
  VideoOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/ui/Button';
import { useAppStore } from '../../../lib/store';
import { connectLiveKitCall, type LiveKitConnection } from '../../../services/livekit';
import { useMissionDetail } from '../../missions';
import { useCallTokenMutation } from '../api/useMessagingQueries';

export function CallPage() {
  const { missionId: rawId } = useParams();
  const missionId = Number(rawId) || 0;
  const [searchParams] = useSearchParams();
  const kind = searchParams.get('kind') === 'video' ? 'video' : 'audio';
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAppStore((s) => s.currentUser);
  const showToast = useAppStore((s) => s.showToast);

  const {
    data: mission,
    isLoading: missionLoading,
    isError: missionError,
  } = useMissionDetail(missionId || undefined);
  const tokenMutation = useCallTokenMutation(missionId);

  const connRef = useRef<LiveKitConnection | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  const [connected, setConnected] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(kind === 'video');
  const [speaker, setSpeaker] = useState(true);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!missionId || !mission) return;
    let cancelled = false;
    const init = async () => {
      try {
        const res = await tokenMutation.mutateAsync(kind);
        if (cancelled) return;
        const conn = await connectLiveKitCall(res.ws_url, res.token, kind);
        if (cancelled) {
          await conn.disconnect();
          return;
        }
        connRef.current = conn;
        setConnected(true);
        setIsFallback(conn.isMocked && import.meta.env.VITE_USE_MOCKS !== 'true');
        if (localVideoRef.current && conn.localStream) {
          localVideoRef.current.srcObject = conn.localStream;
        }
      } catch {
        if (!cancelled) {
          setConnected(true);
          setIsFallback(import.meta.env.VITE_USE_MOCKS !== 'true');
        }
      }
    };
    void init();

    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      void connRef.current?.disconnect();
      connRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missionId, kind, mission]);

  const toggleMute = async () => {
    const next = !muted;
    setMuted(next);
    await connRef.current?.setMicMuted(next);
  };

  const toggleCamera = async () => {
    const next = !cameraOn;
    setCameraOn(next);
    await connRef.current?.setCameraEnabled(next);
  };

  const handleHangup = async () => {
    await connRef.current?.disconnect();
    connRef.current = null;
    showToast(t('messaging.callEnded'), 'info');
    navigate(missionId ? `/missions/${missionId}` : '/missions');
  };

  const peerName = mission
    ? user?.role === 'intervenant'
      ? mission.client.pseudonym
      : user?.role === 'responsable' || user?.role === 'admin'
        ? `${mission.client.pseudonym} ↔ ${mission.intervenant.pseudonym}`
        : mission.intervenant.pseudonym
    : '—';

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  if (!missionId || (!missionLoading && (missionError || !mission))) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0b0b0b] p-6 text-center text-white">
        <ShieldCheck className="h-10 w-10 text-[#f94e06]" />
        <p className="max-w-md text-sm font-semibold text-neutral-200">
          {t('messaging.missionUnavailable')}
        </p>
        <Button variant="primary" onClick={() => navigate('/missions')}>
          {t('nav.missions')}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-between bg-[#0b0b0b] p-6 text-white">
      <div className="flex w-full max-w-2xl items-center justify-between text-xs text-neutral-300">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#f94e06]" />
          {!connected
            ? t('messaging.connecting')
            : kind === 'video'
              ? t('messaging.callVideoConnected')
              : t('messaging.callConnected')}
        </span>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold">
            {muted ? t('messaging.micMuted') : t('messaging.micActive')}
          </span>
          <span className="font-mono font-bold">
            {mins}:{secs}
          </span>
        </div>
      </div>

      <div className="relative flex w-full max-w-2xl flex-col items-center justify-center gap-5 py-6 text-center">
        {kind === 'video' ? (
          <div className="relative grid w-full gap-4 sm:grid-cols-2">
            <div className="flex aspect-video flex-col items-center justify-center rounded-3xl border border-white/15 bg-white/5 p-4">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#f94e06] text-3xl font-black text-white">
                {peerName[0] ?? '?'}
              </div>
              <p className="mt-3 font-bold">{peerName}</p>
            </div>
            <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-black">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`h-full w-full object-cover ${cameraOn ? 'opacity-100' : 'opacity-20'}`}
              />
              <span className="absolute bottom-2 left-3 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-semibold">
                {user?.pseudonym ?? 'Vous'}
              </span>
            </div>
          </div>
        ) : (
          <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#f94e06] text-4xl font-black text-white shadow-2xl ring-8 ring-white/10">
            {peerName[0] ?? '?'}
          </div>
        )}

        <div>
          <h1 className="text-2xl font-extrabold">{peerName}</h1>
          <p className="mt-1 text-xs text-neutral-400">
            #{missionId} · {t('messaging.callPrivacy')}
          </p>
          {isFallback && (
            <p
              role="status"
              className="mt-2 inline-block rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-semibold text-amber-300"
            >
              {t('messaging.callLocalFallback')}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button variant="outlineDark" onClick={() => void toggleMute()}>
          {muted ? <MicOff className="h-4 w-4 text-[#f94e06]" /> : <Mic className="h-4 w-4" />}
          {t('messaging.mute')}
        </Button>

        {kind === 'video' && (
          <Button variant="outlineDark" onClick={() => void toggleCamera()}>
            {cameraOn ? (
              <Video className="h-4 w-4" />
            ) : (
              <VideoOff className="h-4 w-4 text-[#f94e06]" />
            )}
            {t('messaging.camera')}
          </Button>
        )}

        <Button variant="outlineDark" onClick={() => setSpeaker((v) => !v)}>
          <Volume2 className="h-4 w-4" />
          {t('messaging.speaker')} {speaker ? 'ON' : 'OFF'}
        </Button>

        <Link to={`/messages/${missionId}`}>
          <Button variant="outlineDark">
            <MessageSquare className="h-4 w-4" />
            {t('messaging.messages')}
          </Button>
        </Link>

        <Button variant="danger" onClick={() => void handleHangup()}>
          <PhoneOff className="h-4 w-4" />
          {t('messaging.hangup')}
        </Button>
      </div>
    </div>
  );
}
