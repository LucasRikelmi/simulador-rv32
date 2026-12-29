import type { Bloco } from "../cena";
import type { Vaga } from "../maquete";
import { PEDIDO, ciclos, custo, dados, fila, passeio, rodar } from "./base";
import type { Passeio } from "./base";

// Uma cache de quatro lugares, para dar para acompanhar. Cada letra é uma linha de 16 bytes.
const PROGRAMA = `
.org 0
    li   a0, 0x400
    lw   t0, 0(a0)          ; A
    lw   t1, 16(a0)         ; B
    lw   t2, 32(a0)         ; C
    lw   t3, 48(a0)         ; D
    lw   t0, 0(a0)          ; A de novo
    lw   t4, 64(a0)         ; E
    lw   t1, 16(a0)         ; B de novo
    ecall
`;

export function medirCheia() {
  const m = rodar(PROGRAMA, { cacheSizeBytes: 64, cacheAssoc: 4 });
  m.run(5000);
  const d = dados(m.rastro.trechos);
  return { vagas: d.map((t) => t.via), acertos: d.map((t) => t.acerto), ida: custo(d[0]), repetida: custo(d[4]), volta: custo(d[6]) };
}

const LETRAS: Record<"A" | "B" | "C" | "D" | "E", Bloco & { vaga: Vaga }> = {
  A: { cor: "#4da8e8", texto: "A", vaga: "ram:7" }, B: { cor: "#ffc857", texto: "B", vaga: "ram:9" }, C: { cor: "#3fa874", texto: "C", vaga: "ram:14" },
  D: { cor: "#e88a5c", texto: "D", vaga: "ram:19" }, E: { cor: "#b8c7dd", texto: "E", vaga: "ram:22" },
};
const { A, B, C, D, E } = LETRAS;

export function cheia(m = medirCheia()): Passeio {
  const na = (acesso: number) => `cache:${m.vagas[acesso]}` as const;
  return passeio({
    chave: "cheia", rotulo: "Mesa cheia", programa: "stride64",
    titulo: "O que sai quando não cabe mais nada",
    resumo: "A cache é rápida porque é pequena. Uma hora ela enche, e alguém precisa sair.",
  }, { vagasCache: 4, inicio: new Map(Object.values(LETRAS).map(({ vaga, cor, texto }) => [vaga, { cor, texto }])) }, [
    { titulo: "Cinco coisas para usar, quatro lugares", peca: null, foco: "tudo", destaca: Object.values(LETRAS).map((l) => l.vaga),
      texto: "A mesa deste computador só tem quatro lugares. O programa vai precisar de cinco blocos." },
    { titulo: "Os quatro primeiros cabem", peca: "cache", foco: "viagem",
      viagens: fila([A, B, C, D].map((l, n) => ({ bloco: l, de: l.vaga, para: na(n) })), { dura: 3.6, passo: 0.8 }),
      texto: `Cada um exigiu uma ida à RAM, de ${ciclos(m.ida)}. Agora a mesa está cheia.` },
    { titulo: "O A é usado de novo", peca: "cpu", foco: ["cpu", "cache"],
      viagens: [{ bloco: A, de: na(4), para: "cpu:0", sai: 0.8, dura: 1.9 }],
      texto: `Ele está na mesa: ${ciclos(m.repetida)}. A cache também anota que o A acabou de ser usado, e isso vai importar.` },
    { titulo: "Chega a vez do E, e não há lugar", peca: "cache", foco: "cache", destaca: [na(1)],
      texto: "A regra aqui é tirar o que está parado há mais tempo. O A escapou, porque foi usado agora há pouco. Sai o B." },
    { titulo: "O B sai, o E entra", peca: "cache", foco: "viagem", some: [{ vaga: na(5), em: 0.5 }],
      viagens: [{ bloco: E, de: E.vaga, para: na(5), sai: 1.1, dura: 3.6 }],
      texto: "Nada se perdeu: a mesa guarda só cópias, e o B continua na RAM. O que se perdeu foi a pressa." },
    { titulo: "E agora o programa pede o B", peca: "ram", foco: "viagem",
      nasce: [{ vaga: "cpu:conta", bloco: PEDIDO, em: 0.3 }],
      viagens: [{ bloco: PEDIDO, de: "cpu:conta", para: "cache:espera", sai: 0.9, dura: 1.7, leva: true }, { bloco: PEDIDO, de: "cache:espera", para: "ram:espera", sai: 3, dura: 3, leva: true }],
      texto: "Ele estava aqui há um instante. O pedido procura na mesa, não acha e vai até a estante outra vez." },
    { titulo: `Mais ${ciclos(m.volta)}, e outro que sai`, peca: "cache", foco: "viagem", some: [{ vaga: "ram:espera", em: 0.2 }, { vaga: na(6), em: 0.8 }],
      viagens: [{ bloco: B, de: B.vaga, para: na(6), sai: 1.4, dura: 3.6 }],
      texto: "Para o B voltar, sai o C, que agora é o mais parado. Se o programa pedir o C em seguida, tudo se repete." },
    { titulo: "Trabalhar com mais do que cabe sai caro", peca: null, foco: "tudo",
      texto: "O computador passa o tempo trocando coisas de lugar. Acontece o mesmo quando a RAM enche: o sistema usa o disco, bem mais lento, e a máquina parece travar." },
  ]);
}
