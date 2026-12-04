import React from 'react';
import { useTranslation } from 'react-i18next';

export function BrandMark({ light = false }: { light?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center select-none">
      {light ? (
        <img
          src="/images/logo-diaspo-light.png"
          alt={t('brand')}
          width={44}
          height={44}
          className="h-11 w-11 shrink-0 object-contain"
        />
      ) : (
        <>
          <img
            src="/images/logo-diaspo.png"
            alt={t('brand')}
            width={44}
            height={44}
            className="h-11 w-11 shrink-0 object-contain dark:hidden"
          />
          <img
            src="/images/logo-diaspo-light.png"
            alt={t('brand')}
            width={44}
            height={44}
            className="hidden h-11 w-11 shrink-0 object-contain dark:block"
          />
        </>
      )}
    </span>
  );
}
