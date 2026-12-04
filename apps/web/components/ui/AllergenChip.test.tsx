import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import en from '@/messages/en.json';
import sv from '@/messages/sv.json';
import { AllergenChip } from './AllergenChip';

const renderIn = (locale: 'en' | 'sv', ui: React.ReactNode) =>
  render(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : sv}>
      {ui}
    </NextIntlClientProvider>,
  );

describe('AllergenChip', () => {
  it('states the severity in words, never by colour alone', () => {
    renderIn('en', <AllergenChip code="peanuts" severity="severe" />);
    expect(screen.getByText('Peanuts: Severe allergy')).toBeTruthy();
  });

  it('pairs every severity with an icon', () => {
    const { container } = renderIn('sv', <AllergenChip code="milk" severity="allergy" />);
    expect(screen.getByText('Mjölk: Allergi')).toBeTruthy();
    expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('uses the non-themeable safety tokens', () => {
    const { container } = renderIn('en', <AllergenChip code="fish" severity="severe" />);
    expect(container.firstElementChild!.className).toContain('bg-allergen-severe');
  });
});
