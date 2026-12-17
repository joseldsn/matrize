import bcryptjs from "bcryptjs";
import { describe, expect, it } from "vitest";

import { gerarHashSenha, verificarSenha } from "./senhas";

describe("senhas (bcrypt nativo)", () => {
  it("aceita os hashes $2a$ que o bcryptjs gravou e recusa a senha errada", async () => {
    const hash = await bcryptjs.hash("Teste@2026", 4);
    expect(hash.startsWith("$2a$")).toBe(true);
    expect(await verificarSenha("Teste@2026", hash)).toBe(true);
    expect(await verificarSenha("teste@2026", hash)).toBe(false);
  });

  it("o bcryptjs lê os hashes novos, com custo 12", async () => {
    const hash = await gerarHashSenha("ç~ãé 密码 🙂");
    expect(hash).toMatch(/^\$2[ab]\$12\$/);
    expect(await bcryptjs.compare("ç~ãé senha", hash)).toBe(false);
    expect(await bcryptjs.compare("ç~ãé 密码 🙂", hash)).toBe(true);
  });

  it("corta a senha em 72 bytes como o bcryptjs", async () => {
    const longa = "a".repeat(100);
    const hash = await bcryptjs.hash(longa, 4);
    expect(await verificarSenha(longa, hash)).toBe(true);
    expect(await verificarSenha("a".repeat(72) + "diferente", hash)).toBe(true);
    expect(await verificarSenha("a".repeat(71), hash)).toBe(false);
  });

  it("hash malformado conta como senha errada", async () => {
    expect(await verificarSenha("x", "nao-e-hash")).toBe(false);
  });
});
