import { casoNoAviso } from "@/lib/areas";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { exigirPerfilApi } from "@/lib/usuario-atual";
import { fichaDadosSchema, podeEditarFicha, podeEnviarFicha } from "@/lib/ficha";
import { filtroClientesDoUsuario } from "@/lib/acesso-clientes";
import { serializarCliente } from "@/lib/clientes-servico";
import { mesclarDados } from "@/lib/ficha-salvar";
import { avisarAdvogado, dadosDoClientePelaFicha, fichaPatchSchema, serializarFicha } from "@/lib/fichas-servico";

/** Estado salvo agora: a tela busca ao abrir, porque o navegador pode mostrar uma cópia antiga. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const quem = await exigirPerfilApi(request);
  if (quem instanceof NextResponse) return quem;
  try {
    const { id } = await params;
    const f = await prisma.ficha.findFirst({ where: { id, cliente: filtroClientesDoUsuario(quem) }, include: { cliente: true } });
    if (!f) return NextResponse.json({ error: "Ficha não encontrada." }, { status: 404 });
    return NextResponse.json({ ficha: serializarFicha(f), cliente: serializarCliente(f.cliente) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[GET /api/fichas/[id]]", error);
    return NextResponse.json({ error: "Erro interno ao abrir a ficha." }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const quem = await exigirPerfilApi(request);
  if (quem instanceof NextResponse) return quem;
  try {
    const { id } = await params;
    const parsed = fichaPatchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
    const atual = await prisma.ficha.findUnique({ where: { id }, include: { cliente: { select: { nome: true } } } });
    if (!atual) return NextResponse.json({ error: "Ficha não encontrada." }, { status: 404 });
    if (!podeEditarFicha(quem, atual)) return NextResponse.json({ error: "Sem permissão para editar esta ficha." }, { status: 403 });

    const b = parsed.data;
    // O advogado não passa a ficha para outro advogado nem liga a causas (não vê causas).
    const ehAdvogado = quem.perfil === "ADVOGADO";
    const advogadoChave = ehAdvogado || b.advogadoChave === undefined ? atual.advogadoChave : b.advogadoChave || null;
    const empresa = b.empresa === undefined ? atual.empresa : b.empresa || null;
    let recebimentoId = atual.recebimentoId;
    if (!ehAdvogado && b.recebimentoId !== undefined) {
      if (b.recebimentoId) {
        const causa = await prisma.recebimento.findFirst({ where: { id: b.recebimentoId, clienteId: atual.clienteId }, select: { id: true } });
        if (!causa) return NextResponse.json({ error: "Causa não é deste cliente." }, { status: 400 });
      }
      recebimentoId = b.recebimentoId || null;
    }

    const enviar = b.acao === "enviar";
    if (enviar) {
      const motivo = podeEnviarFicha({ empresa, advogadoChave, area: atual.area });
      if (motivo) return NextResponse.json({ error: motivo }, { status: 400 });
    }

    const mudancas = b.provasPedidas ? { ...b.mudancas, provasPedidas: b.provasPedidas } : b.mudancas;
    const salva = await prisma.$transaction(async (tx) => {
      let dados: unknown = b.dados;
      if (!b.dados && mudancas) {
        // Trava a ficha: dois salvamentos juntos (duas abas, dois aparelhos) não se apagam.
        const [linha] = await tx.$queryRaw<{ dados: unknown }[]>`SELECT "dados" FROM "fichas" WHERE "id" = ${id} FOR UPDATE`;
        const novo = fichaDadosSchema.safeParse(mesclarDados((linha?.dados ?? {}) as Record<string, unknown>, mudancas));
        if (!novo.success) return novo.error.issues[0]?.message ?? "Dados inválidos.";
        dados = novo.data;
      }
      if (b.cliente) await tx.cliente.update({ where: { id: atual.clienteId }, data: dadosDoClientePelaFicha(b.cliente) });
      return tx.ficha.update({
        where: { id },
        data: {
          // Só o que veio no pedido: o resto pode ter mudado em outra aba.
          ...(!ehAdvogado && b.advogadoChave !== undefined && { advogadoChave }),
          ...(b.empresa !== undefined && { empresa }),
          ...(!ehAdvogado && b.recebimentoId !== undefined && { recebimentoId }),
          ...(dados !== undefined && { dados: dados as Prisma.InputJsonValue }),
          ...(enviar && { situacao: "ENVIADA" as const, enviadaEm: new Date() }),
        },
      });
    });
    if (typeof salva === "string") return NextResponse.json({ error: salva }, { status: 400 });

    if (enviar && advogadoChave) {
      const nome = b.cliente?.nome ?? atual.cliente.nome;
      await avisarAdvogado(advogadoChave, {
        title: "Nova ficha para você",
        // Família corre em segredo de justiça: o aviso no celular não diz o caso.
        body: casoNoAviso(atual.area, empresa) ? `${nome} × ${casoNoAviso(atual.area, empresa)}` : `Ficha nova de ${nome}`,
        url: `/clientes/${atual.clienteId}/fichas/${id}`,
        tag: "ficha",
      }).catch((err) => console.error("[ficha] aviso ao advogado", err));
    }
    return NextResponse.json(serializarFicha(salva));
  } catch (error) {
    console.error("[PATCH /api/fichas/[id]]", error);
    return NextResponse.json({ error: "Erro interno ao salvar a ficha." }, { status: 500 });
  }
}
