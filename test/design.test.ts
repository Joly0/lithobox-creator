import { describe, expect, it } from 'vitest';
import { classicUrl } from '../src/ui/design';

describe('classicUrl', () => {
  it('keeps the language folder and the share hash', () => {
    expect(classicUrl('/', '#s=box&p=abc')).toBe('/classic/#s=box&p=abc');
    expect(classicUrl('/de/', '')).toBe('/classic/de/');
    expect(classicUrl('/fr/lithophanie-boite/', '#s=box')).toBe('/classic/fr/#s=box');
  });
  it('opens the same shape page where classic has it, else the classic home', () => {
    expect(classicUrl('/lithophane-lamp/', '#s=cylinder')).toBe('/classic/lithophane-lamp/#s=cylinder');
    expect(classicUrl('/lithophane-arc/', '#s=arc')).toBe('/classic/#s=arc');
    expect(classicUrl('/de/', '')).toBe('/classic/de/');
  });
});
