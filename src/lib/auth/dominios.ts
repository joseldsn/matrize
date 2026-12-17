export const DOMINIOS_INSTITUCIONAIS = [
  "@ufu.br",
] as const;

export function emailEhInstitucional(email: string): boolean {
  const normalizado = email.trim().toLowerCase();
  return DOMINIOS_INSTITUCIONAIS.some((dominio) => normalizado.endsWith(dominio));
}
