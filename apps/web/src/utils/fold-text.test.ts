import { describe, expect, it } from 'vitest';
import { foldText } from './fold-text';

describe('foldText', () => {
  it('ignores case, accents and spaces around', () => {
    expect(foldText('  Ünal Çelik ')).toBe('unal celik');
    expect(foldText('ИВА')).toBe('ива');
    expect(foldText('Йордан')).toBe('иордан');
  });

  it('keeps other characters apart', () => {
    expect(foldText('C#')).not.toBe(foldText('C++'));
    expect(foldText('')).toBe('');
  });
});
