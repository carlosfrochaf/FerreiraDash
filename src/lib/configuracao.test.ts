import { describe, expect, it, vi } from "vitest";

vi.mock("./prisma", () => ({ prisma: {} }));

import { areasSchema, areasValidas } from "./configuracao";

describe("configuração do escritório", () => {
  it("lista vazia falha", () => {
    expect(areasSchema.safeParse([]).success).toBe(false);
  });

  it("área desconhecida falha", () => {
    expect(areasSchema.safeParse(["X"]).success).toBe(false);
  });

  it("áreas válidas passam, sem repetir e na ordem do app", () => {
    expect(areasSchema.parse(["FAMILIA", "TRABALHISTA", "FAMILIA"])).toEqual(["TRABALHISTA", "FAMILIA"]);
  });

  it("sem configuração gravada, só o trabalhista", () => {
    expect(areasValidas(undefined)).toEqual(["TRABALHISTA"]);
    expect(areasValidas([])).toEqual(["TRABALHISTA"]);
    expect(areasValidas(["PREVIDENCIARIO"])).toEqual(["PREVIDENCIARIO"]);
  });
});
