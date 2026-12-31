import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getTrends, getHttpCodes, isValidLocation, listLocations, locations, TEST_LOCATION, info } from '../dist/index.js';

const originalFetch = globalThis.fetch;

function restoreFetch(): void {
  globalThis.fetch = originalFetch;
}

function mockHtmlResponse(status: number, html: string) {
  globalThis.fetch = (async () => ({
    status,
    text: async () => html,
  })) as unknown as typeof fetch;
}

function block(timestamp: number, items: Array<{ href: string; name: string; count?: string }>): string {
  const lis = items
    .map((it) => {
      const span = it.count ? `<span class="tweet-count" data-count="${it.count}">${it.count}</span>` : '';
      return `<li><a href="${it.href}" class="trend-link">${it.name}</a>${span}</li>`;
    })
    .join('');
  return `<div class="list-container"><h3 class="title" data-timestamp="${timestamp}">ts</h3><ol class="trend-card__list">${lis}</ol></div>`;
}

// -- getTrends: caminho feliz -------------------------------------------------

test('getTrends: aceita string como atalho para { location: string }', async () => {
  mockHtmlResponse(200, block(1, [{ href: '/x', name: '#X' }]));
  try {
    const result = await getTrends('brazil');
    assert.equal(result.error, false);
    assert.equal(result.location, 'brazil');
    assert.equal(result.path, locations.brazil);
  } finally {
    restoreFetch();
  }
});

test('getTrends: sem location usa "worldwide"', async () => {
  mockHtmlResponse(200, block(1, [{ href: '/x', name: '#X' }]));
  try {
    const result = await getTrends();
    assert.equal(result.location, 'worldwide');
    assert.equal(result.path, locations.worldwide);
  } finally {
    restoreFetch();
  }
});

// -- Regressão: barra final na URL de requisição ------------------------------
//
// locations.json guarda os demais caminhos sem barra final (ex.: "/brazil"), mas o
// trends24.in publica a URL canônica de toda localização que não seja a raiz COM
// barra final (<link rel="canonical" href="https://trends24.in/brazil/">). Sem
// normalizar isso antes do fetch, a requisição batia em "/brazil" (sem barra) e
// recebia 404 direto, em vez de um redirect para a versão com barra — daí o
// pacote funcionar para "worldwide" (cujo path já é "/") e falhar para qualquer
// outro alias.

test('REGRESSÃO (404 em localizações != worldwide): a URL chamada sempre termina com "/"', async () => {
  let calledUrl = '';
  globalThis.fetch = (async (url: string) => {
    calledUrl = url;
    return { status: 200, text: async () => block(1, [{ href: '/x', name: '#X' }]) };
  }) as unknown as typeof fetch;

  try {
    await getTrends('brazil');
    assert.equal(calledUrl, 'https://trends24.in/brazil/');
  } finally {
    restoreFetch();
  }
});

test('REGRESSÃO (404 em localizações != worldwide): funciona também para caminhos com mais de um segmento', async () => {
  let calledUrl = '';
  globalThis.fetch = (async (url: string) => {
    calledUrl = url;
    return { status: 200, text: async () => block(1, [{ href: '/x', name: '#X' }]) };
  }) as unknown as typeof fetch;

  try {
    await getTrends({ location: 'new-york' }); // alias multi-segmento: locations['new-york'] === '/united-states/new-york'
    assert.equal(calledUrl, 'https://trends24.in/united-states/new-york/');
  } finally {
    restoreFetch();
  }
});

test('REGRESSÃO (404 em localizações != worldwide): a raiz ("worldwide") continua sendo "/", sem virar "//"', async () => {
  let calledUrl = '';
  globalThis.fetch = (async (url: string) => {
    calledUrl = url;
    return { status: 200, text: async () => block(1, [{ href: '/x', name: '#X' }]) };
  }) as unknown as typeof fetch;

  try {
    await getTrends('worldwide');
    assert.equal(calledUrl, 'https://trends24.in/');
  } finally {
    restoreFetch();
  }
});

test('REGRESSÃO (404 em localizações != worldwide): um caminho "cru" já com barra final não é duplicado', async () => {
  let calledUrl = '';
  globalThis.fetch = (async (url: string) => {
    calledUrl = url;
    return { status: 200, text: async () => block(1, [{ href: '/x', name: '#X' }]) };
  }) as unknown as typeof fetch;

  try {
    await getTrends({ location: '/brazil/' });
    assert.equal(calledUrl, 'https://trends24.in/brazil/');
  } finally {
    restoreFetch();
  }
});

test('getTrends: resolve alias sem diferenciar maiúsculas/minúsculas e ignorando espaços nas pontas', async () => {
  mockHtmlResponse(200, block(1, [{ href: '/x', name: '#X' }]));
  try {
    const result = await getTrends({ location: '  Brazil  ' });
    assert.equal(result.error, false);
    assert.equal(result.location, 'brazil');
  } finally {
    restoreFetch();
  }
});

test('getTrends: aceita caminho cru começando com "/" mesmo sem estar na lista de aliases', async () => {
  mockHtmlResponse(200, block(1, [{ href: '/x', name: '#X' }]));
  try {
    const result = await getTrends({ location: '/algum-caminho-nao-listado' });
    assert.equal(result.error, false);
    assert.equal(result.path, '/algum-caminho-nao-listado');
  } finally {
    restoreFetch();
  }
});

test('getTrends: preenche timeline/latest/top corretamente a partir do HTML', async () => {
  mockHtmlResponse(
    200,
    block(1000, [{ href: '/a', name: '#A', count: '10' }]) + block(2000, [{ href: '/b', name: '#B', count: '20' }]),
  );
  try {
    const result = await getTrends('worldwide');
    assert.equal(result.timeline.length, 2);
    assert.equal(result.latest[0].name, '#B', 'latest deve ser o snapshot mais recente (maior timestamp)');
    assert.equal(result.top.length, 2);
  } finally {
    restoreFetch();
  }
});

// -- getTrends: localização não reconhecida -----------------------------------

test('getTrends: localização não reconhecida retorna error:true sem tentar acessar a rede', async () => {
  let called = false;
  globalThis.fetch = (async () => {
    called = true;
    throw new Error('não deveria ter sido chamado');
  }) as unknown as typeof fetch;

  try {
    const result = await getTrends({ location: 'local-que-nao-existe-com-certeza' });
    assert.equal(called, false);
    assert.equal(result.error, true);
    assert.match(result.message ?? '', /não é reconhecida/);
    assert.equal(result.timeline.length, 0);
  } finally {
    restoreFetch();
  }
});

// -- Regressão: caminho reescrito pelo Git Bash/MSYS2 no Windows --------------
//
// O Git Bash (MSYS2), no Windows, reescreve automaticamente qualquer argumento de
// linha de comando começando com "/" para um caminho de arquivo local antes do
// processo Node recebê-lo — ex.: `trendings "/russia/yekaterinburg"` chega ao
// processo já como `"K:/Arquivos/.../Git/russia/yekaterinburg"`. O pacote não pode
// evitar essa reescrita (acontece fora do seu controle, na camada do shell), mas
// deve: (a) nunca tentar usar esse caminho de arquivo como URL de requisição, e
// (b) dar uma dica clara do que aconteceu, em vez de uma mensagem de erro genérica
// e confusa.

test('REGRESSÃO (Git Bash/MSYS2): um caminho de arquivo Windows reescrito nunca gera requisição de rede', async () => {
  let called = false;
  globalThis.fetch = (async () => {
    called = true;
    throw new Error('não deveria ter sido chamado');
  }) as unknown as typeof fetch;

  try {
    const result = await getTrends({ location: 'K:/Arquivos/Aplicativos/Git/russia/yekaterinburg' });
    assert.equal(called, false, 'nunca deve tentar usar um caminho de arquivo local como destino de requisição');
    assert.equal(result.error, true);
  } finally {
    restoreFetch();
  }
});

test('REGRESSÃO (Git Bash/MSYS2): a mensagem de erro explica a reescrita do shell quando o padrão é reconhecido', async () => {
  const result = await getTrends({ location: 'K:/Arquivos/Aplicativos/Git/russia/yekaterinburg' });
  assert.match(result.message ?? '', /Git Bash|MSYS2/);
  assert.match(result.message ?? '', /MSYS_NO_PATHCONV/);
});

test('REGRESSÃO (Git Bash/MSYS2): localizações não reconhecidas comuns (sem cara de path do Windows) não ganham a dica do MSYS2', async () => {
  const result = await getTrends({ location: 'local-que-nao-existe-com-certeza' });
  assert.doesNotMatch(result.message ?? '', /MSYS2/);
});

test('REGRESSÃO (Git Bash/MSYS2): a barra dupla sugerida como contorno ("//local") nunca vira barra dupla na URL final', async () => {
  let calledUrl = '';
  globalThis.fetch = (async (url: string) => {
    calledUrl = url;
    return { status: 200, text: async () => block(1, [{ href: '/x', name: '#X' }]) };
  }) as unknown as typeof fetch;

  try {
    await getTrends({ location: '//russia/yekaterinburg' });
    assert.equal(calledUrl, 'https://trends24.in/russia/yekaterinburg/');
  } finally {
    restoreFetch();
  }
});

// -- getTrends: TEST_LOCATION (modo offline) ----------------------------------

test('getTrends: TEST_LOCATION devolve uma resposta fixa, sem tocar a rede', async () => {
  let called = false;
  globalThis.fetch = (async () => {
    called = true;
    throw new Error('não deveria ter sido chamado');
  }) as unknown as typeof fetch;

  try {
    const result = await getTrends(TEST_LOCATION);
    assert.equal(called, false);
    assert.equal(result.error, false);
    assert.ok(result.latest.length > 0);
    assert.ok(result.top.length > 0);
  } finally {
    restoreFetch();
  }
});

// -- getTrends: tratamento de erro, nunca lança exceção -----------------------

test('getTrends: status HTTP >= 400 vira error:true, sem lançar exceção', async () => {
  mockHtmlResponse(503, '');
  try {
    const result = await getTrends('worldwide');
    assert.equal(result.error, true);
    assert.equal(result.code, 503);
    assert.match(result.message ?? '', /503/);
  } finally {
    restoreFetch();
  }
});

test('getTrends: falha de rede vira error:true, sem lançar exceção', async () => {
  globalThis.fetch = (async () => {
    throw new Error('network down');
  }) as unknown as typeof fetch;
  try {
    const result = await getTrends('worldwide');
    assert.equal(result.error, true);
    assert.equal(result.message, 'network down');
  } finally {
    restoreFetch();
  }
});

test('getTrends: HTML sem nenhum trend reconhecível vira error:true com mensagem explicativa', async () => {
  mockHtmlResponse(200, '<html><body>layout completamente diferente, sem trend-link nenhum</body></html>');
  try {
    const result = await getTrends('worldwide');
    assert.equal(result.error, true);
    assert.match(result.message ?? '', /layout|dados/);
  } finally {
    restoreFetch();
  }
});

test('getTrends: cai para parseFlat quando não há estrutura de timeline, mas há trend-link soltos', async () => {
  mockHtmlResponse(200, '<a href="/search?q=A" class="trend-link">#A</a><a href="/search?q=B" class="trend-link">#B</a>');
  try {
    const result = await getTrends('worldwide');
    assert.equal(result.error, false);
    assert.equal(result.timeline.length, 1, 'deve virar um único snapshot sintético');
    assert.equal(result.timeline[0].trends.length, 2);
  } finally {
    restoreFetch();
  }
});

// -- utilitários ---------------------------------------------------------------

test('isValidLocation: reconhece aliases existentes, ignora caixa e espaços', () => {
  assert.equal(isValidLocation('brazil'), true);
  assert.equal(isValidLocation('  BRAZIL  '), true);
  assert.equal(isValidLocation('local-inexistente-xyz'), false);
});

test('listLocations: devolve as 467 localizações documentadas', () => {
  const all = listLocations();
  assert.equal(all.length, 467);
  assert.ok(all.includes('worldwide'));
  assert.ok(all.includes('brazil'));
});

// -- Regressão: cidades homônimas em países diferentes -------------------------
//
// locations.json é gerado a partir do menu real do trends24.in. Algumas cidades
// existem em mais de um país (Barcelona: Espanha e Venezuela; Valencia: Espanha e
// Venezuela; Birmingham: Reino Unido e Estados Unidos), e um alias baseado só no
// nome da cidade seria ambíguo entre elas. A convenção usada é sufixar o alias com
// o país (`{cidade}-{pais}`) sempre que há colisão — testado aqui para não deixar
// uma futura atualização do dataset voltar a perder uma das duas cidades por engano
// (sobrescrevendo silenciosamente uma entrada com a outra).

test('REGRESSÃO (colisão de nome de cidade): Barcelona (Espanha) e Barcelona (Venezuela) têm aliases distintos', () => {
  assert.equal(locations['barcelona-spain'], '/spain/barcelona');
  assert.equal(locations['barcelona-venezuela'], '/venezuela/barcelona');
  assert.equal(locations.barcelona, undefined, 'não deve existir um alias ambíguo "barcelona" sem sufixo de país');
});

test('REGRESSÃO (colisão de nome de cidade): Valencia (Espanha) e Valencia (Venezuela) têm aliases distintos', () => {
  assert.equal(locations['valencia-spain'], '/spain/valencia');
  assert.equal(locations['valencia-venezuela'], '/venezuela/valencia');
});

test('REGRESSÃO (colisão de nome de cidade): Birmingham (Reino Unido) e Birmingham (Estados Unidos) têm aliases distintos', () => {
  assert.equal(locations['birmingham-united-kingdom'], '/united-kingdom/birmingham');
  assert.equal(locations['birmingham-united-states'], '/united-states/birmingham');
});

test('REGRESSÃO (Singapura): "singapore" continua apontando para o país; a cidade tem um alias explícito próprio', () => {
  // Singapura é uma cidade-estado: o site lista tanto "/singapore/" (o país) quanto
  // "/singapore/singapore/" (a cidade dentro do país), ambos rotulados "Singapore"
  // no menu — sem um alias dedicado para a variante de cidade, ela ficava
  // inacessível por alias (só via caminho cru).
  assert.equal(locations.singapore, '/singapore');
  assert.equal(locations['singapore-city'], '/singapore/singapore');
});

test('getHttpCodes: devolve a tabela de explicações de status HTTP embutida no pacote', () => {
  const codes = getHttpCodes();
  assert.ok(codes['200']);
  assert.ok(codes['200'].why);
});

test('info: é um alias de compatibilidade (v1.x) que se comporta exatamente como getTrends', async () => {
  mockHtmlResponse(200, block(1, [{ href: '/x', name: '#X' }]));
  try {
    const result = await info('worldwide');
    assert.equal(result.error, false);
    assert.equal(result.location, 'worldwide');
  } finally {
    restoreFetch();
  }
});
