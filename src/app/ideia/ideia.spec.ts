import { TestBed } from "@angular/core/testing";
import { App } from "../app";
import { caminho, camera, frente, iso } from "./cenario";
import { CORES, historia, medir } from "./historia";

describe("passeio", () => {
  const medidas = medir(), atos = historia(medidas);

  it("os números do texto vêm de um programa que copiou a foto de verdade", () => {
    expect(medidas.foto.map((c) => "#" + c.toString(16).padStart(6, "0"))).toEqual(CORES.map((c) => c.toLowerCase()));
    expect(medidas.primeira).toBeGreaterThan(medidas.seguintes);
    expect(medidas.dma).toBeLessThan(medidas.cpu); // o texto afirma que o DMA levou mais em menos tempo
    expect(atos.some((a) => a.titulo.includes(`${medidas.primeira} ciclos`))).toBe(true);
  });

  it("a tela só ganha os blocos que viajaram até ela, na ordem", () => {
    let desenhados = 0;
    for (const a of atos) {
      if (a.viagem?.rota.at(-1) === "tela") { expect(a.viagem.blocos).toEqual(Array.from({ length: a.naTela - desenhados }, (_, k) => desenhados + k)); desenhados = a.naTela; }
      expect(a.naTela).toBe(desenhados);
    }
    expect(desenhados).toBe(16);
  });

  it("todo bloco chega ao destino antes do fim do passo, e a câmera nunca salta", () => {
    for (const a of atos) if (a.viagem) {
      const pts = caminho(a.viagem.rota), n = a.viagem.blocos.length;
      let total = 0;
      for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      expect(frente(pts, n, 1) - (n - 1) * 62).toBeCloseTo(total);
    }
    for (let i = 1; i < atos.length; i++) {
      const antes = camera(atos, { passo: i - 1, p: 1 }, 2), depois = camera(atos, { passo: i, p: 0 }, 2);
      expect(depois.cx).toBeCloseTo(antes.cx); expect(depois.cy).toBeCloseTo(antes.cy); expect(depois.w).toBeCloseTo(antes.w);
    }
    expect(iso(10, 10).x).toBeCloseTo(0);
  });
});

describe("guias", () => {
  afterEach(() => { history.replaceState(null, "", location.pathname); });

  it("trocar de guia esconde o simulador sem perder a máquina, e o endereço acompanha", async () => {
    const f = TestBed.createComponent(App);
    await f.whenStable();
    const el: HTMLElement = f.nativeElement, sim = () => el.querySelector<HTMLElement>("#conteudo-simulador")!;
    const programa = sim().querySelector("rv-programa");
    el.querySelector<HTMLButtonElement>("#guia-ideia")!.click();
    await f.whenStable();
    expect(sim().hidden).toBe(true);
    expect(el.querySelector("#conteudo-ideia")).not.toBeNull();
    expect(location.hash).toBe("#ideia");
    el.querySelector<HTMLButtonElement>("#guia-simulador")!.click();
    await f.whenStable();
    expect(sim().hidden).toBe(false);
    expect(sim().querySelector("rv-programa")).toBe(programa);
    expect(location.hash).toBe("");
  });
});
