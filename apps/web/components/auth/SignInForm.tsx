'use client';

import { useTranslations } from 'next-intl';
import { EmailCodeSignIn } from './EmailCodeSignIn';

/** The sign-in page's form: once signed in, on to the member's trips (or where they were going). */
export function SignInForm({ locale, next }: { locale: string; next: string }) {
  const t = useTranslations('signIn');
  return (
    <EmailCodeSignIn
      locale={locale}
      intro={
        <div className="flex flex-col gap-2 text-center">
          <h1 className="text-3xl font-extrabold text-text">{t('title')}</h1>
          <p className="text-text-muted">{t('body')}</p>
        </div>
      }
      onSignedIn={() => {
        // A full load, so every server component sees the new session.
        window.location.assign(next);
      }}
    />
  );
}
