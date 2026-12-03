import React from 'react';
import { useTranslation } from 'react-i18next';

export function BrandMark({ light = false }: { light?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f94e06] text-base font-black text-white shadow-xs"
      >
        R
      </span>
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
