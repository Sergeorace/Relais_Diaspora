import React from 'react';
import { Check } from 'lucide-react';

export interface TimelineStep {
  key: string;
  label: string;
}

export function StatusTimeline({ steps, activeKey }: { steps: TimelineStep[]; activeKey: string }) {
  const activeIdx = Math.max(
    0,
    steps.findIndex((s) => s.key === activeKey)
  );

  return (
    <ol className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:justify-between">
      {steps.map((step, index) => {
        const done = index < activeIdx;
        const current = index === activeIdx;
        return (
          <li key={step.key} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                done
                  ? 'bg-[#0b0b0b] text-white dark:bg-emerald-500 dark:text-black'
                  : current
                    ? 'bg-[#f94e06] text-white ring-4 ring-[#f94e06]/20'
                    : 'bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400'
              }`}
            >
              {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
            </span>
            <span
              className={`text-xs font-medium ${
                current
                  ? 'font-bold text-[#0b0b0b] dark:text-white'
                  : done
                    ? 'text-neutral-800 dark:text-neutral-200'
                    : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
