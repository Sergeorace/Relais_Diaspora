import React from 'react';
import { Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function ContactGuardNotice({ message }: { message?: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-[#f94e06]/20 bg-[#fcebe5] px-3.5 py-2.5 text-xs font-medium text-[#0b0b0b] dark:border-[#ff5d1a]/30 dark:bg-[#ff5d1a]/15 dark:text-neutral-100">
      <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#f94e06]" />
      <span>{message ?? t('requests.safetyNotice')}</span>
    </div>
  );
}
