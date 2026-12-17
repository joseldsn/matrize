import { describe, expect, it } from "vitest";

import { disciplinaExternaEdicaoSchema } from "./schemas";

const base = { nome: "Cálculo 1", cargaHoraria: 60, periodoRecomendado: null, anoReferencia: null };

describe("código da disciplina externa", () => {
  it("é obrigatório e recusa vazio ou só espaços", () => {
    for (const codigo of [undefined, "", "   "]) {
      const r = disciplinaExternaEdicaoSchema.safeParse({ ...base, codigo });
      expect(r.success).toBe(false);
    }
    expect(disciplinaExternaEdicaoSchema.safeParse({ ...base, codigo: " " }).error?.errors[0]?.message).toBe(
      "Informe o código da disciplina.",
    );
  });
  it("vai em maiúsculas e sem espaços nas pontas", () => {
    const r = disciplinaExternaEdicaoSchema.safeParse({ ...base, codigo: " mat101 " });
    expect(r.success && r.data.codigo).toBe("MAT101");
  });
});
