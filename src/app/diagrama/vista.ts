// Traduz o estado da máquina para o que o diagrama desenha. Função pura: dá para testar sem DOM.
import { disasm } from "../../core/assembler.ts";
import { CPU_STATE, MAP, OWNER } from "../../core/machine.ts";
import type { Machine } from "../../core/machine.ts";
import type { Cache } from "../../core/cache.ts";
import { hex, inteiro } from "../formato";

export type Mestre = "cpu" | "dma";
export type Periferico = "timer" | "console" | "led" | "pic";
type Ligacao = "cpuI" | "cpuD" | "i" | "d" | "mmio" | "ram" | "dma" | Periferico;

/** Onde cada rua encontra a avenida do barramento (x do viewBox). */
export const ENTRADA: Record<Exclude<Ligacao, "cpuI" | "cpuD">, number> = {
  mmio: 125, d: 354, i: 454, ram: 573, dma: 816, timer: 125, console: 354, led: 573, pic: 816,
};

const ESTADOS = ["busca", "executa", "esperando", "espera o barramento", "dormindo (WFI)", "desligada"];

export const periferico = (addr: number): Periferico | "dma" =>
  addr >= MAP.PIC ? "pic" : addr >= MAP.LED ? "led" : addr >= MAP.DMA ? "dma" : addr >= MAP.CONSOLE ? "console" : "timer";

const faixa = (addr: number) => Math.floor(addr / 1024);

export function vista(m: Machine) {
  const { cpu, bus, dma, timer, console: serial, led, pic, icache, dcache, cycle } = m;
  const separada = icache !== dcache;
  const doCpu = bus.owner === OWNER.CPU, doDma = bus.owner === OWNER.DMA;
  const dono: Mestre | null = doCpu ? "cpu" : doDma ? "dma" : null;
  const alvoMmio = doCpu && cpu.busSrc === "mmio" ? periferico(cpu.busAddr) : null;

  const ruas: Partial<Record<Ligacao, Mestre>> = {};
  const recente = (c: Cache, ciclos: number) => c.last !== null && cycle - c.last.now <= ciclos;
  if (separada && recente(icache, 1)) ruas.cpuI = "cpu";
  if (recente(dcache, 1)) ruas.cpuD = "cpu";
  if (doDma) { ruas.dma = "dma"; ruas.ram = "dma"; }
  if (alvoMmio) { ruas.mmio = "cpu"; ruas[alvoMmio] = "cpu"; }
  else if (doCpu) { ruas[cpu.busSrc === "i" && separada ? "i" : "d"] = "cpu"; ruas.ram = "cpu"; }

  let carro: { x: number; mestre: Mestre } | null = null;
  if (dono) {
    const de = doDma ? ENTRADA.dma : alvoMmio ? ENTRADA.mmio : ruas.i ? ENTRADA.i : ENTRADA.d;
    const ate = alvoMmio ? ENTRADA[alvoMmio] : ENTRADA.ram;
    const p = 1 - bus.remaining / Math.max(1, bus.total);
    const volta = doCpu && !alvoMmio && !cpu.busWrite; // numa leitura, o dado vem da RAM
    carro = { x: volta ? ate + (de - ate) * p : de + (ate - de) * p, mestre: dono };
  }

  const cache = (c: Cache) => ({
    acertos: inteiro(c.hits), faltas: inteiro(c.misses),
    ultimo: c.last && recente(c, 2) ? (c.last.hit ? "acerto" : "falta") : "",
  });
  const copiando = dma.state === 1;
  const tocadas = doDma ? [dma.cur.src, dma.cur.dst] : doCpu && !alvoMmio ? [cpu.busAddr] : [];
  const latencias = pic.latencies.flat();

  return {
    dono, ruas, carro,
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
