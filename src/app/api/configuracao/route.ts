import { NextResponse } from "next/server";
import { z } from "zod";
import { exigirPerfilApi } from "@/lib/usuario-atual";
import { areasSchema, salvarAreas } from "@/lib/configuracao";

const corpoSchema = z.object({ areas: areasSchema });

/** Salva as áreas do escritório. Só o dono (as regras de perfil não liberam esta API a mais ninguém). */
export async function PUT(request: Request) {
  const quem = await exigirPerfilApi(request);
  if (quem instanceof NextResponse) return quem;
  if (quem.perfil !== "DONO") return NextResponse.json({ error: "Só o dono muda a configuração." }, { status: 403 });
  const parsed = corpoSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Áreas inválidas." }, { status: 400 });
  try {
    return NextResponse.json({ areas: await salvarAreas(parsed.data.areas) });
  } catch (error) {
    console.error("[PUT /api/configuracao]", error);
    return NextResponse.json({ error: "Não foi possível salvar agora." }, { status: 500 });
  }
}
