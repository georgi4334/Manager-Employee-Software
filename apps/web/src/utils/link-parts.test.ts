import { describe, expect, it } from 'vitest';
import { linkParts } from './link-parts';

const links = (text: string) =>
  linkParts(text).flatMap((part) => ('href' in part ? [part.text] : []));
const whole = (text: string) =>
  linkParts(text)
    .map((part) => part.text)
    .join('');

describe('linkParts', () => {
  it('finds web addresses and keeps the text around them', () => {
    expect(linkParts('See https://docs.acme.eu/login now')).toEqual([
      { text: 'See ' },
      { text: 'https://docs.acme.eu/login', href: 'https://docs.acme.eu/login' },
      { text: ' now' },
    ]);
    expect(linkParts('No address')).toEqual([{ text: 'No address' }]);
    expect(linkParts('')).toEqual([]);
  });

  it.each([
    ['Look at https://acme.eu/a.', 'https://acme.eu/a'],
    ['Is it https://acme.eu/a?', 'https://acme.eu/a'],
    ['(see https://acme.eu/a)', 'https://acme.eu/a'],
    ['(https://acme.eu/a).', 'https://acme.eu/a'],
    ['https://acme.eu/wiki/Login_(web)', 'https://acme.eu/wiki/Login_(web)'],
    ['https://acme.eu/?q=a,b&c=1#top, right', 'https://acme.eu/?q=a,b&c=1#top'],
    ['“https://acme.eu/a”', 'https://acme.eu/a'],
    ['HTTP://ACME.EU/a', 'HTTP://ACME.EU/a'],
  ])('%s', (text, address) => {
    expect(links(text)).toEqual([address]);
    expect(whole(text)).toBe(text);
  });

  it('finds several, also over line breaks', () => {
    expect(links('https://a.eu\nhttp://b.eu/x https://c.eu')).toEqual([
      'https://a.eu',
      'http://b.eu/x',
      'https://c.eu',
    ]);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'ftp://acme.eu/file',
    'mailto:mia@acme.eu',
    'www.acme.eu',
    'https://',
    'https://)',
    'xhttps://acme.eu',
    '//acme.eu/x',
  ])('leaves %s as text', (text) => {
    expect(links(text)).toEqual([]);
    expect(whole(text)).toBe(text);
  });

  it('never lets markup into an address', () => {
    const text = 'https://acme.eu/"><img src=x onerror=alert(1)>';
    expect(links(text)).toEqual(['https://acme.eu/']);
    expect(whole(text)).toBe(text);
  });
});
