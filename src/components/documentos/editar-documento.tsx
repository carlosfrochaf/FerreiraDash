"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CampoEscolha } from "@/components/ui/campo-escolha";
import { Input } from "@/components/ui/input";
import { nomeEhDoTipo, nomePeloTipo, rotuloTipo, TIPOS_DA_CAUSA, TIPOS_PESSOAIS, type TipoDoc } from "@/lib/documentos";

type Doc = { id: string; nome: string; tipo: TipoDoc; recebimentoId: string | null };

/** Corrige nome, categoria e causa de um documento já enviado. */
export function EditarDocumento({
  doc,
  nomes,
  causas,
  tiposCausa = TIPOS_DA_CAUSA,
  onFechar,
  onSalvo,
}: {
  doc: Doc;
  /** Nomes dos outros documentos do cliente (para numerar repetidos). */
  nomes: string[];
  causas: { id: string; titulo: string }[];
  /** Tipos da causa das áreas do escritório. */
  tiposCausa?: TipoDoc[];
  onFechar: () => void;
  onSalvo: () => void;
}) {
  const [nome, setNome] = useState(doc.nome);
  const [tipo, setTipo] = useState<TipoDoc>(doc.tipo);
  const [causa, setCausa] = useState(doc.recebimentoId ?? "");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const novo = nome.trim();
  const mudou = {
    ...(novo !== doc.nome && { nome: novo }),
    ...(tipo !== doc.tipo && { tipo }),
    ...(causas.length > 0 && (causa || null) !== doc.recebimentoId && { recebimentoId: causa || null }),
  };

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!novo) return setErro("Dê um nome ao documento.");
    if (!Object.keys(mudou).length) return onFechar();
    setSalvando(true);
    setErro("");
    const res = await fetch(`/api/documentos/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mudou),
    }).catch(() => null);
    setSalvando(false);
    if (res?.ok) return onSalvo();
    const j = await res?.json().catch(() => null);
    setErro(j?.error ?? "Não foi possível salvar. Tente de novo.");
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Editar documento"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-6"
      onKeyDown={(e) => e.key === "Escape" && !salvando && onFechar()}
    >
      <form onSubmit={salvar} className="w-full max-w-md space-y-3 rounded-t-2xl border border-border bg-card p-4 sm:rounded-2xl">
        <p className="font-semibold">Editar documento</p>
        <label className="block space-y-1 text-xs text-muted-foreground">
          Nome
          <Input autoFocus value={nome} maxLength={200} disabled={salvando} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label className="block space-y-1 text-xs text-muted-foreground">
          Categoria
          <CampoEscolha value={tipo} disabled={salvando} onChange={(e) => {
              const t = e.target.value as TipoDoc;
              // Nome dado pelo app acompanha a categoria; nome escrito à mão fica.
              if (t !== "OUTRO" && nomeEhDoTipo(tipo, nome.trim())) setNome(nomePeloTipo(t, nome.trim(), nomes));
              setTipo(t);
            }}>
            <optgroup label="Pessoais">
              {TIPOS_PESSOAIS.map((t) => (
                <option key={t} value={t}>
                  {rotuloTipo(t)}
                </option>
              ))}
            </optgroup>
            <optgroup label="Da causa">
              {(TIPOS_PESSOAIS.includes(doc.tipo) || doc.tipo === "OUTRO" || tiposCausa.includes(doc.tipo) ? tiposCausa : [doc.tipo, ...tiposCausa]).map((t) => (
                <option key={t} value={t}>
                  {rotuloTipo(t)}
                </option>
              ))}
            </optgroup>
            <option value="OUTRO">Outro</option>
          </CampoEscolha>
        </label>
        {causas.length > 0 && (
          <label className="block space-y-1 text-xs text-muted-foreground">
            Causa
            <CampoEscolha value={causa} disabled={salvando} onChange={(e) => setCausa(e.target.value)}>
              <option value="">Sem causa (documento pessoal)</option>
              {causas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titulo}
                </option>
              ))}
            </CampoEscolha>
          </label>
        )}
        {erro && (
          <p role="alert" className="text-xs text-rose-300">
            {erro}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" disabled={salvando} onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={salvando}>
            {salvando && <Loader2 className="animate-spin" />} Salvar
          </Button>
        </div>
      </form>
    </div>
  );
}
