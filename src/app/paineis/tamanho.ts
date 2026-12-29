import { DestroyRef, afterNextRender, inject, signal } from "@angular/core";
import type { ElementRef, Signal } from "@angular/core";

/** Largura do elemento em pixels de CSS, como signal. Chame no construtor ou num campo do componente. */
export function largura(el: Signal<ElementRef<HTMLElement>>): Signal<number> {
  const px = signal(0);
  const destruir = inject(DestroyRef);
  afterNextRender(() => {
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => px.set(Math.floor(e.contentRect.width)));
    ro.observe(el().nativeElement);
    destruir.onDestroy(() => ro.disconnect());
  });
  return px.asReadonly();
}

/** Ajusta o canvas à densidade da tela e devolve o contexto limpo, em pixels de CSS. */
export function preparar(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = window.devicePixelRatio || 1;
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; canvas.style.height = `${h}px`; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}
