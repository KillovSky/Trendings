import fs from 'node:fs';
import path from 'node:path';
import httpCodes from './httpCodes.json' with { type: 'json' };
import rawLocations from './locations.json' with { type: 'json' };
import { parseTimeline, parseFlat, dedupeTop } from './parser.js';
import type { HttpCodeExplain, TimelineBlock, Trend, TrendsOptions, TrendsResponse } from './types.js';

export type { HttpCodeExplain, TimelineBlock, Trend, TrendsOptions, TrendsResponse };
export { parseTimeline, parseFlat, dedupeTop };

const HTTP_CODES = httpCodes as unknown as Record<string, HttpCodeExplain>;

/** Mapa alias → caminho do trends24.in (467 localizações suportadas: países, estados e cidades). */
export const locations: Record<string, string> = rawLocations as Record<string, string>;

function requireWorldwidePath(): string {
  const path = locations.worldwide;
  if (path === undefined) {
    throw new Error('@killovsky/trendings: locations.json está sem a entrada obrigatória "worldwide".');
  }
  return path;
}

const WORLDWIDE_PATH: string = requireWorldwidePath();

const DEFAULT_USERAGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export const TEST_LOCATION = 'TEST#TICKET';

const sampleTimeline: TimelineBlock[] = [
  {
    timestamp: new Date(0).toISOString(),
    timestampRaw: 0,
    trends: [
      { rank: 1, name: '#SampleTrend', url: 'https://twitter.com/search?q=%23SampleTrend', count: '12.3K', countRaw: 12300 },
      { rank: 2, name: 'Sample Topic', url: 'https://twitter.com/search?q=Sample%20Topic', count: null, countRaw: null },
    ],
  },
];

interface ResolvedLocation {
  path: string;
  resolvedFrom: string;
  notFound: boolean;
}

// O Git Bash/MSYS2 reescreve argumentos iniciados por "/" como caminhos do Windows
// antes de o Node recebê-los; a detecção serve para explicar isso no erro.
const WINDOWS_DRIVE_PATH_RE = /^[A-Za-z]:[/\\]/;

function looksLikeMsysRewrittenPath(value: string): boolean {
  return WINDOWS_DRIVE_PATH_RE.test(value);
}

function resolvePath(location: string | undefined): ResolvedLocation {
  const trimmed = location?.trim();

  if (!trimmed) {
    return { path: WORLDWIDE_PATH, resolvedFrom: 'worldwide', notFound: false };
  }
  if (trimmed.startsWith('/')) {
    const singleLeadingSlash = `/${trimmed.replace(/^\/+/, '')}`;
    return { path: singleLeadingSlash, resolvedFrom: singleLeadingSlash, notFound: false };
  }
  const key = trimmed.toLowerCase();
  const resolved = locations[key];
  if (resolved !== undefined) {
    return { path: resolved, resolvedFrom: key, notFound: false };
  }
  return { path: WORLDWIDE_PATH, resolvedFrom: trimmed, notFound: true };
}

async function fetchHtml(path: string, opts: Required<Pick<TrendsOptions, 'timeout' | 'useragent'>>): Promise<{ html: string; status: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeout);

  try {
    const res = await fetch(`https://trends24.in${normalizeRequestPath(path)}`, {
      headers: { 'User-Agent': opts.useragent, Accept: 'text/html' },
      signal: controller.signal,
    });
    const html = await res.text();
    return { html, status: res.status };
  } finally {
    clearTimeout(timer);
  }
}

// trends24.in responde 404 para localizações sem a barra final.
function normalizeRequestPath(path: string): string {
  const [pathname, ...rest] = path.split(/(?=[?#])/, 2);
  const safePathname = pathname ?? path;
  const withSlash = safePathname.endsWith('/') ? safePathname : `${safePathname}/`;
  return withSlash + rest.join('');
}

/** Busca os tópicos em alta (trending) do Twitter/X para uma localização, via trends24.in. */
export async function getTrends(options: TrendsOptions | string = {}): Promise<TrendsResponse> {
  const opts: TrendsOptions = typeof options === 'string' ? { location: options } : options;
  const timeout = opts.timeout ?? 15000;
  const useragent = opts.useragent ?? DEFAULT_USERAGENT;

  if (opts.location === TEST_LOCATION) {
    return {
      date: new Date().toISOString(),
      error: false,
      message: null,
      code: 200,
      explain: HTTP_CODES['200'],
      location: 'worldwide',
      path: WORLDWIDE_PATH,
      timeline: sampleTimeline,
      latest: sampleTimeline[0]?.trends ?? [],
      top: dedupeTop(sampleTimeline.flatMap((b) => b.trends)),
    };
  }

  const { path, resolvedFrom, notFound } = resolvePath(opts.location);

  if (notFound) {
    const msysHint = looksLikeMsysRewrittenPath(resolvedFrom)
      ? ' Isso parece um caminho de arquivo do Windows, não a localização que você digitou — se você está usando Git Bash/MSYS2, esse shell reescreve automaticamente argumentos que começam com "/" para um caminho local antes do programa recebê-los; rode com a variável MSYS_NO_PATHCONV=1, ou dobre a barra inicial (ex.: "//russia/yekaterinburg").'
      : '';
    return {
      date: new Date().toISOString(),
      error: true,
      message: `Localização "${opts.location}" não é reconhecida. Use listLocations() (ou "trendings --list" na CLI) para ver os aliases suportados, ou passe um caminho cru do trends24.in começando com "/".${msysHint}`,
      code: 0,
      explain: undefined,
      location: resolvedFrom,
      path: '',
      timeline: [],
      latest: [],
      top: [],
    };
  }

  const response: TrendsResponse = {
    date: new Date().toISOString(),
    error: false,
    message: null,
    code: 200,
    explain: HTTP_CODES['200'],
    location: resolvedFrom,
    path,
    timeline: [],
    latest: [],
    top: [],
  };

  try {
    const { html, status } = await fetchHtml(path, { timeout, useragent });
    response.code = status;
    response.explain = HTTP_CODES[String(status)];

    if (status >= 400) {
      response.error = true;
      response.message = `O trends24.in respondeu com HTTP ${status}.`;
      return response;
    }

    let timeline = parseTimeline(html);
    if (timeline.length === 0) {
      const flat = parseFlat(html);
      if (flat.length > 0) {
        timeline = [{ timestamp: response.date, timestampRaw: Math.floor(Date.now() / 1000), trends: flat }];
      }
    }

    response.timeline = timeline;
    response.latest = timeline[0]?.trends ?? [];
    response.top = dedupeTop(timeline.flatMap((b) => b.trends));

    if (timeline.length === 0) {
      response.error = true;
      response.message = 'Nenhum trend encontrado — o layout da página pode ter mudado, ou a localização não tem dados.';
    }
  } catch (err) {
    const error = err as NodeJS.ErrnoException;
    response.error = true;
    response.code = 0;
    response.message = error.message;
    if (opts.showerror) console.error('[trendings]', error);
  }

  return response;
}

/** Retorna as explicações de código de status HTTP incluídas no pacote. */
export function getHttpCodes() {
  return HTTP_CODES;
}

/** Verifica se um alias de localização é suportado. */
export function isValidLocation(location: string): boolean {
  return Object.prototype.hasOwnProperty.call(locations, location.trim().toLowerCase());
}

/** Lista todo alias de localização suportado. */
export function listLocations(): string[] {
  return Object.keys(locations);
}

/** Resposta no formato da 1.x, com a lista agregada em `tweet`. */
export interface LegacyTrendsResponse extends TrendsResponse {
  error_msg: string | false;
  dev_msg: string | false;
  tweet: { url: string; trend: string; count: string; countraw: string }[];
}

/** API 1.x: região não reconhecida cai em `worldwide` e é avisada em `dev_msg`. */
export async function info(worldName = ''): Promise<LegacyTrendsResponse> {
  const requested = worldName.trim();
  const unknown = requested !== '' && requested !== TEST_LOCATION && !isValidLocation(requested);
  const location = requested === '' ? TEST_LOCATION : unknown ? 'worldwide' : requested;
  const result = await getTrends({ location });

  return {
    ...result,
    date: new Date().toLocaleString(),
    error_msg: result.message ?? false,
    dev_msg: unknown ? "Região não suportada; veja os aliases em listLocations()." : false,
    tweet: result.top.map((trend) => ({
      url: trend.url,
      trend: trend.name,
      count: trend.count || '0K',
      countraw: String(trend.countRaw ?? 0),
    })),
  };
}

/** Conteúdo do package.json publicado. */
export function packages(): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
}

export const packs = packages;

export default { getTrends, info, packs, locations, getHttpCodes, isValidLocation, listLocations };
