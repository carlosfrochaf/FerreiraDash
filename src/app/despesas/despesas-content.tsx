"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Receipt, Repeat } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { formatarDataCurta, hojeSaoPaulo } from "@/lib/datas";
import { mesAnterior, proximoMes } from "@/lib/recorrencias";
import { TIPOS_DESPESA, separarPorPrazo, type ItemDespesa, type ResumoDespesas, type TipoDespesa } from "@/lib/despesas";

function nomeDoMes(mes: string) {
  const [ano, m] = mes.split("-").map(Number);
  const nome = new Date(ano, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

export function DespesasContent({ mes, resumo }: { mes: string; resumo: ResumoDespesas }) {
  const [filtro, setFiltro] = useState<TipoDespesa | null>(null);
  const itens = filtro ? resumo.itens.filter((i) => i.tipoDespesa === filtro) : resumo.itens;
  const blocos = separarPorPrazo(itens, hojeSaoPaulo());
  const pagoPct = resumo.total > 0 ? Math.round((resumo.pago / resumo.total) * 100) : 0;
  const chips = [
    { id: null, label: "Todas", quantidade: resumo.itens.length },
    ...TIPOS_DESPESA.map((t) => ({ id: t.id, label: t.label, quantidade: resumo.porTipo[t.id].quantidade })).filter(
      (c) => c.quantidade > 0 || c.id === filtro
    ),
  ];

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center gap-1">
        <Link
          href={`/despesas?mes=${mesAnterior(mes)}`}
          className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-accent"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <p className="min-w-40 text-center font-semibold">{nomeDoMes(mes)}</p>
        <Link
          href={`/despesas?mes=${proximoMes(mes)}`}
          className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-accent"
          aria-label="Próximo mês"
        >
          <ChevronRight className="h-5 w-5" />
        </Link>
      </div>

      {resumo.total > 0 && (
        <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
          <p className="flex flex-wrap items-baseline gap-x-2">
            {resumo.falta > 0 ? (
              <>
                <span className="text-sm text-muted-foreground">Falta pagar</span>
                <span className="text-2xl font-bold tabular-nums text-amber-300">{formatCurrency(resumo.falta)}</span>
                <span className="text-sm text-muted-foreground">de {formatCurrency(resumo.total)}</span>
              </>
            ) : (
              <span className="text-lg font-bold text-emerald-300">Tudo pago: {formatCurrency(resumo.total)}</span>
            )}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${pagoPct}% pago`}>
            <div className="h-full rounded-full bg-emerald-400" style={{ width: `${pagoPct}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">
            {formatCurrency(resumo.pago)} pago ({pagoPct}%)
          </p>
        </div>
      )}

      {resumo.itens.length > 0 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {chips.map((c) => {
            const ativo = filtro === c.id;
            return (
              <button
                key={c.label}
                type="button"
                onClick={() => setFiltro(c.id)}
                aria-pressed={ativo}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm",
                  ativo ? "border-primary bg-primary/15 font-semibold text-primary" : "border-border hover:bg-accent"
                )}
              >
                {c.label}
                <span className={cn("text-xs tabular-nums", ativo ? "text-primary" : "text-muted-foreground")}>{c.quantidade}</span>
              </button>
            );
          })}
        </div>
      )}

      {itens.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-border p-10 text-center">
          <Receipt className="mb-3 h-9 w-9 text-muted-foreground" />
          <p className="font-semibold">Nenhuma despesa neste mês.</p>
          <p className="text-sm text-muted-foreground">Use "Nova despesa" para lançar uma.</p>
        </div>
      ) : (
        <div className="space-y-5">
          <Grupo titulo="Atrasadas" cor="text-rose-300" {...blocos.atrasadas} />
          <Grupo titulo="A vencer" cor="text-amber-300" {...blocos.aVencer} />
          <Grupo titulo="Pagas" cor="text-emerald-300" {...blocos.pagas} fechado />
        </div>
      )}
    </div>
  );
}

/** Um grupo da lista, com o total no título. "Pagas" começa fechado. */
function Grupo({ titulo, cor, itens, total, fechado }: { titulo: string; cor: string; itens: ItemDespesa[]; total: number; fechado?: boolean }) {
  const [aberto, setAberto] = useState(!fechado);
  if (itens.length === 0) return null;
  return (
    <section className="space-y-1.5">
      <button
        type="button"
        onClick={() => setAberto(!aberto)}
        aria-expanded={aberto}
        className="flex w-full items-baseline justify-between gap-2 px-1 text-left"
      >
        <span className={cn("flex items-center gap-1 text-sm font-semibold", cor)}>
          <ChevronDown className={cn("h-4 w-4 self-center transition-transform", !aberto && "-rotate-90")} />
          {titulo} <span className="font-normal text-muted-foreground">({itens.length})</span>
        </span>
        <span className={cn("text-sm font-semibold tabular-nums", cor)}>{formatCurrency(total)}</span>
      </button>
      {aberto && (
        <ul className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border bg-card">
          {itens.map((m) => (
            <Linha key={m.key} m={m} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Linha({ m }: { m: ItemDespesa }) {
  // Salário pendente não tem dia: mostra só o mês de referência.
  const quando = m.status !== "PAGO" && m.mesReferencia ? "mês" : formatarDataCurta(m.data).replace(/ \d{4}$/, "");
  const detalhe = m.descricao && m.descricao !== m.nome ? `${m.categoria} · ${m.descricao}` : m.categoria;
  return (
    <li>
      <Link href={m.link} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-accent/40">
        <span className="w-12 shrink-0 text-xs tabular-nums text-muted-foreground">{quando}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-medium">
            <span className="truncate">{m.nome}</span>
            {m.recorrente && <Repeat className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Todo mês" />}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{detalhe}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(m.valor)}</span>
      </Link>
    </li>
  );
}
