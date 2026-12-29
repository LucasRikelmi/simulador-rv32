// Canvas com câmera: converte unidades do mundo em pixels. Usado pela placa e pelo passeio.
import type { Ponto, Quadro } from "./cinematica";
import type { Ret } from "./planta";

// As cenas ficam escuras nos dois temas, por isso as cores moram aqui e não nos tokens da página.
export const COR = {
  fundo: "#090e18", chip: "#172133", interno: "#26344d", borda: "#41557a", cobre: "#273650",
  texto: "#edf2fa", texto2: "#a6b5cc", apagado: "#54678a", escuro: "#0a101c",
  // Quem usa as trilhas
  cpu: "#5cb3ff", dma: "#ff93c9", parado: "#ffc857", erro: "#ff6f61",
  // Cada peça tem a sua cor, a mesma na placa, no passeio e no texto da guia
  cache: "#ad9dff", cacheFundo: "#584a9c", ram: "#56d6be", codigo: "#2f8f80", dados: "#28635f",
} as const;
const TEXTO = "Archivo, system-ui, sans-serif", CODIGO = '"JetBrains Mono", ui-monospace, monospace';

export interface Tela { ctx: CanvasRenderingContext2D; w: number; h: number }

/** Converte unidades da placa em pixels. Textos são desenhados já no tamanho final: ampliar uma fonte
    minúscula com a transformação do canvas deforma o espaçamento. */
export class Pincel {
  readonly escala: number;
  private readonly ox: number;
  private readonly oy: number;
  readonly t: Tela;
  constructor(t: Tela, q: Quadro) {
    this.t = t;
    this.escala = t.w / q.w;
    this.ox = t.w / 2 - q.cx * this.escala;
    this.oy = t.h / 2 - q.cy * this.escala;
  }
  x(v: number): number { return v * this.escala + this.ox; }
  y(v: number): number { return v * this.escala + this.oy; }
  visivel(r: Ret): boolean {
    return this.x(r.x + r.w) > 0 && this.x(r.x) < this.t.w && this.y(r.y + r.h) > 0 && this.y(r.y) < this.t.h;
  }
  ret(r: Ret, cor: string | null, borda?: string, grossura = 1.5, raio = 0): void {
    if (!this.visivel(r)) return;
    const { ctx } = this.t, e = this.escala;
    ctx.beginPath();
    if (raio) ctx.roundRect(this.x(r.x), this.y(r.y), r.w * e, r.h * e, raio * e); else ctx.rect(this.x(r.x), this.y(r.y), r.w * e, r.h * e);
    if (cor) { ctx.fillStyle = cor; ctx.fill(); }
    if (borda) { ctx.strokeStyle = borda; ctx.lineWidth = grossura; ctx.stroke(); }
  }
  /** Some quando ficaria ilegível e também quando a câmera chega tão perto que o texto viraria um borrão gigante. */
  texto(s: string, x: number, y: number, tam: number, cor: string, o: { cod?: boolean; peso?: number; fim?: boolean; meio?: boolean; max?: number } = {}): void {
    const px = tam * this.escala;
    if (px < 6.5 || px > 84) return;
    const X = this.x(x), Y = this.y(y);
    if (Y < -px || Y > this.t.h + px || X < -this.t.w || X > this.t.w * 2) return;
    const { ctx } = this.t, antes = ctx.globalAlpha;
    ctx.globalAlpha = antes * Math.min(1, (px - 5.5) / 2, (84 - px) / 26);
    ctx.font = `${o.peso ?? (o.cod ? 500 : 400)} ${px}px ${o.cod ? CODIGO : TEXTO}`;
    ctx.textAlign = o.fim ? "right" : o.meio ? "center" : "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = cor;
    ctx.fillText(s, X, Y, o.max ? o.max * this.escala : undefined);
    ctx.globalAlpha = antes;
  }
  linha(pts: readonly Ponto[], cor: string, grossura: number): void {
    if (pts.length < 2) return;
    const { ctx } = this.t;
    ctx.beginPath();
    pts.forEach((pt, i) => { if (i) ctx.lineTo(this.x(pt.x), this.y(pt.y)); else ctx.moveTo(this.x(pt.x), this.y(pt.y)); });
    ctx.strokeStyle = cor;
    ctx.lineWidth = grossura;
    ctx.stroke();
  }
  opaco<T>(alfa: number, f: () => T): T {
    const { ctx } = this.t, antes = ctx.globalAlpha;
    ctx.globalAlpha = antes * alfa;
    const r = f();
    ctx.globalAlpha = antes;
    return r;
  }
}
