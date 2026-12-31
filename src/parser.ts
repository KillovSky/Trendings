import type { TimelineBlock, Trend } from './types.js';

// Casa apenas a abertura do bloco. Capturar também o conteúdo com quantificador
// preguiçoso custa tempo quadrático (ReDoS) em HTML truncado e mistura blocos vizinhos.
const BLOCK_OPEN_RE =
  /<div class="?list-container"?><h3 class="?title"? data-timestamp="?([\d.]+)"?>([^<]*)<\/h3><ol class="?trend-card__list"?>/g;

const ITEM_RE = /<a href="([^"]+)" class="?trend-link"?>([^<]+)<\/a>(?:<span class="?tweet-count"? data-count="?(\d*)"?>([^<]*)<\/span>)?/g;

function parseBlockItems(blockHtml: string): Trend[] {
  const trends: Trend[] = [];
  ITEM_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  let rank = 1;
  while ((match = ITEM_RE.exec(blockHtml)) !== null) {
    const [, url, name, countRawStr, countStr] = match;
    if (url === undefined || name === undefined) continue;
    trends.push({
      rank: rank++,
      name,
      url,
      count: countStr && countStr.length > 0 ? countStr : null,
      countRaw: countRawStr && countRawStr.length > 0 ? Number(countRawStr) : null,
    });
  }
  return trends;
}

/** Extrai todo bloco horário da linha do tempo de uma página do trends24.in. */
export function parseTimeline(html: string): TimelineBlock[] {
  const opens: Array<{ index: number; endOfOpen: number; timestampRaw: string }> = [];

  BLOCK_OPEN_RE.lastIndex = 0;
  let openMatch: RegExpExecArray | null;
  while ((openMatch = BLOCK_OPEN_RE.exec(html)) !== null) {
    const timestampRaw = openMatch[1];
    if (timestampRaw === undefined) continue;
    opens.push({ index: openMatch.index, endOfOpen: BLOCK_OPEN_RE.lastIndex, timestampRaw });
  }

  const blocks: TimelineBlock[] = [];

  for (const [i, open] of opens.entries()) {
    const nextOpen = opens[i + 1];
    const segmentStart = open.endOfOpen;
    const segmentEnd = nextOpen ? nextOpen.index : html.length;
    const segment = html.slice(segmentStart, segmentEnd);

    const closeIdx = segment.indexOf('</ol>');
    if (closeIdx === -1) continue;

    const blockHtml = segment.slice(0, closeIdx);
    const timestampRaw = Number(open.timestampRaw);

    blocks.push({
      timestampRaw,
      timestamp: new Date(timestampRaw * 1000).toISOString(),
      trends: parseBlockItems(blockHtml),
    });
  }

  blocks.sort((a, b) => b.timestampRaw - a.timestampRaw);
  return blocks;
}

/** Segunda estratégia de extração, usada quando `parseTimeline()` não encontra nenhum bloco de linha do tempo: varredura simples de todo `trend-link` da página, sem agrupamento por snapshot horário. */
export function parseFlat(html: string): Trend[] {
  const FLAT_RE = /<a\s+href="([^"]+)"\s+class="?trend-link"?>([^<]+)<\/a>(?:<span\s+class="?tweet-count"?\s+data-count="?(\d*)"?>([^<]*)<\/span>)?/gi;
  const trends: Trend[] = [];
  let match: RegExpExecArray | null;
  let rank = 1;
  while ((match = FLAT_RE.exec(html)) !== null) {
    const [, url, name, countRawStr, countStr] = match;
    if (url === undefined || name === undefined) continue;
    trends.push({
      rank: rank++,
      name,
      url,
      count: countStr && countStr.length > 0 ? countStr : null,
      countRaw: countRawStr && countRawStr.length > 0 ? Number(countRawStr) : null,
    });
  }
  return trends;
}

/** Deduplica uma lista simples de trends por nome, mantendo a maior contagem conhecida, ordenada de forma decrescente por contagem. */
export function dedupeTop(trends: Trend[]): Trend[] {
  const byName = new Map<string, Trend>();
  for (const trend of trends) {
    const existing = byName.get(trend.name);
    if (!existing || (trend.countRaw ?? 0) > (existing.countRaw ?? 0)) {
      byName.set(trend.name, trend);
    }
  }
  return [...byName.values()].sort((a, b) => (b.countRaw ?? 0) - (a.countRaw ?? 0));
}
