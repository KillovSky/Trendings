/** Uma única entrada de tópico em alta (trending). */
export interface Trend {
  /** Posição dentro do bloco da linha do tempo (1 = mais em alta naquele momento). */
  rank: number;
  /** Nome/hashtag do trend, como exibido pelo trends24.in. */
  name: string;
  /** URL de busca no Twitter/X para este trend. */
  url: string;
  /** Rótulo de contagem de tweets como exibido pelo site (ex: "45.2K"), ou `null` quando não publicado. */
  count: string | null;
  /** Contagem numérica de tweets, quando o trends24.in publica uma (`null` caso contrário). */
  countRaw: number | null;
}

/** Um snapshot horário dos trends para a localização solicitada. */
export interface TimelineBlock {
  /** Horário do snapshot, como string ISO-8601. */
  timestamp: string;
  /** Horário do snapshot, como epoch Unix (segundos). */
  timestampRaw: number;
  /** Trends capturados neste snapshot, ordenados por posição (rank). */
  trends: Trend[];
}

/** Entrada de explicação de um status HTTP. */
export interface HttpCodeExplain {
  code: string;
  why: string;
}

/** Opções aceitas por `getTrends()`. */
export interface TrendsOptions {
  /** Nome/alias da localização (veja `locations`), ou um caminho cru do trends24.in começando com `/`. */
  location?: string;
  /** Timeout da requisição, em milissegundos. */
  timeout?: number;
  /** Header `User-Agent` customizado. */
  useragent?: string;
  /** Registra erros internos de parsing no console em vez de ignorá-los silenciosamente. */
  showerror?: boolean;
}

/** O objeto de resposta completo retornado por `getTrends()`. */
export interface TrendsResponse {
  date: string;
  error: boolean;
  message: string | null;
  code: number;
  explain: HttpCodeExplain | undefined;
  /** A localização que foi de fato consultada. */
  location: string;
  /** O caminho do trends24.in usado na requisição. */
  path: string;
  /** Todo snapshot horário encontrado na página, do mais recente para o mais antigo. */
  timeline: TimelineBlock[];
  /** Conveniência: os trends do snapshot mais recente. */
  latest: Trend[];
  /** Conveniência: todo trend das últimas 24h, deduplicado por nome, mantendo a maior contagem conhecida, ordenado de forma decrescente. */
  top: Trend[];
}
