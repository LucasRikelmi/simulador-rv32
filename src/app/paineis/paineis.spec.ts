import { TestBed } from "@angular/core/testing";
import { DEFAULT_CONFIG } from "../../core/machine.ts";
import { Simulador } from "../simulador";
import { Configuracao } from "./configuracao";
import { compararCopia, compararPasso } from "./experimentos";
import { grade, posicao } from "./grade-cache";
import { Registradores } from "./registradores";

describe("Configuracao", () => {
  it("recusa uma cache menor que um conjunto e não mexe na máquina", async () => {
    const f = TestBed.createComponent(Configuracao);
    await f.whenStable();
    const el: HTMLElement = f.nativeElement, sim = TestBed.inject(Simulador), antes = sim.maquina();
    const escolher = (campo: string, texto: string) => {
      const s = [...el.querySelectorAll("label")].find((l) => l.textContent!.includes(campo))!.querySelector("select")!;
      s.selectedIndex = [...s.options].findIndex((o) => o.text === texto);
      s.dispatchEvent(new Event("change"));
    };
    escolher("Tamanho", "256");
    escolher("Associatividade", "8");
    escolher("Linha", "64");
    await f.whenStable();
    expect(el.textContent).toContain("não comporta 8 vias de 64 B");
    expect(el.querySelector<HTMLButtonElement>(".principal")!.disabled).toBe(true);
    expect(sim.maquina()).toBe(antes);

    escolher("Linha", "32");
    await f.whenStable();
    el.querySelector<HTMLButtonElement>(".principal")!.click();
    await f.whenStable();
    expect(sim.maquina().dcache).toMatchObject({ sets: 1, assoc: 8, lineBytes: 32 });
    expect(el.textContent).toContain("Configuração aplicada");
  });
});

describe("Registradores", () => {
  it("destaca só o que mudou no último avanço", async () => {
    const sim = TestBed.inject(Simulador);
    sim.fonte.set("li a0, 7\nli a1, 9\necall");
    sim.montarEditor();
    const f = TestBed.createComponent(Registradores);
    await f.whenStable();
    const destacados = () => [...(f.nativeElement as HTMLElement).querySelectorAll(".mudou dt")].map((d) => d.textContent!.trim());
    expect(destacados()).toEqual([]);
    sim.passoInstrucao();
    await f.whenStable();
    expect(destacados()).toEqual(["x10 a0"]);
    sim.passoInstrucao();
    await f.whenStable();
    expect(destacados()).toEqual(["x11 a1"]);
  });
});

describe("Experimentos", () => {
  it("DMA ganha na cópia de 64 B e a ordem de acesso muda a taxa de acerto", () => {
    expect(compararCopia(64, DEFAULT_CONFIG)).toEqual({ cpu: 744, dma: 170, razao: 744 / 170, terminou: true });
    const p = compararPasso(DEFAULT_CONFIG);
    expect(p.ordem.acerto).toBeGreaterThan(p.saltos.acerto);
  });
});

describe("grade da cache", () => {
  it.each([[32, 2], [256, 1], [1, 8], [2048, 1]])("%i conjuntos × %i vias cabem na largura sem sobreposição", (conjuntos, vias) => {
    const g = grade(conjuntos, vias, 700), vistas = new Set<string>();
    for (let s = 0; s < conjuntos; s++) for (let v = 0; v < vias; v++) {
      const [x, y] = posicao(g, s, v);
      vistas.add(`${x},${y}`);
      expect(x + g.celula).toBeLessThanOrEqual(700);
      expect(y + g.celula).toBeLessThanOrEqual(g.altura);
    }
    expect(vistas.size).toBe(conjuntos * vias);
  });
});
