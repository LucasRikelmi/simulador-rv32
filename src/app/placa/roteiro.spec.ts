import { assemble } from "../../core/assembler.ts";
import { Machine } from "../../core/machine.ts";
import type { MachineConfig } from "../../core/machine.ts";
import { PROGRAMS } from "../../core/programs.ts";
import type { AcessoCpu, Trecho } from "../../core/rastro.ts";
import { DEITADA, EM_PE, bloco, celulaConjunto, celulaVia, palavraNaRam, palavraNaVia, rota, trilha } from "./planta";
import type { Peca, Ret } from "./planta";
import { comprimento, recorte, suave, voo } from "./cinematica";
import { campoDoBit } from "./desenho";
import { instante, soma } from "./linha-do-tempo";
import { cicloEm, roteiro } from "./roteiro";

function rodar(fonte: string, cfg: Partial<MachineConfig> = {}): { m: Machine; trechos: Trecho[] } {
  const m = new Machine(cfg), trechos: Trecho[] = [];
  m.rastro.ligado = true;
  m.load(assemble(fonte));
  while (m.tick() && m.cycle < 20_000) for (const t of m.rastro.trechos) if (t.seq > (trechos.at(-1)?.seq ?? 0)) trechos.push(t);
  return { m, trechos };
}
const cenas = (t: Trecho, m: Machine) => roteiro(t, m.cfg).map((p) => p.cena.tipo);

describe("roteiro", () => {
  it.each<[string, Partial<MachineConfig>]>([
    ["padrão", {}], ["write-back", { writePolicy: "WB", cacheSizeBytes: 256 }], ["sem alocar na escrita", { writeAlloc: false }],
    ["acerto de 3 ciclos", { cacheHitCycles: 3 }], ["unificada", { cacheType: "unified" }], ["penalidade de 1", { missPenaltyCycles: 1, busWaitStates: 0 }],
  ])("os ciclos dos passos somam o custo medido (%s)", (_, cfg) => {
    for (const fonte of [PROGRAMS.disputa.source(), PROGRAMS.cpucopy.source(1024), PROGRAMS.dma.source(64)]) {
      const { m, trechos } = rodar(fonte, cfg);
      expect(trechos.length).toBeGreaterThan(20);
      for (const t of trechos) {
        const passos = roteiro(t, m.cfg);
        let agora = t.inicio;
        for (const p of passos) {
          expect(p.ciclos[0]).toBe(agora);
          expect(p.ciclos[1]).toBeGreaterThanOrEqual(agora);
          agora = p.ciclos[1];
          expect(`${p.titulo} ${p.texto}`).not.toMatch(/undefined|NaN/);
        }
        expect(agora).toBe(t.fim);
      }
    }
  });

  it("falta vai até a RAM; o acerto seguinte, na mesma linha, não", () => {
    const { m, trechos } = rodar("lw t0, 0x300(zero)\nlw t1, 0x304(zero)\necall");
    const [falta, acerto] = trechos.filter((t): t is AcessoCpu => t.tipo === "dado");
    expect(cenas(falta, m)).toEqual(["origem", "campos", "pulso", "consulta", "pulso", "ram", "pulso", "instala", "pulso", "fim"]);
    expect(cenas(acerto, m)).toEqual(["origem", "campos", "pulso", "consulta", "pulso", "fim"]);
  });

  it("com write-back, a linha alterada que sai volta para a RAM com o endereço certo", () => {
    // 256 B em 2 vias de 16 B: endereços a cada 128 B caem no mesmo conjunto.
    const { m, trechos } = rodar("sw t0, 0x300(zero)\nlw t0, 0x380(zero)\nlw t0, 0x400(zero)\necall", { writePolicy: "WB", cacheSizeBytes: 256 });
    const t = trechos.filter((x): x is AcessoCpu => x.tipo === "dado").at(-1)!;
    expect(t.devolveu).toBe(true);
    const volta = roteiro(t, m.cfg).find((p) => p.titulo.startsWith("Antes"))!;
    expect(volta.cena).toMatchObject({ tipo: "pulso", de: "l1d", ate: "ram", palavras: [0x300] });
  });

  it("a linha do tempo começa no primeiro passo e termina no último ciclo", () => {
    const { m, trechos } = rodar(PROGRAMS.cpucopy.source(64));
    const t = trechos.find((x) => x.tipo === "dado")!, passos = roteiro(t, m.cfg), duracoes = passos.map((p) => p.segundos);
    expect(instante(duracoes, 0)).toEqual({ passo: 0, p: 0 });
    const fim = instante(duracoes, soma(duracoes) + 5);
    expect(fim).toEqual({ passo: passos.length - 1, p: 1 });
    expect(cicloEm(passos[fim.passo], fim.p)).toBe(t.fim);
  });
});

describe("cinemática", () => {
  it("parte e chega parada", () => {
    const v = (p: number) => (suave(p + 1e-4) - suave(p - 1e-4)) / 2e-4;
    expect(suave(0)).toBe(0); expect(suave(1)).toBe(1); expect(suave(0.5)).toBeCloseTo(0.5);
    expect(v(0.001)).toBeLessThan(0.01); expect(v(0.999)).toBeLessThan(0.01); expect(v(0.5)).toBeCloseTo(1.875, 2);
  });
  it("o voo liga os dois quadros sem salto e se afasta em viagens longas", () => {
    const a = { cx: 100, cy: 100, w: 20 }, b = { cx: 1200, cy: 300, w: 10 };
    const perto = (x: typeof a, y: typeof a) => { for (const k of ["cx", "cy", "w"] as const) expect(x[k]).toBeCloseTo(y[k], 1); };
    perto(voo(a, b, 1e-6), a); perto(voo(a, b, 1 - 1e-6), b);
    expect(voo(a, b, 0.5).w).toBeGreaterThan(500);
    perto(voo(a, { ...a, w: 80 }, 0.5), { ...a, w: 40 });
  });
  it("o recorte respeita o comprimento e passa pelos cantos", () => {
    const pts = [{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 30, y: 10 }];
    expect(comprimento(recorte(pts, 5, 25))).toBeCloseTo(20);
    expect(recorte(pts, 5, 25)).toContainEqual({ x: 0, y: 10 });
  });
});

describe("planta", () => {
  const dentro = (a: Ret, b: Ret) => { expect(a.x).toBeGreaterThanOrEqual(b.x); expect(a.y).toBeGreaterThanOrEqual(b.y); expect(a.x + a.w).toBeLessThanOrEqual(b.x + b.w + 1e-9); expect(a.y + a.h).toBeLessThanOrEqual(b.y + b.h + 1e-9); };
  it.each([["deitada", DEITADA], ["em pé", EM_PE]])("%s: as peças cabem, não se sobrepõem e toda rota é ortogonal", (_, p) => {
    const pecas = Object.entries(p.pecas) as [Peca, Ret][];
    pecas.forEach(([, a], i) => {
      dentro(a, { x: 0, y: 0, w: p.w, h: p.h });
      for (const [, b] of pecas.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    });
    for (const [de] of pecas) for (const bit of [0, 31]) {
      if (de === "ram") continue;
      const pts = trilha(rota(p, de, "ram"), bit);
      for (let i = 1; i < pts.length; i++) expect(pts[i].x === pts[i - 1].x || pts[i].y === pts[i - 1].y).toBe(true);
    }
  });
  it.each([[1, 2], [2, 4], [8, 16]])("a linha cabe na célula com %i vias e %i palavras", (vias, palavras) => {
    const chip = DEITADA.pecas.l1d;
    for (const s of [0, 31, 2047]) {
      const cel = celulaConjunto(chip, s);
      dentro(cel, chip);
      for (let v = 0; v < vias; v++) { const via = celulaVia(cel, v, vias); dentro(via, cel); for (let i = 0; i < palavras; i++) dentro(palavraNaVia(via, i, palavras), via); }
    }
  });
  it("a última palavra da RAM fica no último bloco", () => { dentro(palavraNaRam(DEITADA.pecas.ram, 0xfffc), bloco(DEITADA.pecas.ram, 63)); });
  it("os campos cobrem os 32 bits na ordem tag, conjunto e byte", () => {
    const c = { offsetBits: 4, indexBits: 5 };
    expect([31, 9, 8, 4, 3, 0].map((b) => campoDoBit(b, c))).toEqual(["tag", "tag", "conjunto", "conjunto", "byte", "byte"]);
  });
});
