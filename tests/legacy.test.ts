import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { info } from '../dist/index.js';

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

function mockFetch(handler: (url: string) => Response): string[] {
  const urls: string[] = [];
  globalThis.fetch = (async (url: unknown) => {
    urls.push(String(url));
    return handler(String(url));
  }) as typeof fetch;
  return urls;
}

const page =
  '<div class="list-container"><h3 class="title" data-timestamp="1">t</h3><ol class="trend-card__list">' +
  '<li><a href="/x" class="trend-link">#X</a></li></ol></div>';

test("info('TEST#TICKET') devolve tweet sem usar a rede", async () => {
  const urls = mockFetch(() => new Response(''));
  const result = await info('TEST#TICKET');
  assert.ok(result.tweet.length > 0);
  assert.equal(urls.length, 0);
});

test('região desconhecida cai em worldwide, como na 1.x', async () => {
  mockFetch(() => new Response(page));
  const result = await info('atlantida');
  assert.equal(result.location, 'worldwide');
  assert.ok(result.dev_msg);
  assert.deepEqual(result.tweet[0], { url: '/x', trend: '#X', count: '0K', countraw: '0' });
});
