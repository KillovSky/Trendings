# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), com [versionamento semântico](https://semver.org/lang/pt-BR/).

## [2.0.0] - 2026-12-28

### Adicionado

- `getTrends()` com `timeline`, `latest` e `top`.
- CLI `trendings`, tipos TypeScript e builds ESM e CommonJS.
- `listLocations()` e `isValidLocation()`.

### Alterado

- Requer Node.js 18 ou mais novo.
- Aliases de localização ignoram maiúsculas e espaços nas pontas.

### Corrigido

- Localizações diferentes de `worldwide` usam a barra final exigida pelo site.

### Removido

- `env`, `fail`, `dump` e `reset`.
