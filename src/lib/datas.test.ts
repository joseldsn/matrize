import { describe, expect, it } from "vitest";

import { dataCurta, diaLocal, fimDoDiaLocal, horaLocal, inicioDoDiaLocal, rotuloDia } from "./datas";

describe("datas na hora de Brasília", () => {
  it("dia e hora locais não dependem do fuso do servidor", () => {
    const madrugadaUtc = new Date("2026-10-08T02:10:00Z");
    expect(diaLocal(madrugadaUtc)).toBe("2026-10-07");
    expect(horaLocal(madrugadaUtc)).toBe("23:10");
    expect(dataCurta(madrugadaUtc)).toBe("07/10/2026");
  });

  it("rótulos do dia", () => {
    expect(rotuloDia("2026-10-08", "2026-10-08")).toBe("Hoje");
    expect(rotuloDia("2026-10-07", "2026-10-08")).toBe("Ontem");
    expect(rotuloDia("2026-09-30", "2026-10-01")).toBe("Ontem");
    expect(rotuloDia("2026-10-05", "2026-10-08")).toBe("5 de outubro");
    expect(rotuloDia("2025-12-31", "2026-10-08")).toBe("31 de dezembro de 2025");
  });

  it("início e fim do dia local", () => {
    expect(inicioDoDiaLocal("2026-10-08")?.toISOString()).toBe("2026-10-08T03:00:00.000Z");
    expect(fimDoDiaLocal("2026-10-08")?.toISOString()).toBe("2026-10-09T02:59:59.999Z");
    expect(inicioDoDiaLocal("2026-02-30")).toBeNull();
    expect(inicioDoDiaLocal("ontem")).toBeNull();
    expect(fimDoDiaLocal("x")).toBeNull();
  });
});
