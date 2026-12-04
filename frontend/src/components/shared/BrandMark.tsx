import React from 'react';
import { useTranslation } from 'react-i18next';

export function BrandMark({ light = false }: { light?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <img
        src="/images/logo-diaspo.png"
        alt=""
        aria-hidden="true"
        width={40}
        height={40}
        className={`h-10 w-10 shrink-0 rounded-[24%] object-contain shadow-xs ${
          light ? 'ring-1 ring-white/20' : 'dark:ring-1 dark:ring-white/15'
        }`}
      />
      <span
        className={`text-base font-extrabold tracking-tight ${
          light ? 'text-white' : 'text-[#0b0b0b] dark:text-white'
        }`}
      >
        {t('brand')}
      </span>
    </span>
  );
}
