import { describe, expect, it } from "vitest";
import { AREAS, FICHAS, areaDaFicha, casoNoAviso, ehArea, tiposDaCausaPara } from "./areas";
import { TIPOS_DA_CAUSA, TODOS_OS_TIPOS, rotuloTipo } from "./documentos";

describe("áreas", () => {
  it("só o trabalhista não é demonstração", () => {
    expect(AREAS.filter((a) => !a.demonstracao).map((a) => a.id)).toEqual(["TRABALHISTA"]);
    expect(AREAS).toHaveLength(5);
  });

  it("ehArea", () => {
    expect(ehArea("FAMILIA")).toBe(true);
    expect(ehArea("X")).toBe(false);
    expect(ehArea(null)).toBe(false);
  });

  it("areaDaFicha: desconhecido vira trabalhista", () => {
    expect(areaDaFicha(null)).toBe("TRABALHISTA");
    expect(areaDaFicha("X")).toBe("TRABALHISTA");
    expect(areaDaFicha("FAMILIA")).toBe("FAMILIA");
  });

  it("tipos da causa do trabalhista são os de hoje", () => {
    expect(tiposDaCausaPara(["TRABALHISTA"])).toEqual(TIPOS_DA_CAUSA);
  });

  it("previdenciário tem CNIS e procuração, sem TRCT", () => {
    const t = tiposDaCausaPara(["PREVIDENCIARIO"]);
    expect(t).toContain("CNIS");
    expect(t).toContain("PROCURACAO");
    expect(t).not.toContain("TRCT");
  });

  it("várias áreas não repetem tipos", () => {
    const t = tiposDaCausaPara(["PREVIDENCIARIO", "CIVEL", "IMOBILIARIO"]);
    expect(new Set(t).size).toBe(t.length);
  });

  it("fichas das áreas: chaves únicas, sem senha nem prazo", () => {
    for (const [area, f] of Object.entries(FICHAS)) {
      const campos = f.blocos.flatMap((b) => b.campos);
      const chaves = campos.map((c) => c.k);
      expect(new Set(chaves).size, area).toBe(chaves.length);
      for (const c of campos) {
        expect(`${c.k} ${c.rotulo}`.toLowerCase(), area).not.toMatch(/senha|prazo/);
      }
      expect(f.campoCaso.opcoes.length, area).toBeGreaterThan(2);
    }
  });

  it("todo tipo de documento tem rótulo", () => {
    for (const t of TODOS_OS_TIPOS) expect(rotuloTipo(t)).not.toContain("_");
  });
});

describe("casoNoAviso", () => {
  it("família não mostra o caso no celular (segredo de justiça)", () => {
    expect(casoNoAviso("FAMILIA", "Divórcio")).toBeNull();
    expect(casoNoAviso("CIVEL", "Voo")).toBe("Voo");
    expect(casoNoAviso(null, "Mercado X")).toBe("Mercado X");
    expect(casoNoAviso("CIVEL", "  ")).toBeNull();
  });
});
