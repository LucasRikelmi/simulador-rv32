import { TestBed } from "@angular/core/testing";
import { App } from "../app";
import { CATALOGO } from "../catalogo";
import { blocos, camera, emViagem, luz } from "./cena";
import { PORTA, forma, iso, lugarDe } from "./maquete";
import type { Lugar, Vaga } from "./maquete";
import { PASSEIOS } from "./passeios";
import { FOTO } from "./passeios/base";
import { medirCheia } from "./passeios/cheia";
import { medirConta } from "./passeios/conta";
import { medirDisputa } from "./passeios/disputa";
import { medirFoto } from "./passeios/foto";
import { medirTecla } from "./passeios/tecla";

describe("o texto dos passeios vem do que a máquina fez", () => {
  it("foto: foi copiada de verdade, e o DMA levou mais em menos tempo", () => {
    const m = medirFoto();
    expect(m.copia.map((c) => "#" + c.toString(16).padStart(6, "0"))).toEqual(FOTO);
    expect(m.primeira).toBeGreaterThan(m.seguintes);
    expect(m.dma).toBeLessThan(m.cpu);
  });
  it("conta: 42, com um ciclo de soma no meio de muita espera", () => {
    const m = medirConta();
    expect(m.resultado).toBe(42);
    expect(m.soma).toBe(1);
    expect(m.vizinho).toBe(1);
    expect(m.total).toBeGreaterThan(m.ordens + m.numero + m.guardar);
  });
  it("tecla: a minúsculo entra, A maiúsculo sai", () => {
    const m = medirTecla();
    expect(m.saida).toBe("A");
    expect(m.atender).toBeGreaterThan(0);
    expect(m.total).toBeGreaterThan(m.atender + m.rotina);
  });
  it("disputa: DMA, CPU e DMA usam o barramento nessa ordem, e os dois esperam", () => {
    const m = medirDisputa();
    expect([...m.ordem].sort((a, b) => a - b)).toEqual(m.ordem);
    expect(m.com).toBe(m.sem + m.esperaCpu);
    expect(m.esperaCpu).toBeGreaterThan(0);
    expect(m.esperaDma).toBeGreaterThan(m.esperaCpu);
  });
  it("mesa cheia: E entra no lugar do B, e o B volta no lugar do C", () => {
    const m = medirCheia(), [a, b, c, , , e, volta] = m.vagas;
    expect(e).toBe(b);
    expect(volta).toBe(c);
    expect(m.vagas[4]).toBe(a);
    expect(m.acertos).toEqual([false, false, false, false, true, false, false]);
  });
});

describe.each(PASSEIOS.map((p) => p.criar()))("passeio $chave", ({ cena, programa }) => {
  const { atos } = cena, parados = (passo: number, p: number) => blocos(cena, { passo, p });

  it("abre um programa que existe no simulador", () => { expect(CATALOGO.some((c) => c.chave === programa)).toBe(true); });

  it("nada salta na troca de passo: blocos, câmera e luz continuam de onde estavam", () => {
    for (let i = 1; i < atos.length; i++) {
      const chave = (l: ReturnType<typeof blocos>) => l.map((b) => ({ vaga: b.vaga, cor: b.bloco.cor, texto: b.bloco.texto, alfa: b.alfa, ...b.forma })).sort((a, b) => String(a.vaga).localeCompare(String(b.vaga)));
      expect(chave(parados(i, 0))).toEqual(chave(parados(i - 1, 1)));
      const a = camera(cena, { passo: i - 1, p: 1 }, 2), b = camera(cena, { passo: i, p: 0 }, 2);
      expect(b.cx).toBeCloseTo(a.cx); expect(b.cy).toBeCloseTo(a.cy); expect(b.w).toBeCloseTo(a.w);
      for (const l of [...Object.keys(PORTA), "barramento"] as (Lugar | "barramento")[]) expect(luz(cena, { passo: i, p: 0 }, l)).toBeCloseTo(luz(cena, { passo: i - 1, p: 1 }, l));
    }
  });

  it("todo bloco sai de uma vaga ocupada, encaixa na de destino e chega antes do fim do passo", () => {
    atos.forEach((a, i) => {
      for (const v of a.viagens ?? []) {
        const antes = blocos(cena, { passo: i, p: (v.sai - 0.001) / a.segundos });
        expect(antes.some((b) => b.vaga === v.de && b.bloco.cor === v.bloco.cor), `${a.titulo}: ${v.de}`).toBe(true);
        const f = forma(v.para), fim = emViagem(v, v.sai + v.dura).forma, g = forma(v.de), ini = emViagem(v, v.sai).forma;
        for (const k of ["x", "y", "z", "w", "d", "h"] as const) { expect(fim[k]).toBeCloseTo(f[k]); expect(ini[k]).toBeCloseTo(g[k]); }
        expect(v.sai + v.dura).toBeLessThan(a.segundos);
      }
    });
  });

  it("a 60 quadros por segundo, nem bloco nem câmera dão tranco", () => {
    // Tranco é a velocidade mudar demais de um quadro para o outro.
    atos.forEach((a, i) => {
      const dt = 1 / 60;
      for (const v of a.viagens ?? []) {
        const p = (t: number) => { const f = emViagem(v, t).forma; return iso(f.x, f.y, f.z); };
        for (let t = v.sai; t < v.sai + v.dura; t += dt) {
          const [m, n, o] = [p(t), p(t + dt), p(t + 2 * dt)];
          expect(Math.hypot(o.x - 2 * n.x + m.x, o.y - 2 * n.y + m.y)).toBeLessThan(2.5);
        }
      }
      let antes = camera(cena, { passo: i, p: 0 }, 2);
      for (let t = dt; t < a.segundos; t += dt) {
        const q = camera(cena, { passo: i, p: t / a.segundos }, 2);
        expect(Math.hypot(q.cx - antes.cx, q.cy - antes.cy) / q.w).toBeLessThan(0.035); // menos de 3,5% da tela por quadro
        antes = q;
      }
    });
  });

  it("no fim não sobra pedido em aberto nem resultado parado na calculadora", () => {
    const fim = parados(atos.length - 1, 1);
    expect(fim.filter((b) => !b.bloco.cor || b.vaga === "cpu:conta")).toEqual([]);
  });

  it("dá tempo de ler cada texto", () => {
    for (const a of atos) expect(`${a.titulo} ${a.texto}`.split(/\s+/).length / a.segundos).toBeLessThan(4);
  });
});

it("a vaga diz a que peça pertence, e uma vaga inventada é erro", () => {
  expect(lugarDe("ram:3")).toBe("ram");
  expect(() => forma("cache:xyz" as Vaga)).toThrow();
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

  it("cada passeio tem endereço próprio, e o fim leva ao programa parecido", async () => {
    history.replaceState(null, "", "#ideia/tecla");
    const f = TestBed.createComponent(App);
    await f.whenStable();
    const el: HTMLElement = f.nativeElement, botao = (t: string) => [...el.querySelectorAll<HTMLButtonElement>("rv-ideia button")].find((b) => (b.ariaLabel ?? b.textContent)!.includes(t))!;
    await vi.waitFor(() => { expect(el.querySelector("rv-ideia")).not.toBeNull(); });
    expect(el.querySelector("rv-ideia [aria-pressed=true]")!.textContent).toBe("Uma tecla");
    botao("Mesa cheia").click();
    await f.whenStable();
    expect(location.hash).toBe("#ideia/cheia");
    while (!botao("Próximo passo").disabled) { botao("Próximo passo").click(); await f.whenStable(); }
    botao("Ver um caso").click();
    await f.whenStable();
    expect(el.querySelector<HTMLElement>("#conteudo-simulador")!.hidden).toBe(false);
    expect(el.querySelector(".resumo")!.textContent).toContain("Soma um vetor");
  });
});
