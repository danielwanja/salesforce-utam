import { describe, expect, it } from 'vitest';
import { By } from '@utam/core';
import { extractCssSelector } from './playwright-element.js';

describe('extractCssSelector', () => {
  it('extracts the selector string from a css locator', () => {
    expect(extractCssSelector(By.css('div.foo > span'))).toBe('div.foo > span');
  });

  it('accepts plain locator objects (cross-realm By instances)', () => {
    expect(
      extractCssSelector({ using: 'css selector', value: 'lightning-accordion' } as never)
    ).toBe('lightning-accordion');
  });

  it('rejects mobile locator strategies', () => {
    expect(() => extractCssSelector(By.accessibilityId('label'))).toThrow(/css selectors/);
  });
});
