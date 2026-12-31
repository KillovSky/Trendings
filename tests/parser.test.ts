import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTimeline, parseFlat, dedupeTop } from '../dist/index.js';

/** Monta um bloco de linha do tempo válido do trends24.in, no formato real da página. */
function block(timestamp: number, items: Array<{ href: string; name: string; count?: string }>): string {
  const lis = items
    .map((it) => {
      const span = it.count ? `<span class="tweet-count" data-count="${it.count}">${it.count}</span>` : '';
      return `<li><a href="${it.href}" class="trend-link">${it.name}</a>${span}</li>`;
    })
    .join('');
  return `<div class="list-container"><h3 class="title" data-timestamp="${timestamp}">ts</h3><ol class="trend-card__list">${lis}</ol></div>`;
}

test('parseTimeline: extrai múltiplos blocos horários reais, na ordem mais-recente-primeiro', () => {
  const html =
    block(1000, [{ href: '/search?q=A', name: '#A', count: '1000' }]) +
    '<!-- ruído entre blocos -->' +
    block(2000, [
      { href: '/search?q=B', name: '#B', count: '2000' },
      { href: '/search?q=C', name: 'Sem contagem' },
    ]);

  const blocks = parseTimeline(html);

  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].timestampRaw, 2000, 'o bloco mais recente (timestamp maior) deve vir primeiro');
  assert.equal(blocks[0].trends.length, 2);
  assert.equal(blocks[0].trends[0].name, '#B');
  assert.equal(blocks[0].trends[0].countRaw, 2000);
  assert.equal(blocks[0].trends[1].count, null, 'trend sem <span> de contagem deve ter count null');
  assert.equal(blocks[1].timestampRaw, 1000);
});

test('parseTimeline: aceita a variante sem aspas nos atributos (o site já usou os dois estilos)', () => {
  const html = '<div class=list-container><h3 class=title data-timestamp=500>ts</h3><ol class=trend-card__list><li><a href="/x" class=trend-link>X</a></li></ol></div>';
  const blocks = parseTimeline(html);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].trends[0].name, 'X');
});

test('parseTimeline: HTML sem nenhum bloco reconhecível devolve array vazio, não lança exceção', () => {
  assert.deepEqual(parseTimeline('<html><body>nada aqui</body></html>'), []);
  assert.deepEqual(parseTimeline(''), []);
});

test('REGRESSÃO (correção de bug): um bloco malformado (sem </ol> de fechamento) é descartado, sem "engolir" o bloco seguinte', () => {
  // Bloco 1 nunca fecha o <ol>; bloco 2 é válido. A versão antiga do parser (regex
  // única com [\s\S]*? gulosa) continuava varrendo através do bloco 2 inteiro à
  // procura do primeiro </ol> da string toda, produzindo um único bloco
  // "Frankenstein" que misturava os dois e fazia o bloco 2 sumir do resultado.
  const malformedBlock =
    '<div class="list-container"><h3 class="title" data-timestamp="1">ts</h3><ol class="trend-card__list"><li>sem fechamento de ol';
  const html = malformedBlock + block(2, [{ href: '/z', name: 'Z' }]);

  const blocks = parseTimeline(html);

  assert.equal(blocks.length, 1, 'só o bloco válido (timestamp 2) deve ser reconhecido');
  assert.equal(blocks[0].timestampRaw, 2);
  assert.equal(blocks[0].trends[0].name, 'Z');
});

test('REGRESSÃO (ReDoS/CodeQL-style): parseTimeline não degrada para tempo quadrático em HTML adversarial sem fechamento', () => {
  // Muitas aberturas de bloco, nenhuma com </ol> de fechamento em lugar nenhum da
  // string — o pior caso conhecido para a regex antiga (crescimento O(n²)
  // confirmado experimentalmente: 2x o tamanho da entrada levava a ~4x o tempo).
  const openOnly = '<div class="list-container"><h3 class="title" data-timestamp="1">x</h3><ol class="trend-card__list">';
  const evil = openOnly.repeat(6000) + 'sem fechamento em lugar nenhum';

  const t0 = Date.now();
  const blocks = parseTimeline(evil);
  const elapsed = Date.now() - t0;

  assert.deepEqual(blocks, [], 'nenhum bloco tem </ol>, então nenhum deve ser reconhecido');
  assert.ok(elapsed < 1000, `parseTimeline deve ser aproximadamente linear, não deveria demorar >1s (levou ${elapsed}ms)`);
});

test('parseFlat: extrai trends de uma página sem estrutura de linha do tempo', () => {
  const html = '<a href="/search?q=A" class="trend-link">#A</a><span class="tweet-count" data-count="50">50</span><a href="/search?q=B" class="trend-link">#B</a>';
  const trends = parseFlat(html);
  assert.equal(trends.length, 2);
  assert.equal(trends[0].name, '#A');
  assert.equal(trends[0].countRaw, 50);
  assert.equal(trends[1].count, null);
});

test('dedupeTop: deduplica por nome mantendo a maior contagem conhecida, ordenado decrescente', () => {
  const trends = [
    { rank: 1, name: '#A', url: '/a', count: '10', countRaw: 10 },
    { rank: 2, name: '#B', url: '/b', count: '50', countRaw: 50 },
    { rank: 3, name: '#A', url: '/a', count: '30', countRaw: 30 },
  ];
  const top = dedupeTop(trends);
  assert.equal(top.length, 2);
  assert.equal(top[0].name, '#B');
  assert.equal(top[1].name, '#A');
  assert.equal(top[1].countRaw, 30, 'deve manter a maior contagem conhecida entre as duas ocorrências de #A');
});
