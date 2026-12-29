// Tema claro, escuro ou do sistema, e as cores que os canvas precisam (canvas não herda CSS).
import { DOCUMENT, DestroyRef, Injectable, computed, inject, signal } from "@angular/core";

export type Escolha = "system" | "light" | "dark";
const NOMES = ["chao", "lote", "linha", "cpu", "dma", "acerto", "falta", "suja", "cache"] as const;
export type Cores = Record<(typeof NOMES)[number], string>;

const COOKIE = /(?:^|; )tema=(light|dark|system)/;

@Injectable({ providedIn: "root" })
export class Tema {
  private readonly doc = inject(DOCUMENT);
  private readonly _escolha = signal(this.salva());
  private readonly sistemaMudou = signal(0);
  readonly escolha = this._escolha.asReadonly();

  readonly cores = computed<Cores>(() => {
    this._escolha();
    this.sistemaMudou();
    const css = getComputedStyle(this.doc.documentElement);
    return Object.fromEntries(NOMES.map((n) => [n, css.getPropertyValue("--" + n).trim()])) as Cores;
  });

  constructor() {
    this.aplicar(this._escolha());
    const sistema = this.doc.defaultView?.matchMedia?.("(prefers-color-scheme: dark)");
    const mudou = () => { this.sistemaMudou.update((n) => n + 1); };
    sistema?.addEventListener("change", mudou);
    inject(DestroyRef).onDestroy(() => sistema?.removeEventListener("change", mudou));
  }

  escolher(e: Escolha): void {
    this.aplicar(e); // antes do signal: `cores` lê o CSS já com o tema novo
    this._escolha.set(e);
    // O cookie vale para todo o lucasrikelmi.dev: a escolha acompanha a pessoa entre os projetos.
    const { hostname, protocol } = this.doc.location;
    const dominio = /(^|\.)lucasrikelmi\.dev$/.test(hostname) ? "; Domain=lucasrikelmi.dev" : "";
    this.doc.cookie = `tema=${e}; Path=/; Max-Age=31536000; SameSite=Lax${dominio}${protocol === "https:" ? "; Secure" : ""}`;
  }

  private salva(): Escolha { return (COOKIE.exec(this.doc.cookie)?.[1] ?? "dark") as Escolha; }

  private aplicar(e: Escolha): void {
    const raiz = this.doc.documentElement;
    raiz.dataset["theme"] = e;
    const meta = this.doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(raiz).getPropertyValue("--chao").trim();
  }
}
