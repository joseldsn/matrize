import { describe, expect, it } from "vitest";

import { lerAno, semestreIngressoSchema } from "./perfil";

const ler = (texto: string) => semestreIngressoSchema.safeParse(lerAno(texto));

describe("semestreIngressoSchema com lerAno", () => {
  it("vazio vira null e 1 ou 2 passam", () => {
    expect(ler("")).toMatchObject({ success: true, data: null });
    expect(ler(" 2 ")).toMatchObject({ success: true, data: 2 });
    expect(ler("1")).toMatchObject({ success: true, data: 1 });
  });

  it("3, 1.5 e texto são recusados com a mesma mensagem", () => {
    for (const t of ["3", "1.5", "x"]) {
      const r = ler(t);
      expect(r.success).toBe(false);
      expect(r.error?.errors[0]?.message).toBe("Escolha o 1º ou o 2º semestre.");
    }
  });
});
