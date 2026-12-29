// Traduz o estado da máquina para o que a placa desenha ao vivo. Função pura: dá para testar sem DOM.
import { disasm } from "../../core/assembler.ts";
import { CPU_STATE, MAP, OWNER } from "../../core/machine.ts";
import type { Machine } from "../../core/machine.ts";
import type { Cache } from "../../core/cache.ts";
import { hex, inteiro } from "../formato";
import type { Peca } from "./planta";

export type Mestre = "cpu" | "dma";
export type Periferico = "timer" | "console" | "led" | "pic";
/** O que está nas trilhas agora. `p` é a fração já paga da transação. */
export interface Trafego { de: Peca; ate: Peca; palavras: number[]; p: number; mestre: Mestre }

const ESTADOS = ["busca", "executa", "esperando", "espera o barramento", "dormindo (WFI)", "desligada"];

export const periferico = (addr: number): Periferico | "dma" =>
  addr >= MAP.PIC ? "pic" : addr >= MAP.LED ? "led" : addr >= MAP.DMA ? "dma" : addr >= MAP.CONSOLE ? "console" : "timer";

export const faixa = (addr: number) => Math.floor(addr / 1024);

export function vista(m: Machine) {
  const { cpu, bus, dma, timer, console: serial, led, pic, icache, dcache, cycle } = m;
  const separada = icache !== dcache;
  const doCpu = bus.owner === OWNER.CPU, doDma = bus.owner === OWNER.DMA;
  const dono: Mestre | null = doCpu ? "cpu" : doDma ? "dma" : null;
  const alvoMmio = doCpu && cpu.busSrc === "mmio" ? periferico(cpu.busAddr) : null;

  const recente = (c: Cache, ciclos: number) => c.last !== null && cycle - c.last.now <= ciclos;

  let trafego: Trafego | null = null;
  if (dono) {
    const p = 1 - bus.remaining / Math.max(1, bus.total);
    // Toda transação tem ida (endereço) e volta (dado). Escrita e DMA mudam o que viaja em cada metade.
    const ida = p < 0.5, metade = ida ? p * 2 : p * 2 - 1;
    if (doDma) {
      const palavras = [m.ram32(dma.cur.src)];
      trafego = ida ? { de: "ram", ate: "dma", palavras, p: metade, mestre: dono } : { de: "dma", ate: "ram", palavras, p: metade, mestre: dono };
    } else {
      const de: Peca = alvoMmio ? "cpu" : cpu.busSrc === "i" && separada ? "l1i" : "l1d", ate: Peca = alvoMmio ?? "ram";
      trafego = cpu.busWrite || ida
        ? { de, ate, palavras: [cpu.busAddr], p: cpu.busWrite ? p : metade, mestre: dono }
        : { de: ate, ate: de, palavras: [alvoMmio ? 0 : m.ram32(cpu.busAddr & ~3)], p: metade, mestre: dono };
    }
  }

  const cache = (c: Cache) => ({
    acertos: inteiro(c.hits), faltas: inteiro(c.misses),
    ultimo: c.last && recente(c, 2) ? (c.last.hit ? "acerto" : "falta") : "",
  });
  const copiando = dma.state === 1;
  const tocadas = doDma ? [dma.cur.src, dma.cur.dst] : doCpu && !alvoMmio ? [cpu.busAddr] : [];
  const latencias = pic.latencies.flat();

  return {
    dono, trafego,
    cpu: {
      estado: ESTADOS[cpu.state], pc: hex(cpu.pc), ir: cycle ? hex(cpu.ir) : "—",
      instrucao: cycle ? disasm(cpu.ir, cpu.irPc) : "—",
      interrupcao: cpu.inIsr ? "atendendo" : cpu.mie ? "habilitada" : "desabilitada",
      instrucoes: inteiro(m.instret), ativa: cpu.state === CPU_STATE.EXEC || cpu.state === CPU_STATE.FETCH,
    },
    separada, i: cache(icache), d: cache(dcache),
    ram: {
      tocadas: tocadas.map(faixa),
      transacoes: inteiro(dcache.memOps + (separada ? icache.memOps : 0) + dma.bytesMoved / m.cfg.busWidthBytes),
    },
    dma: {
      estado: ["ocioso", "copiando", "terminou"][dma.state], ativo: copiando,
      origem: dma.len ? hex(copiando ? dma.cur.src : dma.src, 4) : "—",
      destino: dma.len ? hex(copiando ? dma.cur.dst : dma.dst, 4) : "—",
      restam: dma.len ? `${dma.state === 0 ? dma.len : dma.left} B` : "—",
      progresso: dma.state === 0 || !dma.len ? 0 : 1 - dma.left / dma.len,
      espera: inteiro(dma.stalls),
    },
    timer: { texto: timer.ctrl ? `${timer.count}/${timer.period}` : "desligado", progresso: timer.ctrl ? timer.count / timer.period : 0 },
    console: {
      estado: serial.rxReady ? "tecla à espera" : serial.txBusy ? "enviando" : "",
      saida: serial.output ? `…${serial.output.slice(-16)}` : "sem saída",
    },
    led: { aceso: !!led.on, texto: `${inteiro(led.toggles)} ${led.toggles === 1 ? "troca" : "trocas"}` },
    pic: {
      linhas: ["timer", "console", "DMA"].map((nome, v) => ({ nome, pendente: !!(pic.pending & (1 << v)), mascarada: !!(pic.mask & (1 << v)) })),
      texto: latencias.length ? `${latencias.length} ${latencias.length === 1 ? "atendida" : "atendidas"}, última em ${latencias.at(-1)} ciclos` : "nenhuma atendida",
      sinal: pic.pending !== 0 || (cpu.inIsr && cpu.state === CPU_STATE.STALL),
    },
  };
}
