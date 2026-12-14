import React from 'react';
import { MapPin, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface ZoneMapProps {
  mode: 'fuzzy' | 'route' | 'missions';
  zoneLabel: string;
  secondaryLabel?: string;
  pins?: Array<{ id: number; label: string; amountLabel: string }>;
  onSelectPin?: (id: number) => void;
}

/** Deterministic, privacy-preserving SVG position for a zone label inside the 420x140 map. */
function computePinPosition(label: string, index: number, total: number): { cx: number; cy: number } {
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) {
    hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
  }

  const paddingX = 64;
  const usableWidth = 420 - paddingX * 2;
  const baseX = total <= 1 ? 210 : paddingX + (index * usableWidth) / (total - 1);
  const jitterX = ((hash % 21) - 10);
  const cx = Math.max(44, Math.min(376, Math.round(baseX + (total > 1 ? jitterX : 0))));
  const cy = 38 + (hash % 54) + ((index % 2) === 0 ? 0 : 8);

  return { cx, cy: Math.min(104, cy) };
}

export function ZoneMap({ mode, zoneLabel, secondaryLabel, pins = [], onSelectPin }: ZoneMapProps) {
  const { t } = useTranslation();

  return (
    <div className="relative overflow-hidden rounded-2xl border border-black/10 bg-[#e8f4ea] p-4 dark:border-white/10 dark:bg-[#101c14]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0b0b0b] dark:text-neutral-200">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#f94e06]" />
          <span>{zoneLabel}</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/85 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700 dark:bg-black/40 dark:text-neutral-300">
          <ShieldCheck className="h-3 w-3 shrink-0 text-[#f94e06]" />
          <span>
            {mode === 'fuzzy' ? t('requests.housePrivacyNotice') : t('common.neverShared')}
          </span>
        </span>
      </div>

      <svg
        viewBox="0 0 420 140"
        role="img"
        aria-label={zoneLabel}
        className="h-36 w-full rounded-xl bg-[#dceee0] dark:bg-[#16271b]"
      >
        {/* Subtle street grid */}
        <g stroke="currentColor" className="text-black/8 dark:text-white/10" strokeWidth="1">
          <line x1="0" y1="35" x2="420" y2="35" />
          <line x1="0" y1="75" x2="420" y2="75" />
          <line x1="0" y1="112" x2="420" y2="112" />
          <line x1="80" y1="0" x2="80" y2="140" />
          <line x1="190" y1="0" x2="190" y2="140" />
          <line x1="310" y1="0" x2="310" y2="140" />
        </g>

        {mode === 'fuzzy' && (
          <g>
            <circle
              cx="210"
              cy="70"
              r="46"
              fill="#f94e06"
              fillOpacity="0.16"
              stroke="#f94e06"
              strokeDasharray="5 4"
              strokeWidth="2"
            />
            <circle cx="210" cy="70" r="9" fill="#f94e06" />
          </g>
        )}

        {mode === 'route' && (
          <g>
            <path
              d="M 75 96 Q 210 24 345 58"
              fill="none"
              stroke="#0b0b0b"
              strokeWidth="2.5"
              strokeDasharray="6 5"
              className="dark:stroke-white"
            />
            <circle cx="75" cy="96" r="7" fill="#0b0b0b" className="dark:fill-white" />
            <circle cx="215" cy="52" r="9" fill="#f94e06" />
            <circle cx="345" cy="58" r="7" fill="#0f766e" />
            <text x="58" y="122" fontSize="10" fill="currentColor" fontWeight="600">
              {zoneLabel}
            </text>
            {secondaryLabel && (
              <text x="290" y="82" fontSize="10" fill="currentColor" fontWeight="600">
                {secondaryLabel}
              </text>
            )}
          </g>
        )}

        {mode === 'missions' &&
          (pins.length === 0 ? (
            <text
              x="210"
              y="74"
              textAnchor="middle"
              fontSize="11"
              fill="currentColor"
              className="fill-neutral-500 dark:fill-neutral-400"
              fontWeight="600"
            >
              {t('common.noResults')}
            </text>
          ) : (
            <g>
              {pins.map((pin, index) => {
                const { cx, cy } = computePinPosition(pin.label, index, pins.length);
                const shortLabel = pin.label.split(',')[0].trim().slice(0, 18);
                return (
                  <g
                    key={pin.id}
                    role={onSelectPin ? 'button' : undefined}
                    tabIndex={onSelectPin ? 0 : undefined}
                    aria-label={`${pin.label} — ${pin.amountLabel}`}
                    className={onSelectPin ? 'cursor-pointer focus:outline-none' : undefined}
                    onClick={() => onSelectPin?.(pin.id)}
                    onKeyDown={(e) => {
                      if (onSelectPin && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        onSelectPin(pin.id);
                      }
                    }}
                  >
                    <title>{`${pin.label} · ${pin.amountLabel}`}</title>
                    <circle
                      cx={cx}
                      cy={cy}
                      r="18"
                      fill="#f94e06"
                      fillOpacity="0.16"
                      stroke="#f94e06"
                      strokeDasharray="3 3"
                      strokeWidth="1.2"
                    />
                    <circle cx={cx} cy={cy} r="7" fill="#f94e06" />
                    <text
                      x={cx}
                      y={cy + 28}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="currentColor"
                      fontWeight="600"
                    >
                      {shortLabel}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}
      </svg>

      {mode === 'missions' && pins.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {pins.map((pin) => (
            <button
              key={pin.id}
              type="button"
              onClick={() => onSelectPin?.(pin.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/15 bg-white px-3 py-1 text-xs font-semibold text-[#0b0b0b] hover:border-[#f94e06] dark:border-white/15 dark:bg-[#151e18] dark:text-white cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-[#f94e06]" />
              <span>{pin.label}</span>
              <span className="text-[#f94e06]">{pin.amountLabel}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
