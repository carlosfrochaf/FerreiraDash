// Configuração do escritório (uma linha só no banco, id = 1).
import { z } from "zod";
import { prisma } from "./prisma";
import { AREAS, ehArea, type Area } from "./areas";

const PADRAO: Area[] = ["TRABALHISTA"];

/** Lista de áreas válida: pelo menos uma, só áreas conhecidas, sem repetir, na ordem de `AREAS`. */
export const areasSchema = z
  .array(z.string())
  .min(1, "Marque pelo menos uma área.")
  .refine((l) => l.every(ehArea), "Área desconhecida.")
  .transform((l) => AREAS.map((a) => a.id).filter((id) => l.includes(id)));

/** Áreas gravadas; sem configuração (ou com algo inválido), só o trabalhista. */
export function areasValidas(gravadas: unknown): Area[] {
  const r = areasSchema.safeParse(gravadas);
  return r.success ? r.data : PADRAO;
}

export async function areasDoEscritorio(): Promise<Area[]> {
  const c = await prisma.configuracaoEscritorio.findUnique({ where: { id: 1 } });
  return areasValidas(c?.areas);
}

export async function salvarAreas(areas: Area[]): Promise<Area[]> {
  const c = await prisma.configuracaoEscritorio.upsert({ where: { id: 1 }, create: { id: 1, areas }, update: { areas } });
  return areasValidas(c.areas);
}
