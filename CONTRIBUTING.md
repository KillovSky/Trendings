# Contribuindo

Antes de começar, veja as [issues abertas](https://github.com/KillovSky/Trendings/issues). Para mudanças grandes ou na API pública, abra uma issue primeiro. Leia também o [Código de Conduta](./CODE_OF_CONDUCT.md).

## Ambiente

Node.js 18 ou mais novo.

```bash
git clone https://github.com/KillovSky/Trendings.git
cd Trendings
npm install
npm test
```

Os testes importam de `dist/` (o `npm test` compila antes) e não acessam a rede.

## Padrões

- TypeScript com `strict`; evite `any`.
- Sem dependências de execução.
- Mensagens e documentação em português do Brasil.
- Dados vindos da rede ou do sistema de arquivos são entrada externa: valide antes de usar.

## Pull Request

1. Crie uma branch a partir da `main`.
2. Cubra a mudança com testes.
3. Rode `npm test` e `npx tsc --noEmit`.
4. Atualize `readme.md` e `CHANGELOG.md` se o comportamento mudar.
