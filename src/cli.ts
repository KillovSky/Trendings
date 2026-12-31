#!/usr/bin/env node
import { getTrends, locations, listLocations } from './index.js';
import type { Trend, TrendsOptions } from './types.js';

const HELP = `trendings — tópicos em alta do Twitter/X, via trends24.in

Uso:
  trendings [localização] [opções]

Argumentos:
  localização         Alias da localização (padrão: worldwide). Use --list para ver todos os aliases suportados.

Opções:
  --latest             Mostra só o snapshot horário mais recente (padrão: mostra a lista agregada "top")
  --timeline           Mostra todo snapshot horário da página
  --limit <n>          Limita quantos trends são mostrados (padrão: 20, 0 = sem limite)
  --timeout <ms>       Timeout da requisição em milissegundos (padrão: 15000)
  --list               Lista todo alias de localização suportado e sai
  --json               Imprime a resposta JSON completa
  -h, --help           Mostra esta mensagem de ajuda

Exemplos:
  trendings
  trendings brazil --latest
  trendings new-york --json
  trendings --list
`;

function printTrendList(trends: Trend[], limit: number): void {
  const list = limit > 0 ? trends.slice(0, limit) : trends;
  list.forEach((t) => {
    const count = t.count ? ` (${t.count})` : '';
    console.log(`${String(t.rank).padStart(2, ' ')}. ${t.name}${count}`);
  });
}

async function main(): Promise<void> {
  const [, , ...argv] = process.argv;

  let location: string | undefined;
  let mode: 'top' | 'latest' | 'timeline' = 'top';
  let limit = 20;
  let json = false;
  let timeout: number | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case '-h':
      case '--help':
        process.stdout.write(HELP);
        process.exit(0);
        break;
      case '--list':
        listLocations()
          .sort()
          .forEach((loc) => console.log(`${loc}  →  ${locations[loc]}`));
        process.exit(0);
        break;
      case '--latest':
        mode = 'latest';
        break;
      case '--timeline':
        mode = 'timeline';
        break;
      case '--json':
        json = true;
        break;
      case '--limit': {
        const raw = argv[i + 1];
        i += 1;
        const parsed = raw !== undefined ? Number(raw) : NaN;
        if (Number.isNaN(parsed)) {
          console.error(`Erro: --limit precisa de um número, recebeu ${JSON.stringify(raw ?? '')}.`);
          process.exit(1);
        }
        limit = parsed;
        break;
      }
      case '--timeout': {
        const raw = argv[i + 1];
        i += 1;
        const parsed = raw !== undefined ? Number(raw) : NaN;
        if (Number.isNaN(parsed)) {
          console.error(`Erro: --timeout precisa de um número, recebeu ${JSON.stringify(raw ?? '')}.`);
          process.exit(1);
        }
        timeout = parsed;
        break;
      }
      default:
        location = arg;
    }
  }

  const opts: TrendsOptions = { location, timeout };
  const result = await getTrends(opts);

  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (result.error) {
    console.error(`Erro: ${result.message}`);
    process.exitCode = 1;
    return;
  }

  console.log(`Trends de "${result.location}" (${result.timeline.length} snapshot(s) encontrado(s)):\n`);

  if (mode === 'timeline') {
    result.timeline.forEach((block) => {
      console.log(`\n--- ${block.timestamp} ---`);
      printTrendList(block.trends, limit);
    });
    return;
  }

  const trends = mode === 'latest' ? result.latest : result.top;
  printTrendList(trends, limit);
}

main().catch((err) => {
  console.error('[trendings] erro:', err instanceof Error ? err.message : err);
  process.exit(1);
});
