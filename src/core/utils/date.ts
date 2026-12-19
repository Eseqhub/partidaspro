/**
 * Converte a data vinda do banco/formulário em Date.
 * - "2026-12-19" (só dia) → meio-dia local, para não "voltar um dia" no fuso BR.
 * - "2026-12-19T22:10:00.000Z" (data e hora) → interpretada normalmente.
 * Antes, todo valor recebia "T12:00:00" no fim, o que deixava datas completas inválidas.
 */
export function parseAppDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const v = String(value).trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00`) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
