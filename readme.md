# @killovsky/trendings

Trending topics do X (Twitter), obtidos do [trends24.in](https://trends24.in).

Sem dependências de execução. Requer Node.js 18 ou mais novo.

## Instalação

```bash
npm i @killovsky/trendings
npm i -g @killovsky/trendings   # CLI
```

## Uso

```ts
import { getTrends } from '@killovsky/trendings';

const { latest, top, timeline } = await getTrends('brazil');
```

CommonJS também é suportado: `require('@killovsky/trendings')`.

## CLI

```bash
trendings brazil --latest
trendings --list
```

`trendings --help` lista as opções.

## API

| Campo da resposta | Conteúdo |
| --- | --- |
| `timeline` | Blocos por hora, do mais recente ao mais antigo. |
| `latest` | Trends do bloco mais recente. |
| `top` | Todos os blocos sem repetição, ordenados por contagem. |

`getTrends()` aceita um alias (`listLocations()`), um caminho do trends24.in iniciado por `/` ou `{ location, timeout, useragent, showerror }`. No Git Bash, use `MSYS_NO_PATHCONV=1` para passar caminhos.

## Limitações

Depende do HTML do trends24.in; não é uma API oficial do X.

## Vindo da 1.x

`info()` mantém a lista `tweet` e o retorno para `worldwide` em região desconhecida; `packs()` também continua. `env`, `fail`, `dump` e `reset` foram removidos.

## Licença

MIT. Veja [LICENSE](./LICENSE).
