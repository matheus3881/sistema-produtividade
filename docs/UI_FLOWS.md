# UI_FLOWS — Fluxo de Telas e Design (V1.1)

> **Estética:** Dark tático HUD inspirado em *Watch Dogs* / RPG | **Abordagem:** Mobile-first em `/hoje`, árvore visual SVG circular em `/arvore`

## 1. Direção Visual e Tokens Base

- **Fundos:** `#0B0F17` (base), `#020617` (`slate-950` HUD da árvore com grade sutil `.hud-grid-bg`), `#111827` (cards/superfícies), `#1F2937` (hover/elevado).
- **Bordas/Linhas:** `#2A3446` / `#334155` (neutra/bloqueada) e acento do pilar em nós ativos/conquistados.
- **Tipografia:** sans-serif limpa de sistema + `font-variant-numeric: tabular-nums` em XP, percentuais, datas e contadores.
- **Paleta HUD por pilar (`src/lib/pillars.ts`):**
  - Saúde & Corpo: `#10B981` (esmeralda)
  - Carreira & Trabalho: `#3B82F6` (azul)
  - Estudos & Habilidades: `#06B6D4` (ciano)
  - Finanças & Patrimônio: `#F59E0B` (âmbar)
  - Vida Pessoal & Relações: `#EC4899` (rosa)
  - Projetos & Criação: `#8B5CF6` (violeta)
- **Ícones:** Lucide Icons (`Cpu`, `Lock`, `Check`, `Trophy`, `CalendarRange`, `CalendarCheck`, `ArrowUp`/`ArrowDown`).

---

## 2. Navegação e Redirecionamento

```mermaid
flowchart LR
    Login["/login"] -->|Cookie válido| Gate{"Setup concluído?"}
    Gate -->|Não| Setup["/setup (Brain Dump 5/25)"]
    Gate -->|Sim| Hoje["/hoje"]
    Setup -->|Ativar Árvore| Hoje
    Hoje <--> Arvore["/arvore"]
    Hoje <--> Revisao["/revisao"]
    Arvore <--> Revisao
    Revisao -->|Desbloquear 30 min| Arvore
```

- **Mobile (`< lg`):** Bottom bar fixa com 3 abas (`Hoje`, `Árvore`, `Revisão`), respeitando `safe-area-inset-bottom`, e header mínimo (título + botão logout).
- **Desktop (`>= lg`):** Top bar ou sidebar estreita fixa com os 3 links + logout.
- **Banner global de Modo Edição:** visível em todas as telas enquanto `edit_unlocked_until > now()`, exibindo tempo restante, atalho para `/arvore` e botão **"Travar Árvore"**.

---

## 3. Especificação das 4 Telas Principais

### 3.1 Setup / Brain Dump — `/setup`
Wizard linear em 3 etapas com barra de progresso superior:

1. **Passo 1 — Despejo Rápido (até 25 itens):**
   - Input único no topo (`Enter` adiciona rápido) + contador `X / 25`.
   - Persistência automática em `brain_dump_items` (seguro contra reload no celular).
   - Permite remover ou editar texto livremente.
2. **Passo 2 — Escolha de Pilares (3 a 5):**
   - Grid de 6 cards (catálogo fechado), cada um com cor do pilar e seleção toggle.
   - Validação visual clara bloqueando avançar com `< 3` ou `> 5` pilares.
3. **Passo 3 — Distribuição Linear e Frase de Ação:**
   - Usuário vincula cada item do brain dump a uma das trilhas ativas (ou arquiva excedentes) e define a ordem linear (`↑`/`↓`).
   - Cada item abre formulário guiado no formato:
     - Hábito semanal: `"Eu vou [item] | [1–7]x/semana | prazo: [3m / 6m / 12m]"` (`target_units = freq × 12/24/48`)
     - Hábito mensal (V1.1): `"Eu vou [item] | [1–31]x/mês | prazo: [3m / 6m / 12m]"` (`target_units = freq × 3/6/12`)
     - Missão: `"Eu vou [item] | [1–5 etapas] | prazo: [3m / 6m / 12m]"`
   - Seleção do tipo (`habit` vs `mission`), alternância **Semanal | Mensal** para hábitos, título curto e preview dos primeiros nós que nascerão `active` (padrão: 1º nó de cada trilha, totalizando 3 a 5 nós ativos dentro do teto global de 5).
   - Botão final: **"Ativar Árvore"** → persiste tudo em transação e redireciona para `/hoje`.

### 3.2 Hoje — `/hoje` (Mobile-First)
Tela mais usada no dia a dia. **Foco radical:** exibe apenas nós com `status = 'active'`.

- **Cabeçalho:** data atual + resumo discreto de XP ganho hoje + alerta sutil caso a semana anterior ainda não tenha revisão em `weekly_reviews`.
- **Card de Hábito (`habit`):**
  - **Cadência Semanal (`weekly`):** tag colorida do pilar + título + mini barra `completed_units / target_units` (`%`) + meta da semana (`2/4 nesta semana`) + botão primário de 1 toque (mínimo `48×48px`) alternando check-in do dia (`source: daily`).
  - **Cadência Mensal (`monthly` — V1.1):** tag colorida do pilar + badge `X/Y este mês (Mês/AA)` (esmeralda ao atingir a meta mensal) + botão primário **`+1 concluído no mês`** e botão secundário `Desfazer` quando houver registros no mês atual.
- **Card de Missão (`mission`):**
  - Tag do pilar + título + progresso `X / Y etapas`.
  - Lista inline de sub-etapas (`node_steps`); tocar em uma etapa marca/desmarca (undo permitido no mesmo dia enquanto `status != 'mastered'`).
- **Celebração de Maestria:** ao atingir `100%`, exibe toast/modal enxuto informando a conquista (`mastered`) e o nome do próximo nó recém-desbloqueado (se houver).
- **Estado vazio:** se todas as trilhas estiverem concluídas, exibe card único direcionando para `/revisao`.

### 3.3 Árvore de Habilidades — `/arvore` (Redesign V1.1 — Watch Dogs / RPG)
Visão estratégica estilo painel técnico/HUD em `bg-slate-950` com grade sutil (`.hud-grid-bg`), construída exclusivamente com **SVG + CSS Grid/Flexbox + Lucide Icons** (sem libs pesadas de grafo).

- **Desktop (`>= lg`):**
  - **Nó Core / Raiz** central no topo exibindo anel radial SVG de XP total do ciclo, ícone `Cpu`, `LVL {mastered + 1}` e contagem de habilidades dominadas.
  - **Ramificação SVG** (`viewBox="0 0 1000 76"`) ligando o Core ao centro exato de cada coluna de pilar ativo (`3` a `5` colunas em grid sem gap externo).
  - Dentro de cada coluna: cabeçalho HUD compacto + nós circulares em leve zigue-zague (`0`, `-26px`, `+26px`) conectados por curvas Bézier SVG.
- **Mobile (`< lg`):** resumo compacto do Core + abas horizontais roláveis por pilar ativo + trilha vertical centralizada estilo mapa de fases com nós circulares em zigue-zague e curvas SVG verticais (sem overflow horizontal em `375px`).

#### Estados Visuais dos Nós Circulares (`66px` disco + anel radial SVG `86px`)

| Status | Visual do Nó | Anel de Progresso SVG | Rótulo |
|---|---|---|---|
| `mastered` | Glow suave na cor do pilar, fundo translúcido aceso, ícone `Trophy`, micro-badge `Check` | `100%` fechado na cor do pilar | Apenas título curto (máx. 2 linhas) |
| `active` | Disco escuro destacado, pulso sutil `.hud-active-pulse` (respeita `prefers-reduced-motion`), ícone do pilar | Parcial preenchido na cor do pilar + badge `%` | Apenas título curto (máx. 2 linhas) |
| `locked` | Círculo escuro opaco (`slate-950`), borda tracejada, ícone `Lock` | Tracejado cinza (`#334155`) | Apenas título curto (máx. 2 linhas) |

#### Estados dos Conectores SVG
- **Curvas Bézier clicáveis (`viewBox="0 0 160 52"`):** ligam o centro inferior do nó anterior ao centro superior do próximo acompanhando o deslocamento em zigue-zague.
- **Até `mastered` ou `active`:** traço sólido `2.5px` na cor do pilar com glow sutil e pontos terminais.
- **Até `locked`:** traço tracejado apagado (`#334155`).

#### Modo Edição Desbloqueado (`/arvore` com `edit_unlocked_until > now()`)
Quando desbloqueado pela Revisão Semanal, cada coluna exibe controles inline discretos:
- Toggle de `1` ou `2` nós ativos na trilha (bloqueado com tooltip explicativo quando a soma global já estiver em 5 nós ativos).
- Botões `↑`/`↓` para reordenar nós não concluídos.
- Botão de editar título, frase de ação, cadência semanal/mensal, frequência/prazo ou sub-etapas (bloqueando reduzir `target_units < completed_units` ou remover etapa concluída).
- Ação **"Ativar"** (swap atômico `active ↔ locked` preservando XP e mantendo a ordem visual `mastered → active → locked`) e botão **"+ Adicionar nó"** no fim da trilha.

#### Drawer / Modal de Progresso (Semanal ou Mensal)
- **Desktop:** Drawer lateral direito (`440px`). **Mobile:** Bottom Sheet rolável.
- **Cabeçalho:** tag do pilar, status, título e `action_phrase` completa.
- **Bloco de XP:** número grande `completed_units / target_units` (`tabular-nums`), percentual e barra de progresso.
- **Sub-etapas (apenas `mission`):** lista de `node_steps` com data de conclusão (leitura; mutação rápida em `/hoje` ou `/revisao`).
- **Grade Semana a Semana (`weekly` e `mission` com `activated_at`):** grid compacto por semana ISO (`YYYYWW`):
  - **Verde (Perfeita / Concluída):** atingiu ou superou `weekly_frequency` (ou concluiu missão).
  - **Âmbar (Parcial / Progresso):** `0 < checkins < meta`.
  - **Cinza (Zerada):** `0` check-ins na semana.
- **Grade Mês a Mês (`habit` com `cadence = 'monthly'` — V1.1):** grid `M1..Mn` cobrindo pelo menos `duration_months` (expandindo caso o ciclo ultrapasse o prazo):
  - **Verde (Perfeito):** atingiu ou superou `monthly_frequency`.
  - **Âmbar (Parcial):** `0 < registros < monthly_frequency`.
  - **Cinza (Zerado):** `0` registros no mês atual ou passado.
  - **Tracejado (Futuro):** meses futuros ainda não alcançados dentro do prazo.
  - Clicar em qualquer célula exibe detalhe inline (`Mês X · Mmm/AA`, contagem vs meta e origem `tela Hoje` vs `revisão semanal`).

### 3.4 Revisão Semanal — `/revisao`
Ritual de fechamento semanal e único portão de edição estrutural.

- **Seletor de Semana:** padrão na **última semana fechada** (Seg–Dom), permitindo navegar para semanas anteriores já existentes no ciclo.
- **Bloco 1 — Lançamento Retroativo (`source: weekly_review`):**
  - Hábitos semanais ativos: strip de 7 botões **`S T Q Q S S D`** mostrando o que já foi marcado via `daily` (esmeralda) e permitindo marcar/desmarcar dias retroativos (ciano para `weekly_review`).
  - Hábitos mensais ativos (V1.1): card compacto com progresso `{X}/{meta} em {Mmm/AA}` e botões **`-1 no mês`** / **`+1 no mês`** (gravando `source: weekly_review`).
  - Missões ativas: checkboxes das sub-etapas com data de registro dentro da semana selecionada.
- **Bloco 2 — Gráfico Radar de XP (Recharts):**
  - Radar com 3 a 5 eixos (pilares ativos), escala fixa **`0–100%`**.
  - Toggle entre **"Aderência da Semana"** e **"XP Acumulado"**.
  - Abaixo do Radar, mini cards por pilar com percentual numérico e contagem de nós (`mastered / active / total`).
- **Bloco 3 — Fechamento & Trava de Edição:**
  - Campo opcional de nota qualitativa da semana.
  - Botão secundário **"Desbloquear Edição da Árvore"**: ativa janela de 30 min e oferece link direto para `/arvore`.
  - Botão primário **"Concluir Revisão Semanal"**: salva em `weekly_reviews`, retrava `edit_unlocked_until = null` e confirma o fechamento.
