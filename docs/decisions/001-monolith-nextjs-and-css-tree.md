# ADR-001: Monólito Next.js (App Router + Server Actions) e Árvore em CSS puro

## Status
Accepted

## Date
2026-12-28

## Context
A V1 é um produto single-user focado em velocidade de entrega, baixo custo operacional na Vercel e excelente experiência mobile-first (PWA). A visualização principal é uma Árvore de Habilidades composta por **3 a 5 trilhas estritamente lineares** (sem bifurcações na V1).

## Decision
Usar **Next.js (App Router) + TypeScript + Tailwind CSS** com **Server Actions** no mesmo monólito para todas as mutações e Server Components para leituras. Construir a Árvore de Habilidades exclusivamente com **CSS Grid/Flexbox + Lucide Icons**, sem bibliotecas de grafo.

## Alternatives Considered

### Backend separado (Express/NestJS + SPA) ou camada tRPC
- Pros: separação física de API caso haja app nativo separado no futuro.
- Cons: dobra boilerplate, deploys, CORS e configuração de auth sem necessidade na V1.
- Rejected: Server Actions entregam tipagem ponta a ponta e menor complexidade operacional.

### Biblioteca de grafo (React Flow, D3, Cytoscape)
- Pros: facilita bifurcações, pan/zoom e conexões arbitrárias.
- Cons: bundle pesado, UX ruim em telas mobile pequenas e complexidade desnecessária para listas verticais.
- Rejected: reavaliar apenas na V2 se bifurcações forem introduzidas.

## Consequences
- Um único repositório, um único deploy na Vercel e menos dependências para manter.
- Carregamento rápido no mobile com abas nativas por pilar e scroll vertical natural.
- Caso bifurcações entrem na V2, a camada de visualização em `src/components/arvore/` poderá ser substituída sem alterar o motor de XP nem as Server Actions.
