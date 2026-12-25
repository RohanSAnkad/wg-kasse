import { describe, expect, it } from 'vitest';
import { messages, translate } from './i18n';

describe('i18n', () => {
  it('has a German translation for every English key, and nothing extra', () => {
    expect(Object.keys(messages.de).sort()).toEqual(Object.keys(messages.en).sort());
    for (const value of Object.values(messages.de)) expect(value.trim()).not.toBe('');
  });

  it('uses the same placeholders in both languages', () => {
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(messages.en) as (keyof typeof messages.en)[]) {
      expect(placeholders(messages.de[key]), key).toEqual(placeholders(messages.en[key]));
    }
  });

  it('fills placeholders', () => {
    expect(translate('de', 'pays', { from: 'Ben', to: 'Anna' })).toBe('Ben zahlt an Anna');
  });
});
