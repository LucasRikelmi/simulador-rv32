# Simulador RV32

Um computador RISC-V rodando no navegador, um ciclo por vez: CPU, cache L1, barramento, DMA, interrupções e periféricos. Escolha um programa ou escreva o seu em assembly e veja quem ocupa o barramento, quando a cache acerta e quanto custa cada interrupção.

![Planta do computador: o barramento é uma avenida entre CPU, caches, RAM, DMA e periféricos](docs/diagrama.png)

## O que ele simula

- 34 instruções do RV32I e 8 pseudoinstruções, com montador próprio
- Cache L1 separada ou unificada, com tamanho, vias, linha, substituição e escrita configuráveis
- Barramento disputado por CPU e DMA, com prioridade fixa ou round-robin
- Interrupções com `mepc`, `MRET` e `WFI`; timer, console, LED e DMA mapeados em memória

É um modelo didático, sem pipeline. A cache guarda só as etiquetas: ela decide quanto custa cada acesso, e os dados ficam sempre na RAM.

## Como o código se divide

| Pasta | O que tem |
|---|---|
| `src/core/` | O computador, em TypeScript puro. Não conhece Angular nem DOM e não tem dependências. |
| `src/app/simulador.ts` | O serviço que avança a máquina e avisa a tela. |
| `src/app/diagrama/`, `src/app/paineis/`, `src/app/painel-programa/` | Um componente Angular por parte da tela. |
| `tests/` | Testes do núcleo, no Node, sem navegador. |

**Por que a máquina não é feita de signals.** Ela muda milhares de vezes por segundo. O serviço `Simulador` avança a máquina e publica um contador, `quadro`, no máximo uma vez por quadro de animação. Os componentes derivam o que mostram desse contador, com `computed`. Métricas, memória e eventos usam um segundo contador, a cada 120 ms.

O diagrama é SVG no template. Cache e linha do tempo do barramento são canvas, porque uma cache de 16 KB com linhas de 8 bytes tem 2048 células.

## Rodar

Precisa do Node 22.22.3 ou mais novo.

```bash
npm ci
npm start       # http://localhost:4200
npm test        # núcleo e tela
npm run build   # gera dist/
```

A cada push na `main`, o GitHub Actions testa, compila e publica no GitHub Pages.

## Origem

Nasceu em Excel e VBA, para um seminário de Arquitetura de Computadores, e depois virou uma página do [meu portfólio](https://lucasrikelmi.dev). O botão "Planilha original" carrega a configuração daquela versão.

Código sob licença MIT. As fontes Archivo e JetBrains Mono seguem a SIL Open Font License, em `src/fontes/`.
