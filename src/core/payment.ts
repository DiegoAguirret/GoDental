// Medios de pago del adelanto: Yape, Plin y transferencia bancaria.
// El paciente paga directo al consultorio y sube la captura; el consultorio la revisa en Adelantos.
// Las formas del número de cuenta y del CCI son las mismas de los CHECK de supabase/migrations/0014_adelanto_transferencia.sql.
import type { Clinic } from "./types";

export type PayMethod = "yape" | "plin" | "transferencia";

export const BANK_MAX = { name: 40, holder: 80 } as const;

type BankFields = Partial<Pick<Clinic, "bankName" | "bankAccount" | "bankCci" | "bankHolder">>;

const filled = (v: string | undefined) => !!v?.trim();

// Número de cuenta como lo da el banco («191-12345678-0-12»): dígitos en grupos separados por un guion, de 8 a 20 dígitos.
// Devuelve "" si está vacío y null si no es un número de cuenta.
export function normalizeAccount(raw: string): string | null {
  const v = raw.trim().replace(/[\s.]+/g, "-").replace(/-{2,}/g, "-").replace(/^-|-$/g, "");
  if (!v) return "";
  if (!/^\d+(-\d+)*$/.test(v)) return null;
  const n = v.replace(/-/g, "").length;
  return n >= 8 && n <= 20 ? v : null;
}

// CCI (para transferir desde otro banco): siempre 20 dígitos; se guarda sin guiones ni espacios.
export function normalizeCci(raw: string): string | null {
  const v = raw.trim();
  if (!v) return "";
  if (/[^\d\s.-]/.test(v)) return null;
  const d = v.replace(/\D/g, "");
  return d.length === 20 ? d : null;
}

// El CCI en los grupos que usan los bancos (banco, oficina, cuenta, control): «002 191 112345678012 55».
export function cciLabel(cci: string): string {
  return /^\d{20}$/.test(cci) ? `${cci.slice(0, 3)} ${cci.slice(3, 6)} ${cci.slice(6, 18)} ${cci.slice(18)}` : cci;
}

// La cuenta sirve para pagar si tiene banco, titular y número de cuenta o CCI.
export function hasBank(c: BankFields): boolean {
  return filled(c.bankName) && filled(c.bankHolder) && (filled(c.bankAccount) || filled(c.bankCci));
}

// Lo que puede elegir el paciente al pagar el adelanto.
export function payMethods(c: BankFields & { yapeNumber?: string }): PayMethod[] {
  return [...(filled(c.yapeNumber) ? (["yape", "plin"] as const) : []), ...(hasBank(c) ? (["transferencia"] as const) : [])];
}

// Los medios del consultorio en una frase: «Yape o Plin», «Yape, Plin o transferencia». Sin ninguno, lo de siempre.
export function payWords(c: BankFields & { yapeNumber?: string }): string {
  const m = payMethods(c);
  const words = (m.length ? m : (["yape", "plin"] as const)).map((x) => (x === "transferencia" ? x : methodLabel(x)));
  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} o ${words[words.length - 1]}`;
}

// Para frases como «S/ 20 por Yape» o «S/ 20 por transferencia».
export function methodLabel(m: string): string {
  return m === "plin" ? "Plin" : m === "transferencia" ? "transferencia" : "Yape";
}

// Una cuenta a medio llenar no le sirve al paciente: dice qué falta y en qué campo. null = vacía o completa.
export function bankProblem(c: BankFields): { field: keyof BankFields; message: string } | null {
  if (![c.bankName, c.bankAccount, c.bankCci, c.bankHolder].some(filled)) return null;
  if (!filled(c.bankName)) return { field: "bankName", message: "Escribe el banco de la cuenta." };
  if (!filled(c.bankAccount) && !filled(c.bankCci)) return { field: "bankAccount", message: "Escribe el número de cuenta o el CCI." };
  if (!filled(c.bankHolder)) return { field: "bankHolder", message: "Escribe el titular de la cuenta." };
  return null;
}
