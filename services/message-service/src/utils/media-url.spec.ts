import { isOwnMediaUrl } from './media-url';

describe('isOwnMediaUrl', () => {
  const base = 'http://localhost:9000/whispr-media/';

  it.each([`${base}photo.png`, `${base}2026/12/photo-1.png`])('accepte %s', (url) => {
    expect(isOwnMediaUrl(url, base)).toBe(true);
  });

  it('fonctionne aussi si la base n’a pas de "/" final', () => {
    expect(isOwnMediaUrl(`${base}photo.png`, base.slice(0, -1))).toBe(true);
    expect(isOwnMediaUrl('http://localhost:9000/whispr-media-pirate/x.png', base.slice(0, -1))).toBe(false);
  });

  it.each([
    'https://pirate.com/photo.png',
    'http://localhost:9000.pirate.com/whispr-media/x.png',
    'http://localhost:9000@pirate.com/whispr-media/x.png',
    'http://localhost:9000/autre-bucket/x.png',
    `${base}../autre-bucket/x.png`,
    `${base}..%2Fautre-bucket/x.png`,
    `${base}x.png?redirect=https://pirate.com`,
    'javascript:alert(1)',
    'photo.png',
    base,
    '',
  ])('refuse %s', (url) => {
    expect(isOwnMediaUrl(url, base)).toBe(false);
  });
});
