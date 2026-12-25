import { describe, expect, it } from 'vitest';
import { withEnglishSafetyTerms } from './safetyTerms';

const en = {
  allergens: {
    label: '{allergen}: {severity}',
    codes: { peanuts: 'Peanuts', milk: 'Milk' },
    severity: { severe: 'Severe allergy' },
  },
  diets: { vegan: 'Vegan' },
  common: { save: 'Save' },
};
const fa = {
  allergens: {
    label: '{allergen}: {severity}',
    codes: { peanuts: 'بادام‌زمینی', milk: 'شیر' },
    severity: { severe: 'حساسیت شدید' },
  },
  diets: { vegan: 'وگان' },
  common: { save: 'ذخیره' },
};

describe('English beside the safety words', () => {
  it('adds the isolated English in a language nobody has reviewed', () => {
    const out = withEnglishSafetyTerms(fa, en, false);
    expect(out.allergens.codes.peanuts).toBe('بادام‌زمینی (⁨Peanuts⁩)');
    expect(out.allergens.severity.severe).toBe('حساسیت شدید (⁨Severe allergy⁩)');
    expect(out.diets.vegan).toBe('وگان (⁨Vegan⁩)');
  });

  it('leaves everything else, and the original catalogue, as it was', () => {
    const out = withEnglishSafetyTerms(fa, en, false);
    expect(out.common.save).toBe('ذخیره');
    expect(out.allergens.label).toBe('{allergen}: {severity}');
    expect(out.common).toBe(fa.common);
    expect(fa.allergens.codes.peanuts).toBe('بادام‌زمینی');
  });

  it('changes nothing in a reviewed language, or where the words are the same', () => {
    expect(withEnglishSafetyTerms(fa, en, true)).toBe(fa);
    expect(withEnglishSafetyTerms(en, en, true)).toBe(en);
    const same = withEnglishSafetyTerms({ ...fa, diets: { vegan: 'Vegan' } }, en, false);
    expect(same.diets.vegan).toBe('Vegan');
  });
});
