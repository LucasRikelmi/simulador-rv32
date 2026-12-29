// Formatação de números usada pelos painéis.
export const hex = (v: number, digitos = 8): string => "0x" + (v >>> 0).toString(16).padStart(digitos, "0");
export const inteiro = (v: number): string => Math.round(v).toLocaleString("pt-BR");
export const decimal = (v: number, casas = 2): string =>
  Number.isFinite(v) ? v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }) : "—";
