# ADR-003: Autenticação single-user com senha via env e cookie `HttpOnly` assinado

## Status
Accepted

## Date
2026-12-28

## Context
A V1 é de uso pessoal (`single-user`), sem fluxo de cadastro, recuperação de senha ou gestão de contas. Ainda assim, o app será hospedado publicamente na Vercel e manipula dados pessoais via Server Actions — logo precisa de proteção real contra acesso não autorizado e compatibilidade com o Edge Runtime do Next.js Middleware.

## Decision
Autenticar via senha única definida em `APP_PASSWORD` e cookie `HttpOnly` (`sp_session`) no formato `v1.<iat>.<exp>.<hmac_sha256_base64url>` assinado com `AUTH_SECRET`:
- Comparação da senha em tempo constante (`crypto.timingSafeEqual` sobre SHA-256).
- Flags do cookie: `HttpOnly`, `Secure` em produção, `SameSite=Lax`, `Path=/`, `Max-Age=2592000` (30 dias).
- Validação no `src/middleware.ts` via **Web Crypto API (`crypto.subtle`)**, liberando explicitamente `/login`, `/api/health`, `/manifest.webmanifest`, `/icons/*`, `/_next/*` e `/favicon.ico`.
- **Defesa em profundidade:** toda Server Action chama `requireAuth()` novamente no runtime Node.js.

## Alternatives Considered

### Auth.js / Clerk / Supabase Auth na V1
- Pros: pronto para multiusuário e OAuth na V2.
- Cons: adiciona dependências, tabelas extras, telas de fluxo ou dependência externa desnecessária para uso pessoal imediato.
- Rejected: adotar apenas quando multiusuário entrar no escopo da V2.

### Cookie booleano simples (`auth=true`)
- Pros: trivial de implementar.
- Cons: facilmente forjável pelo cliente; segurança inexistente.
- Rejected: HMAC-SHA256 custa poucas linhas e garante integridade real da sessão.

## Consequences
- Setup em minutos com apenas 2 variáveis de ambiente (`APP_PASSWORD`, `AUTH_SECRET`).
- Sessão sem estado no banco (zero query extra no middleware).
- Rotacionar `AUTH_SECRET` invalida sessões ativas imediatamente caso necessário.
- Na V2, apenas `src/lib/auth.ts`, `src/middleware.ts` e `/login` serão trocados pelo provedor multiusuário.
