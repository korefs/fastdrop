# FastDrop P2P Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesenhar o FastDrop para enviar por WebTorrent e receber em `fdrop.kore.rest`.

**Architecture:** Electron mantém a janela oculta durante o envio. Os dois clientes usam o WebTorrent de navegador e a mesma política de magnets. Só o processo principal acessa OAuth e executa uploads confirmados.

**Tech Stack:** React, TypeScript, Electron, WebTorrent, Vite, Cloudflare Pages.

**Spec:** docs/superpowers/specs/2026-12-15-fastdrop-p2p-design.md

## Global Constraints

Interface em português, painel compacto, um link por arquivo. Nunca enviar para nuvem sem consentimento. Não publicar o desktop nem alterar registros alheios.

## Review Focus

- Magnet com web seed externo: descartar a origem não confiável.
- Nome com `&` e Unicode: preservar sem gerar novos parâmetros.
- Janela oculta: manter envio.
- Falha de upload: preservar sessão ativa.
- Reinício: não oferecer links locais inativos.

---

### 1. Protocolo e receptor

- [ ] `tests/share.test.mjs`: testar `assert.equal(parseShare(shareLink(hash, 'a & ç')).name, 'a & ç')`, `assert.equal(parseShare('https://fdrop.kore.rest/receiver?magnet=bad'), null)` e ausência de `ws=` externo. Rodar `node --test` e confirmar falha sem módulo.
- [ ] `src/lib/share.ts`: `shareLink(hash:string, name:string):string`, `parseShare(url:string):{name:string, magnet:string}|null`; aceitar fragmento e query, reconstruir magnet só com hash válido e trackers WSS fixos. Rodar testes até passar.
- [ ] `receiver/index.html`, `receiver/main.tsx`, `receiver/style.css`, `package.json`: build Vite `npm run build:receiver` independente. Verificar no navegador estados sem link, inválido e espera, progresso, cancelamento, repetição e download em telas pequenas. Registrar mudanças.

### 2. Painel e conexões

- [ ] Em `tests/share.test.mjs`, antes de implementar a restauração e a troca, verificar `assert.equal(restoreTransfer(active).url, undefined)` e que upload rejeitado não chama `stop()`. Confirmar vermelho com `node --test`.
- [ ] `src/main.ts`, `src/preload.ts`, `src/interfaces/types.ts`, `src/drive.ts`: obter arquivos com caminho válido, expor preferências e conexão Drive desktop via OAuth loopback com state, tokens protegidos e escopo drive.file. Preservar S3, Supabase e 0x0.st. Verificar `npm run build:electron`.
- [ ] `src/App.tsx`, `src/Settings.tsx`, `src/globals.css`, `src/lib/transfers.ts`: `restoreTransfer(file:Transfer):Transfer`, `replaceShare(upload:()=>Promise<string>, stop:()=>void):Promise<string>`. Implementar sessões com `shareLink`, encerramento, histórico e confirmação do provedor. Testar `node --test`, `npx tsc --noEmit`, `npm run build`. Registrar mudanças.

### 3. Validação e publicação

- [ ] Testar em dois clientes o envio oculto e comparar `assert.deepEqual(received, original)`; testar o aviso de 0x0.st por foco, clique e hover e cancelar upload sem requisição. Descrever limites e configuração no `README.md`.
- [ ] Usar autorização restrita para conferir a zona, projetos e registros, publicar apenas o build do receptor via Pages, associar `fdrop.kore.rest` e criar CNAME se necessário. Conferir HTTPS em `/receiver`, repetir teste e relatar limites se houver bloqueio. Não gravar tokens no repositório.