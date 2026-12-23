import Link from "next/link";
import { Bell, CalendarClock, CheckCircle2, ClipboardList, FileSignature, FileWarning, MessageCircle, Send } from "lucide-react";
import { filtroIntimacoesDoUsuario } from "@/lib/intimacoes-acesso";
import { ROTULO_TIPO } from "@/lib/intimacoes";
import { quemAvisarHoje } from "@/lib/mensagens-cliente";
import { prisma } from "@/lib/prisma";
import { filtroDoUsuario } from "@/lib/acesso-dados";
import { resumoPagamentos } from "@/lib/meus-pagamentos";
import { documentosFaltando, rotuloTipo, type TipoDoc } from "@/lib/documentos";
import { areaDaFicha, rotuloArea } from "@/lib/areas";
import { dataDoDb, dataParaDb, formatarDataCurta, hojeSaoPaulo } from "@/lib/datas";
import { formatCurrency } from "@/lib/utils";
import type { UsuarioLogado } from "@/lib/usuario-atual";

function somarDias(data: string, n: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Quadro do Início: título com o número de itens à direita; "Ver todos" no rodapé quando há mais. */
function Bloco({
  titulo,
  icone: Icone,
  total,
  verTodos,
  children,
}: {
  titulo: string;
  icone: typeof CalendarClock;
  total?: number;
  verTodos?: { href: string; texto: string };
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card">
      <h2 className="flex items-center gap-2 border-b border-border/60 px-4 py-3 text-sm font-semibold">
        <Icone className="h-4 w-4 text-primary" />
        <span className="flex-1">{titulo}</span>
        {total !== undefined && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-primary">{total}</span>}
      </h2>
      <ul className="divide-y divide-border/60">{children}</ul>
      {verTodos && (
        <Link href={verTodos.href} className="block border-t border-border/60 px-4 py-2.5 text-xs font-semibold text-primary hover:bg-accent/40">
          {verTodos.texto}
        </Link>
      )}
    </section>
  );
}

/** Linha de todos os quadros: o mesmo tamanho em todos, para a tela ficar regular. */
function Linha({ href, titulo, sub, lado }: { href?: string; titulo: string; sub?: string; lado?: React.ReactNode }) {
  const corpo = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{titulo}</span>
        {sub && <span className="block truncate text-xs text-muted-foreground">{sub}</span>}
      </span>
      {lado}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-accent/40">
          {corpo}
        </Link>
      ) : (
        <div className="flex min-h-14 items-center gap-3 px-4 py-2">{corpo}</div>
      )}
    </li>
  );
}

const Quando = ({ children }: { children: React.ReactNode }) => <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{children}</span>;

const botao = "flex shrink-0 items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs hover:bg-accent";

const curta = (d: string) => formatarDataCurta(d).replace(/ \d{4}$/, "");

/** O que falta ao cliente, em poucas palavras. */
function resumoFaltando(f: { pessoais: TipoDoc[]; porCausa: Record<string, TipoDoc[]>; cpf: boolean }): string {
  const itens = [...(f.cpf ? ["número do CPF"] : []), ...new Set([...f.pessoais, ...Object.values(f.porCausa).flat()].map((t) => rotuloTipo(t)))];
  return `Falta ${itens.slice(0, 2).join(", ")}${itens.length > 2 ? ` e mais ${itens.length - 2}` : ""}`;
}

/** Aba "Escritório" do Início (e o Início da secretária e do advogado): o que precisa de atenção. */
export async function Hoje({ eu }: { eu: UsuarioLogado }) {
  const hoje = hojeSaoPaulo();
  const amanha = somarDias(hoje, 1);
  const semana = somarDias(hoje, 7);
  const onde = filtroDoUsuario(eu);
  const advogado = eu.perfil === "ADVOGADO";

  const filtroIntimacoes = { ...filtroIntimacoesDoUsuario(eu), lidaEm: null };
  const filtroFichas = {
    situacao: "RASCUNHO" as const,
    ...(advogado ? { advogadoChave: { equals: eu.advogadoChave ?? "\u0000sem-advogado", mode: "insensitive" as const } } : {}),
  };
  const [audiencias, peticoes, meus, clientes, intimacoes, totalIntimacoes, fichas, totalFichas] = await Promise.all([
    prisma.audiencia.findMany({
      where: { ...onde, data: { gte: dataParaDb(hoje), lte: dataParaDb(semana) } },
      orderBy: [{ data: "asc" }, { hora: "asc" }],
      include: { cliente: { select: { telefone: true } } },
    }),
    prisma.peticao.findMany({ where: { ...onde, dataEntrega: { gte: dataParaDb(somarDias(hoje, -7)) } }, orderBy: { dataEntrega: "desc" }, take: 10 }),
    advogado
      ? Promise.all([
          prisma.audiencia.findMany({ where: onde, select: { valor: true, statusPagamento: true } }),
          prisma.peticao.findMany({ where: onde, select: { valor: true, status: true } }),
        ])
      : null,
    advogado
      ? null
      : prisma.cliente.findMany({
          orderBy: { nome: "asc" },
          select: {
            id: true,
            nome: true,
            cpf: true,
            telefone: true,
            createdAt: true,
            recebimentos: { select: { id: true } },
            documentos: { select: { tipo: true, recebimentoId: true, createdAt: true } },
            fichas: { select: { empresa: true, area: true, dados: true } },
          },
        }),
    prisma.intimacao.findMany({
      where: filtroIntimacoes,
      orderBy: { data: "desc" },
      take: 5,
      select: { id: true, tipo: true, data: true, processoMascara: true, numeroProcesso: true, cliente: { select: { nome: true } } },
    }),
    prisma.intimacao.count({ where: filtroIntimacoes }),
    prisma.ficha.findMany({
      where: filtroFichas,
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: { id: true, clienteId: true, empresa: true, area: true, updatedAt: true, cliente: { select: { nome: true } } },
    }),
    prisma.ficha.count({ where: filtroFichas }),
  ]);

  const faltando = (clientes ?? [])
    .map((c) => ({ ...c, falta: documentosFaltando(c.documentos, c.recebimentos, c.cpf) }))
    .filter(({ falta: f }) => f.cpf || f.pessoais.length > 0 || Object.keys(f.porCausa).length > 0);
  const avisar = advogado ? [] : quemAvisarHoje(clientes ?? []).slice(0, 5);
  const resumo = meus
    ? resumoPagamentos([
        ...meus[0].map((a) => ({ valor: a.valor ? Number(a.valor) : null, pago: a.statusPagamento === "PAGO" })),
        ...meus[1].map((p) => ({ valor: p.valor ? Number(p.valor) : null, pago: p.status === "PAGA" })),
      ])
    : null;

  // O que está em dia vira uma linha só, no fim; o resto vira quadro.
  const emDia: string[] = [];
  if (audiencias.length === 0) emDia.push("Nenhuma audiência nos próximos 7 dias");
  if (intimacoes.length === 0) emDia.push("Nenhuma intimação nova");
  if (fichas.length === 0) emDia.push("Nenhuma ficha em rascunho");
  if (peticoes.length === 0) emDia.push("Nenhuma petição nos últimos 7 dias");
  if (!advogado && faltando.length === 0) emDia.push("Documentos de todos os clientes em dia");

  // Computador: à esquerda o que pede ação hoje (avisos e fichas); à direita a agenda e as pendências de documento. Cada coluna empilha sozinha.
  return (
    <div className="space-y-4">
      {resumo && (
        <Link href="/meus-pagamentos" className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-card p-4 hover:bg-accent/40">
          <div>
            <p className="text-xs text-muted-foreground">Já recebido</p>
            <p className="text-lg font-bold tabular-nums text-emerald-400">{formatCurrency(resumo.recebido)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">A receber</p>
            <p className="text-lg font-bold tabular-nums text-amber-300">{formatCurrency(resumo.aReceber)}</p>
          </div>
        </Link>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          {avisar.length > 0 && (
            <Bloco titulo="Avisar hoje" icone={Send} total={avisar.length}>
              {avisar.map((c) => (
                <Linha
                  key={c.id}
                  titulo={c.nome}
                  sub={c.motivo}
                  lado={
                    <Link href={`/clientes/${c.id}?avisar=1`} className={botao}>
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </Link>
                  }
                />
              ))}
            </Bloco>
          )}

          {fichas.length > 0 && (
            <Bloco titulo="Fichas para terminar" icone={ClipboardList} total={totalFichas}>
              {fichas.map((f) => {
                const area = areaDaFicha(f.area);
                const caso = area === "TRABALHISTA" ? f.empresa || "Empresa não informada" : `${rotuloArea(area)}: ${f.empresa || "caso não informado"}`;
                return (
                  <Linha
                    key={f.id}
                    href={`/clientes/${f.clienteId}/fichas/${f.id}`}
                    titulo={f.cliente.nome}
                    sub={caso}
                    lado={<Quando>mexida {curta(f.updatedAt.toISOString().slice(0, 10))}</Quando>}
                  />
                );
              })}
            </Bloco>
          )}

        </div>

        <div className="space-y-4">
          {audiencias.length > 0 && (
            <Bloco titulo="Próximas audiências" icone={CalendarClock} total={audiencias.length}>
              {audiencias.map((a) => {
                // Abre o cliente já com o WhatsApp e a mensagem de audiência.
                const zap = !advogado && a.clienteId && a.cliente?.telefone ? `/clientes/${a.clienteId}?avisar=1` : null;
                const d = dataDoDb(a.data);
                const dia = d === hoje ? "Hoje" : d === amanha ? "Amanhã" : curta(d);
                return (
                  <Linha
                    key={a.id}
                    titulo={`${dia}${a.hora ? ` ${a.hora}` : ""} · ${a.clienteNome}`}
                    sub={`${advogado ? a.reclamada || "Empresa não informada" : a.advogadoNome}${a.processoNumero ? ` · ${a.processoNumero}` : ""}`}
                    lado={
                      zap && (
                        <Link href={zap} className={botao}>
                          <MessageCircle className="h-3.5 w-3.5" /> Avisar
                        </Link>
                      )
                    }
                  />
                );
              })}
            </Bloco>
          )}

          {intimacoes.length > 0 && (
            <Bloco
              titulo="Intimações novas"
              icone={Bell}
              total={totalIntimacoes}
              verTodos={totalIntimacoes > intimacoes.length ? { href: "/intimacoes", texto: `Ver todas as ${totalIntimacoes}` } : undefined}
            >
              {intimacoes.map((i) => (
                <Linha
                  key={i.id}
                  href="/intimacoes"
                  titulo={`${ROTULO_TIPO[i.tipo]} · ${i.cliente?.nome ?? "Cliente não identificado"}`}
                  sub={i.processoMascara ?? i.numeroProcesso}
                  lado={<Quando>{curta(dataDoDb(i.data))}</Quando>}
                />
              ))}
            </Bloco>
          )}

          {peticoes.length > 0 && (
            <Bloco titulo="Petições da semana" icone={FileSignature} total={peticoes.length}>
              {peticoes.map((p) => (
                <Linha key={p.id} titulo={p.descricao} sub={p.clienteNome} lado={<Quando>{curta(dataDoDb(p.dataEntrega))}</Quando>} />
              ))}
            </Bloco>
          )}

          {!advogado && faltando.length > 0 && (
            <Bloco
              titulo="Documentos faltando"
              icone={FileWarning}
              total={faltando.length}
              verTodos={faltando.length > 5 ? { href: "/clientes", texto: `Ver os ${faltando.length} clientes` } : undefined}
            >
              {faltando.slice(0, 5).map((c) => (
                <Linha key={c.id} href={`/clientes/${c.id}`} titulo={c.nome} sub={resumoFaltando(c.falta)} />
              ))}
            </Bloco>
          )}

          {emDia.length > 0 && (
            <section className="space-y-1.5 rounded-2xl border border-dashed border-border px-4 py-3">
              {emDia.map((t) => (
                <p key={t} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" /> {t}
                </p>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
