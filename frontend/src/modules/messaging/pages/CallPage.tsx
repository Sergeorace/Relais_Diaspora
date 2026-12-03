import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Mic, MicOff, PhoneOff, Volume2, MessageSquare, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/ui/Button';
import { connectLiveKitCall } from '../../../services/livekit';
import { useCallTokenMutation } from '../api/useMessagingQueries';

export function CallPage() {
  const { missionId: rawId } = useParams();
  const missionId = Number(rawId) || 1042;
  const [searchParams] = useSearchParams();
  const kind = searchParams.get('kind') === 'video' ? 'video' : 'audio';
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tokenMutation = useCallTokenMutation(missionId);

  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let conn: Awaited<ReturnType<typeof connectLiveKitCall>> | null = null;
    const init = async () => {
      try {
        const res = await tokenMutation.mutateAsync(kind);
        conn = await connectLiveKitCall(res.ws_url, res.token);
      } catch {
        // Fallback preview state when offline / mocked
      }
    };
    void init();

    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      window.clearInterval(timer);
      void conn?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missionId, kind]);

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  return (
    <div className="flex min-h-screen flex-col items-center justify-between bg-[#0b0b0b] p-6 text-white">
      <div className="flex w-full max-w-md items-center justify-between text-xs text-neutral-300">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#f94e06]" />
          {kind === 'video' ? t('messaging.callVideoConnected') : t('messaging.callConnected')}
        </span>
        <span className="font-mono font-bold">
          {mins}:{secs}
        </span>
      </div>

      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#f94e06] text-4xl font-black text-white shadow-2xl ring-8 ring-white/10">
          K
        </div>
        <div>
          <h1 className="text-2xl font-extrabold">Intervenant K.</h1>
          <p className="mt-1 text-xs text-neutral-400">
            #{missionId} · {t('messaging.callPrivacy')}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button variant="outlineDark" onClick={() => setMuted((v) => !v)}>
          {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          {t('messaging.mute')}
        </Button>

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

        <Button variant="danger" onClick={() => navigate(`/missions/${missionId}`)}>
          <PhoneOff className="h-4 w-4" />
          {t('messaging.hangup')}
        </Button>
      </div>
    </div>
  );
}
