// Busca as intimações no Diário de Justiça Eletrônico Nacional, grava as novas e avisa. Só no servidor.
import { prisma } from "./prisma";
import { dataDoDb, dataParaDb } from "./datas";
import { avisarAdvogado, avisarUsuarios } from "./fichas-servico";
import { clienteDoTexto, reclamadaDoTexto, resumoDoDia, semRepetidas, tipoDaIntimacao, vincularProcesso, ROTULO_TIPO, type ComunicacaoCnj, type TipoIntimacao } from "./intimacoes";
import { ADVOGADO_A_DEFINIR, avisoDasAudiencias, lerAudiencia, ultimaPorProcesso, type AudienciaLancada } from "./audiencia-intimacao";
import { garantirCliente } from "./clientes-servico";

const soDigitos = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

type IntimacaoParaAudiencia = { numeroProcesso: string; processoMascara: string | null; data: Date; texto: string; clienteId: string | null };

/**
 * Lança a audiência marcada na intimação (advogado "A definir"). Não repete: mesmo processo e mesma data já lançados
 * ficam como estão. O cliente é o ligado ao processo ou, se não houver, a parte autora do texto. Com `simular`, só diz o que lançaria.
 */
export async function lancarAudienciaDaIntimacao(i: IntimacaoParaAudiencia, simular = false): Promise<(AudienciaLancada & { clienteId: string | null }) | null> {
  const lida = lerAudiencia(i.texto, dataDoDb(i.data));
  if (!lida) return null;
  const numero = soDigitos(i.numeroProcesso);
  const mesmoDia = await prisma.audiencia.findMany({ where: { data: dataParaDb(lida.data) }, select: { processoNumero: true } });
  if (numero && mesmoDia.some((a) => soDigitos(a.processoNumero) === numero)) return null;

  const ligado = i.clienteId ? await prisma.cliente.findUnique({ where: { id: i.clienteId }, select: { id: true, nome: true } }) : null;
  const cliente = ligado?.nome ?? clienteDoTexto(i.texto);
  if (simular) return { id: "", data: lida.data, hora: lida.hora, cliente, clienteId: ligado?.id ?? null };
  const clienteId = ligado?.id ?? (cliente ? await garantirCliente(prisma, cliente) : null);
  const obs = [
    `Lançada pela intimação de ${dataDoDb(i.data).split("-").reverse().join("/")}.`,
    lida.tipo && `Audiência ${lida.tipo.toLowerCase()}.`,
    lida.link && `Sala: ${lida.link}`,
  ]
    .filter(Boolean)
    .join(" ");
  const nova = await prisma.audiencia.create({
    data: {
      data: dataParaDb(lida.data),
      hora: lida.hora,
      advogadoNome: ADVOGADO_A_DEFINIR,
      clienteNome: cliente ?? "A conferir",
      reclamada: reclamadaDoTexto(i.texto),
      processoNumero: i.processoMascara ?? i.numeroProcesso,
      observacoes: obs,
      clienteId,
    },
    select: { id: true },
  });
  return { id: nova.id, data: lida.data, hora: lida.hora, cliente, clienteId };
}

async function carregarProcessos() {
  const [causas, audiencias, peticoes] = await Promise.all([
    prisma.recebimento.findMany({ where: { processoNumero: { not: null } }, select: { id: true, processoNumero: true, clienteId: true } }),
    prisma.audiencia.findMany({ where: { processoNumero: { not: null }, clienteId: { not: null } }, select: { processoNumero: true, clienteId: true } }),
    prisma.peticao.findMany({ where: { processoNumero: { not: null }, clienteId: { not: null } }, select: { processoNumero: true, clienteId: true } }),
  ]);
  return { causas, outros: [...audiencias, ...peticoes] };
}

const API = "https://comunicaapi.pje.jus.br/api/v1/comunicacao";
const POR_PAGINA = 100;
const MAXIMO_PAGINAS = 20;
/** Quantos dias para trás cada busca olha (cobre fim de semana e um dia sem busca). */
export const DIAS_DA_BUSCA = 7;

function somarDias(data: string, n: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function buscarDaOab(oab: { numero: string; uf: string }, de: string, ate: string): Promise<ComunicacaoCnj[]> {
  const todas: ComunicacaoCnj[] = [];
  for (let pagina = 1; pagina <= MAXIMO_PAGINAS; pagina++) {
    const q = new URLSearchParams({
      numeroOab: oab.numero,
      ufOab: oab.uf,
      dataDisponibilizacaoInicio: de,
      dataDisponibilizacaoFim: ate,
      itensPorPagina: String(POR_PAGINA),
      pagina: String(pagina),
    });
    const res = await fetch(`${API}?${q}`, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`CNJ respondeu ${res.status}`);
    const j = (await res.json()) as { items?: ComunicacaoCnj[]; count?: number };
    const itens = j.items ?? [];
    todas.push(...itens);
    if (itens.length < POR_PAGINA || todas.length >= (j.count ?? 0)) break;
  }
  return todas;
}

export type IntimacaoNova = { id: string; tipo: TipoIntimacao; clienteId: string | null; processo: string };

export type ResultadoBusca = {
  oabs: number;
  novas: IntimacaoNova[];
  falhas: string[];
  /** Audiências lançadas a partir das intimações novas. */
  audiencias?: AudienciaLancada[];
};

/**
 * Audiências marcadas em publicações antigas (últimos `meses`), que ainda vão acontecer. Busca de 30 em 30 dias;
 * de cada processo vale a publicação mais recente; processo que já tem audiência futura fica como está.
 * Não grava as intimações antigas. Com `simular`, só diz o que lançaria.
 */
export async function audienciasDoPassado(hoje: string, meses: number, simular: boolean) {
  const oabs = await prisma.oabAcompanhada.findMany({ orderBy: { createdAt: "asc" } });
  const brutas: ComunicacaoCnj[] = [];
  for (let fim = hoje, i = 0; i < meses; i++) {
    const ini = somarDias(fim, -29);
    for (const o of oabs) brutas.push(...(await buscarDaOab(o, ini, fim)));
    fim = somarDias(ini, -1);
  }
  const candidatas = ultimaPorProcesso(
    semRepetidas(brutas)
      .map((c) => ({ c, processo: soDigitos(c.numero_processo), publicada: c.data_disponibilizacao, lida: lerAudiencia(c.texto, c.data_disponibilizacao) }))
      .filter((x) => x.lida && x.lida.data > hoje),
  );
  const futuras = await prisma.audiencia.findMany({ where: { data: { gte: dataParaDb(hoje) } }, select: { processoNumero: true } });
  const comFutura = new Set(futuras.map((a) => soDigitos(a.processoNumero)));
  const { causas, outros } = await carregarProcessos();

  const lancadas = [];
  for (const { c, processo } of candidatas) {
    if (comFutura.has(processo)) continue;
    const a = await lancarAudienciaDaIntimacao(
      {
        numeroProcesso: c.numero_processo,
        processoMascara: c.numeroprocessocommascara ?? null,
        data: dataParaDb(c.data_disponibilizacao),
        texto: c.texto ?? "",
        clienteId: vincularProcesso(c.numero_processo, causas, outros).clienteId,
      },
      simular,
    );
    if (a) lancadas.push({ ...a, processo: c.numeroprocessocommascara ?? c.numero_processo, publicada: c.data_disponibilizacao });
  }
  return { publicacoes: brutas.length, lancadas };
}

/** Busca os últimos dias de cada OAB e grava só o que ainda não existe. Seguro para repetir. */
export async function sincronizarIntimacoes(hoje: string): Promise<ResultadoBusca> {
  const oabs = await prisma.oabAcompanhada.findMany({ orderBy: { createdAt: "asc" } });
  if (oabs.length === 0) return { oabs: 0, novas: [], falhas: [] };
  const de = somarDias(hoje, -DIAS_DA_BUSCA);
  const falhas: string[] = [];
  const brutas: ComunicacaoCnj[] = [];
  for (const o of oabs) {
    try {
      brutas.push(...(await buscarDaOab(o, de, hoje)));
    } catch (e) {
      console.error("[intimacoes] busca", o.numero, o.uf, e);
      falhas.push(`${o.numero}/${o.uf}`);
    }
  }
  const unicas = semRepetidas(brutas);
  if (unicas.length === 0) return { oabs: oabs.length, novas: [], falhas };

  const existentes = new Set(
    (await prisma.intimacao.findMany({ where: { chave: { in: unicas.map((u) => u.chave) } }, select: { chave: true } })).map((i) => i.chave),
  );
  const faltam = unicas.filter((u) => !existentes.has(u.chave));
  if (faltam.length === 0) return { oabs: oabs.length, novas: [], falhas };

  const { causas, outros } = await carregarProcessos();

  const novas: IntimacaoNova[] = [];
  const lancadas: AudienciaLancada[] = [];
  for (const c of faltam) {
    const tipo = tipoDaIntimacao(c);
    const v = vincularProcesso(c.numero_processo, causas, outros);
    try {
      const criada = await prisma.intimacao.create({
        data: {
          chave: c.chave,
          comunicacaoId: String(c.id),
          numeroProcesso: c.numero_processo.replace(/\D/g, ""),
          processoMascara: c.numeroprocessocommascara ?? null,
          data: dataParaDb(c.data_disponibilizacao),
          tipo,
          tribunal: c.siglaTribunal ?? null,
          orgao: c.nomeOrgao ?? null,
          classe: c.nomeClasse ?? null,
          tipoDocumento: c.tipoDocumento ?? null,
          texto: c.texto ?? "",
          link: c.link ?? null,
          clienteId: v.clienteId,
          recebimentoId: v.recebimentoId,
        },
        select: { id: true },
      });
      novas.push({ id: criada.id, tipo, clienteId: v.clienteId, processo: c.numeroprocessocommascara ?? c.numero_processo });
    } catch (e) {
      // Outra busca gravou a mesma ao mesmo tempo: tudo bem.
      if ((e as { code?: string }).code !== "P2002") throw e;
      continue;
    }
    try {
      const a = await lancarAudienciaDaIntimacao({
        numeroProcesso: c.numero_processo,
        processoMascara: c.numeroprocessocommascara ?? null,
        data: dataParaDb(c.data_disponibilizacao),
        texto: c.texto ?? "",
        clienteId: v.clienteId,
      });
      if (a) {
        lancadas.push(a);
        // Processo que não estava no app: a intimação fica ligada ao cliente da audiência.
        if (!v.clienteId && a.clienteId) {
          await prisma.intimacao.update({ where: { chave: c.chave }, data: { clienteId: a.clienteId } });
          novas[novas.length - 1].clienteId = a.clienteId;
        }
      }
    } catch (e) {
      console.error("[intimacoes] audiência", c.chave, e);
    }
  }
  return { oabs: oabs.length, novas, falhas, audiencias: lancadas };
}

/** Advogado responsável por cada cliente: o da ficha mais recente; senão o da petição mais recente. */
async function advogadosDosClientes(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (ids.length === 0) return out;
  const [fichas, peticoes] = await Promise.all([
    prisma.ficha.findMany({ where: { clienteId: { in: ids }, advogadoChave: { not: null } }, select: { clienteId: true, advogadoChave: true }, orderBy: { updatedAt: "desc" } }),
    prisma.peticao.findMany({ where: { clienteId: { in: ids } }, select: { clienteId: true, advogadoNome: true }, orderBy: { createdAt: "desc" } }),
  ]);
  for (const f of fichas) if (!out.has(f.clienteId)) out.set(f.clienteId, f.advogadoChave!);
  for (const p of peticoes) if (p.clienteId && !out.has(p.clienteId)) out.set(p.clienteId, p.advogadoNome);
  return out;
}

/** Resumo para dono e secretária; o advogado recebe as dos clientes dele. Audiências lançadas: aviso para escolher o advogado. */
export async function avisarIntimacoesNovas(novas: IntimacaoNova[], audiencias: AudienciaLancada[] = []): Promise<number> {
  const aviso = avisoDasAudiencias(audiencias);
  let n = aviso ? await avisarUsuarios({ perfil: { in: ["DONO", "SECRETARIA"] } }, aviso) : 0;
  if (novas.length === 0) return n;
  n += await avisarUsuarios(
    { perfil: { in: ["DONO", "SECRETARIA"] } },
    { title: "Intimações", body: resumoDoDia(novas.map((i) => i.tipo)), url: "/intimacoes", tag: "intimacoes" },
  );
  const comCliente = novas.filter((i) => i.clienteId);
  const advogados = await advogadosDosClientes([...new Set(comCliente.map((i) => i.clienteId!))]);
  const porAdvogado = new Map<string, IntimacaoNova[]>();
  for (const i of comCliente) {
    const a = advogados.get(i.clienteId!);
    if (a) porAdvogado.set(a, [...(porAdvogado.get(a) ?? []), i]);
  }
  for (const [chave, lista] of porAdvogado) {
    n += await avisarAdvogado(chave, {
      title: lista.length === 1 ? `${ROTULO_TIPO[lista[0].tipo]} em processo seu` : "Intimações nos seus processos",
      body: resumoDoDia(lista.map((i) => i.tipo)),
      url: "/intimacoes",
      tag: "intimacoes",
    });
  }
  return n;
}
