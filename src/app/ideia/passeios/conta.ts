import { COR } from "../../placa/pincel";
import type { Bloco } from "../cena";
import type { Vaga } from "../maquete";
import { buscas, ciclos, custo, dados, fila, passeio, rodar } from "./base";
import type { Passeio } from "./base";

const PROGRAMA = `
.org 0
    la   a0, valores
    lw   t0, 0(a0)          ; preço
    lw   t1, 4(a0)          ; frete
    add  t2, t0, t1
    sw   t2, 8(a0)
    ecall
.org 0x300
valores:
    .word 30, 12, 0
`;

export function medirConta() {
  const m = rodar(PROGRAMA);
  m.run(5000);
  const d = dados(m.rastro.trechos), b = buscas(m.rastro.trechos), soma = b.findIndex((t) => t.pc === 0x10);
  return {
    ordens: custo(b[0]), numero: custo(d[0]), vizinho: custo(d[1]), guardar: custo(d[2]),
    // Da ordem de somar já lida até o começo da ordem seguinte, só a conta acontece.
    soma: b[soma + 1].inicio - b[soma].fim - 1, total: m.cycle, resultado: m.ram32(0x308),
  };
}

const ordem = (texto: string): Bloco => ({ cor: COR.codigo, texto }), numero = (texto: string): Bloco => ({ cor: COR.parado, texto });
const ORDENS = [ordem("1"), ordem("2"), ordem("3"), ordem("4")], TRINTA = numero("30"), DOZE = numero("12");

export function conta(m = medirConta()): Passeio {
  const r = numero(String(m.resultado));
  const inicio = new Map<Vaga, Bloco>([...ORDENS.map((o, n): [Vaga, Bloco] => [`ram:${n + 1}`, o]), ["ram:14", TRINTA], ["ram:15", DOZE]]);
  return passeio({
    chave: "conta", rotulo: "Uma conta", programa: "cpucopy",
    titulo: "Quanto o computador anda para somar 30 + 12",
    resumo: "Somar é a parte fácil. Veja tudo o que precisa se mover antes e depois da conta.",
  }, { vagasCache: 8, inicio }, [
    { titulo: "Quanto é 30 + 12?", peca: null, foco: "tudo",
      texto: "Um preço e um frete estão guardados na memória. Falta somar os dois e guardar o total." },
    { titulo: "As ordens também moram na memória", peca: "ram", foco: "ram", destaca: ["ram:1", "ram:2", "ram:3", "ram:4"],
      texto: "Um programa é uma lista de ordens bem simples: pegue este número, pegue aquele, some, guarde. São os blocos numerados." },
    { titulo: "Primeiro vêm as ordens", peca: "cache", foco: "viagem",
      viagens: fila(ORDENS.map((bloco, n) => ({ bloco, de: `ram:${n + 1}` as const, para: `cache:${n}` as const })), { dura: 3.6 }),
      texto: `Sem elas, o processador não sabe o que fazer. Só a primeira ida à RAM custou ${ciclos(m.ordens)}.` },
    { titulo: "Depois, os números", peca: "cache", foco: "viagem",
      viagens: fila([{ bloco: TRINTA, de: "ram:14", para: "cache:4" }, { bloco: DOZE, de: "ram:15", para: "cache:5" }], { dura: 3.6 }),
      texto: `O 30 levou ${ciclos(m.numero)}. O 12 era vizinho dele e veio junto.` },
    { titulo: "Do lado do processador há gavetas", peca: "cpu", foco: ["cpu", "cache"],
      viagens: fila([{ bloco: TRINTA, de: "cache:4", para: "cpu:0" }, { bloco: DOZE, de: "cache:5", para: "cpu:1" }], { dura: 1.9, passo: 0.6 }),
      texto: "Elas se chamam registradores. São poucas, 32 neste modelo, e o processador só faz contas com o que está nelas." },
    { titulo: `A soma leva ${ciclos(m.soma)}`, peca: "cpu", foco: "cpu",
      viagens: [
        { bloco: TRINTA, de: "cpu:0", para: "cpu:a", sai: 0.7, dura: 1.1 }, { bloco: DOZE, de: "cpu:1", para: "cpu:b", sai: 0.9, dura: 1.1 },
        { bloco: TRINTA, de: "cpu:a", para: "cpu:conta", sai: 2.4, dura: 0.8, leva: true, funde: true }, { bloco: DOZE, de: "cpu:b", para: "cpu:conta", sai: 2.4, dura: 0.8, leva: true, funde: true },
        { bloco: r, de: "cpu:conta", para: "cpu:2", sai: 4.2, dura: 1.1, leva: true },
      ],
      nasce: [{ vaga: "cpu:conta", bloco: r, em: 3.15 }],
      texto: `Os dois números entram, e sai ${m.resultado}. Esta é a única parte do caminho que é conta de verdade.` },
    { titulo: "O total volta para a memória", peca: "ram", foco: "viagem",
      viagens: fila([{ bloco: r, de: "cpu:2", para: "ram:16" }], { dura: 3.8 }),
      texto: `A gaveta vai ser reaproveitada logo, então o resultado precisa ser guardado. Mais ${ciclos(m.guardar)}.` },
    { titulo: `Foram ${ciclos(m.total)}, e a soma usou ${m.soma}`, peca: null, foco: "tudo",
      texto: "O resto foi buscar, esperar e guardar. Por isso um computador mais rápido nem sempre é o que calcula mais depressa: muitas vezes é o que espera menos pela memória." },
  ]);
}
