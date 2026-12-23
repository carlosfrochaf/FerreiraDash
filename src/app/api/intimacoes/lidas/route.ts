import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { exigirPerfilApi } from "@/lib/usuario-atual";
import { filtroIntimacoesDoUsuario } from "@/lib/intimacoes-acesso";

const schema = z.object({ ids: z.array(z.string().min(1)).min(1).max(500) });

/** "Marcar todas como lidas": só as que estavam na tela (uma que chegou depois continua não lida). */
export async function POST(request: Request) {
  const quem = await exigirPerfilApi(request);
  if (quem instanceof NextResponse) return quem;
  const corpo = schema.safeParse(await request.json().catch(() => null));
  if (!corpo.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  const { count } = await prisma.intimacao.updateMany({
    where: { id: { in: corpo.data.ids }, lidaEm: null, ...filtroIntimacoesDoUsuario(quem) },
    data: { lidaEm: new Date(), lidaPorId: quem.id },
  });
  return NextResponse.json({ marcadas: count });
}
