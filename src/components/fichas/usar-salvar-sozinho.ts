"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClienteSerializado } from "@/lib/clientes-servico";
import type { FichaSerializada } from "@/lib/fichas-servico";
import { CAMPOS_CLIENTE } from "@/lib/ficha-campos";
import { corpoDasMudancas, SalvadorFicha, type EstadoFicha, type MudancasFicha, type Rascunho, type Resposta, type Situacao } from "@/lib/ficha-salvar";

export function estadoDaFicha(f: FichaSerializada, c: ClienteSerializado): EstadoFicha {
  return {
    empresa: f.empresa ?? "",
    advogado: f.advogadoChave ?? "",
    causa: f.recebimentoId ?? "",
    dados: f.dados as Record<string, unknown>,
    cliente: Object.fromEntries(CAMPOS_CLIENTE.map((x) => [x.k, (c as Record<string, unknown>)[x.k] ?? null])),
  };
}

// Envios de telas já fechadas: quem reabre a mesma ficha espera terminarem antes de buscar.
const emAndamento = new Map<string, Promise<unknown>>();

// Como a ficha estava ao sair dela (e o que dela já estava salvo): voltando, aparece assim enquanto busca do servidor.
const memoria = new Map<string, ReturnType<SalvadorFicha["retrato"]>>();

// Fichas abertas agora: a tela aberta cuida do que falta salvar.
const abertas = new Set<string>();

const chave = (id: string) => `ficha-nao-salva:${id}`;

function lerRascunho(id: string): Rascunho | null {
  try {
    return JSON.parse(localStorage.getItem(chave(id)) ?? "null");
  } catch {
    return null;
  }
}

function guardarRascunho(id: string, r: Rascunho | null) {
  try {
    if (r) localStorage.setItem(chave(id), JSON.stringify(r));
    else localStorage.removeItem(chave(id));
  } catch {
    // aparelho sem espaço ou sem permissão: segue só com o servidor
  }
}

async function enviarMudancas(id: string, m: MudancasFicha, saindo: boolean): Promise<Resposta> {
  const body = JSON.stringify(corpoDasMudancas(m));
  const res = await fetch(`/api/fichas/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: saindo && body.length < 20000, // o navegador só segura envios pequenos ao fechar
  }).catch(() => null);
  if (res?.ok) return { ok: true };
  if (!res) return { ok: false, erro: "sem conexão. Tentando de novo…", tentarDeNovo: true };
  if (res.status === 401) return { ok: false, erro: "entre no app de novo. O que você digitou está guardado.", tentarDeNovo: false };
  const j = await res.json().catch(() => null);
  return { ok: false, erro: j?.error ?? "o servidor não respondeu.", tentarDeNovo: res.status >= 500 };
}

/**
 * Salva a ficha sozinha. Ao abrir (e ao voltar para a aba) busca o que está salvo de verdade,
 * porque o navegador pode mostrar uma cópia antiga da página.
 */
export function useSalvarSozinho(o: { id: string; ativo: boolean; estado: EstadoFicha; aoReceber: (e: EstadoFicha) => void }) {
  const { id, ativo, estado } = o;
  const [situacao, setSituacao] = useState<Situacao>({ tipo: "parado", texto: "" });
  const aoReceber = useRef(o.aoReceber);
  aoReceber.current = o.aoReceber;
  const pronto = useRef(false);
  const salvador = useRef<SalvadorFicha | null>(null);
  salvador.current ??= new SalvadorFicha(estado, {
    enviar: (m, saindo) => enviarMudancas(id, m, saindo),
    // Enquanto não buscou do servidor, não mexe no rascunho guardado.
    guardar: (r) => pronto.current && guardarRascunho(id, r),
    avisar: setSituacao,
  });
  const s = salvador.current;

  useEffect(() => {
    if (!ativo || !pronto.current) return;
    s.mudou(estado);
    const t = setTimeout(() => void s.gravar(), 800);
    return () => clearTimeout(t);
  }, [estado, ativo, s]);

  const inicial = useRef(estado);
  const vivo = useRef(true);
  const ultimo = useRef(estado);
  ultimo.current = estado;

  const mostrar = useCallback((e: EstadoFicha) => {
    ultimo.current = e;
    aoReceber.current(e);
  }, []);

  const buscar = useCallback(async () => {
    const primeira = !pronto.current;
    await Promise.race([emAndamento.get(id) ?? Promise.resolve(), new Promise((r) => setTimeout(r, 5000))]);
    let j: { ficha: FichaSerializada; cliente: ClienteSerializado } | null = null;
    for (let i = 0; i < 5; i++) {
      await s.esperar();
      const v = s.versao;
      const res = await fetch(`/api/fichas/${id}`, { cache: "no-store" }).catch(() => null);
      j = res?.ok ? await res.json().catch(() => null) : null;
      if (s.versao === v) break;
      j = null; // salvou no meio: esta resposta já está velha
    }
    if (!vivo.current) return;
    const rascunho = primeira && !pronto.current ? lerRascunho(id) : null;
    s.mudou(ultimo.current);
    const abriu = !pronto.current;
    pronto.current = true;
    if (j?.ficha) mostrar(s.receber(estadoDaFicha(j.ficha, j.cliente), rascunho, j.ficha.atualizadaEm));
    else if (abriu) mostrar(s.receber(inicial.current, rascunho)); // sem conexão: segue com o que abriu
    void s.gravar();
  }, [id, mostrar, s]);

  useEffect(() => {
    if (!ativo) return;
    vivo.current = true;
    abertas.add(id);
    const lembrado = memoria.get(id);
    if (lembrado && !pronto.current) {
      inicial.current = lembrado.base;
      mostrar(s.restaurar(lembrado));
    }
    void buscar();
    const sair = () => {
      s.mudou(ultimo.current);
      void s.sair();
    };
    const visibilidade = () => (document.visibilityState === "hidden" ? sair() : void buscar());
    const voltou = (e: PageTransitionEvent) => e.persisted && void buscar();
    const conectou = () => void s.gravar();
    window.addEventListener("pagehide", sair);
    window.addEventListener("pageshow", voltou);
    window.addEventListener("online", conectou);
    document.addEventListener("visibilitychange", visibilidade);
    return () => {
      window.removeEventListener("pagehide", sair);
      window.removeEventListener("pageshow", voltou);
      window.removeEventListener("online", conectou);
      document.removeEventListener("visibilitychange", visibilidade);
      // Saiu da ficha por dentro do app: termina de salvar, com mais tentativas se falhar.
      vivo.current = false;
      abertas.delete(id);
      s.mudou(ultimo.current);
      memoria.set(id, s.retrato());
      const p = (async () => {
        for (let i = 0; i < 12 && !abertas.has(id); i++) {
          const ok = await s.gravar();
          if (!abertas.has(id)) memoria.set(id, s.retrato());
          if (ok || !s.valeTentar()) return;
          await new Promise((r) => setTimeout(r, 5000));
        }
      })();
      emAndamento.set(id, p);
      void p.finally(() => emAndamento.get(id) === p && emAndamento.delete(id));
    };
  }, [ativo, buscar, id, mostrar, s]);

  // Deu erro de rede ou do servidor: tenta de novo sozinho.
  useEffect(() => {
    if (situacao.tipo !== "erro" || !situacao.tentarDeNovo) return;
    const t = setTimeout(() => void s.gravar(), 5000);
    return () => clearTimeout(t);
  }, [situacao, s]);

  const gravarAgora = useCallback(() => {
    s.mudou(ultimo.current);
    return s.gravar();
  }, [s]);

  return { situacao, gravarAgora };
}
