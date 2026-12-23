import { ADVOGADO_A_DEFINIR } from "./audiencia-intimacao";
import { Prisma, StatusPagamento } from "@prisma/client";
import { prisma } from "./prisma";
import { centavosParaString, paraCentavos } from "./parcelas";
import { dataDoDb, dataParaDb, hojeSaoPaulo } from "./datas";
import type { AudienciaAcao, AudienciaInput } from "./validations";
import { ErroRecebimento as ErroNegocio } from "./recebimentos";
import { chaveAdvogado, pixDosAdvogados, salvarPixAdvogado } from "./advogados";
import { garantirCliente, nomesDosClientes } from "./clientes-servico";
import { entradaSemValores, filtroDoUsuario, semValores } from "./acesso-dados";
import type { UsuarioLogado } from "./usuario-atual";

/** Quem não vê valores (secretária) não grava valor, pagamento nem Pix. */
export type Opcoes = { semValores?: boolean };

export { ErroNegocio };

export type AudienciaSerializada = {
  id: string;
  data: string; // AAAA-MM-DD
  hora: string | null;
  advogadoNome: string;
  advogadoPix: string | null;
  clienteNome: string;
  reclamada: string | null;
  processoNumero: string | null;
  valor: string | null; // "350.00"
  statusPagamento: "PENDENTE" | "PAGO";
  dataPagamento: string | null;
  observacoes: string | null;
};

type AudienciaDb = Prisma.AudienciaGetPayload<object>;

export function serializarAudiencia(a: AudienciaDb, pix: Record<string, string> = {}): AudienciaSerializada {
  return {
    id: a.id,
    data: dataDoDb(a.data),
    hora: a.hora,
    advogadoNome: a.advogadoNome,
    advogadoPix: pix[chaveAdvogado(a.advogadoNome)] ?? null,
    clienteNome: a.clienteNome,
    reclamada: a.reclamada,
    processoNumero: a.processoNumero,
    valor: a.valor ? a.valor.toFixed(2) : null,
    statusPagamento: a.statusPagamento,
    dataPagamento: a.dataPagamento ? dataDoDb(a.dataPagamento) : null,
    observacoes: a.observacoes,
  };
}

function valorParaDb(v: AudienciaInput["valor"]): Prisma.Decimal | null {
  if (v === undefined) return null;
  let c: bigint;
  try {
    c = paraCentavos(v);
  } catch {
    throw new ErroNegocio("Valor inválido.");
  }
  if (c < BigInt(0)) throw new ErroNegocio("O valor não pode ser negativo.");
  return c === BigInt(0) ? null : new Prisma.Decimal(centavosParaString(c));
}

function dadosDoInput(input: AudienciaInput) {
  return {
    data: dataParaDb(input.data),
    hora: input.hora ?? null,
    advogadoNome: input.advogadoNome,
    clienteNome: input.clienteNome,
    reclamada: input.reclamada ?? null,
    processoNumero: input.processoNumero ?? null,
    observacoes: input.observacoes ?? null,
    valor: valorParaDb(input.valor),
  };
}

/** Audiência cadastrada já paga: grava como paga na data informada (ou hoje). */
export function pagamentoInicial(
  input: { pago?: boolean; dataPagamento?: string },
  hoje: string = hojeSaoPaulo()
): { statusPagamento?: "PAGO"; dataPagamento?: string } {
  return input.pago ? { statusPagamento: StatusPagamento.PAGO, dataPagamento: input.dataPagamento ?? hoje } : {};
}

export async function criarAudiencia(entrada: AudienciaInput, op: Opcoes = {}) {
  const input = op.semValores ? (entradaSemValores(entrada) as AudienciaInput) : entrada;
  const pagamento = pagamentoInicial(input);
  const criada = await prisma.audiencia.create({
    data: {
      ...dadosDoInput(input),
      clienteId: await garantirCliente(prisma, input.clienteNome),
      ...(pagamento.statusPagamento
        ? { statusPagamento: pagamento.statusPagamento, dataPagamento: dataParaDb(pagamento.dataPagamento!) }
        : {}),
    },
  });
  if (!op.semValores) await salvarPixAdvogado(input.advogadoNome, input.advogadoPix);
  return serializarAudiencia(criada, await pixDosAdvogados());
}

export async function atualizarAudiencia(id: string, input: AudienciaInput, op: Opcoes = {}) {
  const atual = await prisma.audiencia.findUnique({ where: { id } });
  if (!atual) throw new ErroNegocio("Audiência não encontrada.", 404);
  // Sem permissão de valores, mantém o valor que já estava.
  const dados = { ...dadosDoInput(input), ...(op.semValores ? { valor: atual.valor } : {}) };
  if (atual.statusPagamento === StatusPagamento.PAGO && !dados.valor) {
    throw new ErroNegocio("Esta audiência já foi paga: o valor não pode ficar em branco.");
  }
  const salva = await prisma.audiencia.update({
    where: { id },
    data: { ...dados, clienteId: await garantirCliente(prisma, input.clienteNome) },
  });
  if (!op.semValores) await salvarPixAdvogado(input.advogadoNome, input.advogadoPix);
  return serializarAudiencia(salva, await pixDosAdvogados());
}

export async function excluirAudiencia(id: string) {
  const { count } = await prisma.audiencia.deleteMany({ where: { id } });
  if (count === 0) throw new ErroNegocio("Audiência não encontrada.", 404);
}

export async function aplicarAcaoAudiencia(id: string, acao: AudienciaAcao) {
  if (acao.acao === "pagar") {
    const { count } = await prisma.audiencia.updateMany({
      where: { id, statusPagamento: StatusPagamento.PENDENTE, valor: { not: null } },
      data: { statusPagamento: StatusPagamento.PAGO, dataPagamento: dataParaDb(acao.data ?? hojeSaoPaulo()) },
    });
    if (count === 0) {
      const a = await prisma.audiencia.findUnique({ where: { id } });
      if (!a) throw new ErroNegocio("Audiência não encontrada.", 404);
      throw new ErroNegocio(a.valor ? "Esta audiência já está paga." : "Defina o valor antes de marcar como paga.", 409);
    }
  } else {
    const { count } = await prisma.audiencia.updateMany({
      where: { id, statusPagamento: StatusPagamento.PAGO },
      data: { statusPagamento: StatusPagamento.PENDENTE, dataPagamento: null },
    });
    if (count === 0) throw new ErroNegocio("Esta audiência não está marcada como paga.", 409);
  }
  return serializarAudiencia(await prisma.audiencia.findUniqueOrThrow({ where: { id } }), await pixDosAdvogados());
}

export async function listarAudiencias(u?: UsuarioLogado) {
  const [lista, pix] = await Promise.all([
    prisma.audiencia.findMany({ where: u ? filtroDoUsuario(u) : {}, orderBy: [{ data: "desc" }, { hora: "desc" }], take: 300 }),
    pixDosAdvogados(),
  ]);
  return lista.map((a) => (u ? semValores(serializarAudiencia(a, pix), u.perfil) : serializarAudiencia(a, pix)));
}

/** Nomes já usados, para sugerir no formulário. */
export async function sugestoesAudiencia() {
  const [advogados, advogadosPeticoes, causas, audienciasAnteriores, pixAdvogados] = await Promise.all([
    prisma.audiencia.findMany({ distinct: ["advogadoNome"], select: { advogadoNome: true }, orderBy: { advogadoNome: "asc" }, take: 100 }),
    prisma.peticao.findMany({ distinct: ["advogadoNome"], select: { advogadoNome: true }, take: 100 }),
    prisma.recebimento.findMany({
      distinct: ["clienteNome"],
      select: { clienteNome: true, reclamada: true, processoNumero: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.audiencia.findMany({ distinct: ["clienteNome"], select: { clienteNome: true, reclamada: true, processoNumero: true }, take: 200 }),
    pixDosAdvogados(),
  ]);
  const clientes = await nomesDosClientes();
  // Processos conhecidos (das causas e de audiências anteriores), para preencher cliente e empresa.
  const processos = new Map<string, { clienteNome: string; reclamada: string | null }>();
  for (const r of [...audienciasAnteriores, ...causas]) {
    if (r.processoNumero) processos.set(r.processoNumero, { clienteNome: r.clienteNome, reclamada: r.reclamada });
  }
  return {
    advogados: [...new Set([...advogados, ...advogadosPeticoes].map((a) => a.advogadoNome))].filter((n) => n !== ADVOGADO_A_DEFINIR).sort((x, y) => x.localeCompare(y, "pt-BR")),
    processos: [...processos.entries()].map(([numero, v]) => ({ numero, ...v })),
    pixAdvogados,
    clientes,
  };
}
