# Simulador RV32

Um computador RISC-V rodando no navegador, um ciclo por vez: CPU, cache L1, barramento, DMA, interrupções e periféricos. Escolha um programa ou escreva o seu em assembly e siga um endereço da CPU até a RAM, com os bits, os valores e os ciclos daquele acesso.

**No ar:** https://simulador.lucasrikelmi.dev/

![Uma linha de quatro palavras voltando da RAM para a cache, bit a bit, pelas 32 trilhas do barramento](docs/viagem.png)

## O que ele simula

- 34 instruções do RV32I e 8 pseudoinstruções, com montador próprio
- Cache L1 separada ou unificada, com tamanho, vias, linha, substituição e escrita configuráveis
- Barramento disputado por CPU e DMA, com prioridade fixa ou round-robin
- Interrupções com `mepc`, `MRET` e `WFI`; timer, console, LED e DMA mapeados em memória

## A viagem de um dado

O botão "Seguir o próximo acesso" avança a máquina até a próxima leitura, escrita, busca de instrução, acesso a periférico ou rajada do DMA e refaz o caminho passo a passo. Cada trilha acesa é um bit do endereço ou do valor, e o custo é o medido pela máquina. Só a divisão de uma transação entre ida, leitura e volta é da animação: o modelo conhece apenas o total.

- O núcleo registra cada acesso em `src/core/rastro.ts`. O registro só observa, e um teste confere que ligá-lo não muda nenhum ciclo.
- `roteiro.ts` transforma o registro em passos com texto, duração e ciclos. A soma dos ciclos dos passos é o custo medido, e isso também é testado.
- `cinematica.ts` move os dados com aceleração nula nas pontas (mínimo jerk) e a câmera com o voo de Van Wijk e Nuij, que afasta, viaja e aproxima.
- Tudo é função do tempo, por isso dá para pausar, voltar e arrastar. Quem pede menos movimento no sistema vê os passos parados.

## A guia "Entenda a ideia"

Explica o computador sem termos técnicos, em cinco passeios de cerca de um a dois minutos: uma foto que vai para a tela, uma conta, uma tecla apertada, dois pedidos ao mesmo tempo e uma cache cheia.

- Cada passeio, em `src/app/ideia/passeios/`, roda um programa de verdade, e os ciclos citados no texto são lidos dessa execução. Se o modelo mudar, os números mudam junto.
- Um passeio só declara o que se move. `cena.ts` calcula o quadro de qualquer instante a partir dessa lista.
- Os testes percorrem os cinco passeios a 60 quadros por segundo e falham se um bloco ou a câmera der um tranco, ou se algo mudar de lugar na troca de passo.
- Não há vídeo nem biblioteca de animação: é canvas.

![O bloco leva a foto pelo barramento até a tela](docs/passeio.png)

## Limites do modelo

É um modelo didático, sem pipeline. A cache guarda só as etiquetas: ela decide quanto custa cada acesso, e os dados ficam sempre na RAM.

## Como o código se divide

| Pasta | O que tem |
|---|---|
| `src/core/` | O computador, em TypeScript puro. Não conhece Angular nem DOM e não tem dependências. |
| `src/app/simulador.ts` | O serviço que avança a máquina e avisa a tela. |
| `src/app/placa/` | A placa e a animação: planta, câmera, roteiro e desenho. |
| `src/app/ideia/` | A guia "Entenda a ideia": passeios, motor da cena e maquete isométrica. |
| `src/app/paineis/`, `src/app/painel-programa/` | Um componente Angular por parte da tela. |
| `tests/` | Testes do núcleo, no Node, sem navegador. |

**Por que a máquina não é feita de signals.** Ela muda milhares de vezes por segundo. O serviço `Simulador` avança a máquina e publica um contador, `quadro`, no máximo uma vez por quadro de animação. Os componentes derivam o que mostram desse contador, com `computed`. Métricas, memória e eventos usam um segundo contador, a cada 120 ms.

A placa, a cache e a linha do tempo do barramento são canvas: a câmera vai da placa inteira até uma palavra da RAM, e uma cache de 16 KB com linhas de 8 bytes tem 2048 células.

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
