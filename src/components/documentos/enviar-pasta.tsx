"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderUp, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CampoEscolha } from "@/components/ui/campo-escolha";
import { arquivoAceito, rotuloTipo, TIPOS_DA_CAUSA, TIPOS_PESSOAIS, type TipoDoc } from "@/lib/documentos";
import { enviarDocumento } from "@/lib/enviar-documento";
import { chaveNome, separarArquivos, tipoPeloCaminho, type Motivo } from "@/lib/enviar-pasta";
import { prepararArquivos } from "@/lib/audio-mp3";

const LIMITE = 150;
const MOTIVOS: Record<Motivo, string> = { formato: "não é PDF, foto nem áudio", grande: "maior que 10 MB", vazio: "vazio" };

type Item = { id: number; arquivo: File; caminho: string; tipo: TipoDoc; marcado: boolean; jaTem: boolean; erro?: string };
type Lista = { pasta: string; itens: Item[]; fora: { caminho: string; motivo: Motivo }[] };

const semRaiz = (c: string) => c.split("/").slice(1).join("/") || c;

/** Escolhe uma pasta do computador, confere a lista (tipo de cada arquivo) e anexa tudo no cliente. */
export function EnviarPasta({
  clienteId,
  causas,
  tiposCausa = TIPOS_DA_CAUSA,
  nomes,
  bloqueado,
}: {
  clienteId: string;
  causas: { id: string; titulo: string }[];
  /** Tipos da causa das áreas do escritório. */
  tiposCausa?: TipoDoc[];
  /** Nomes dos documentos que o cliente já tem. */
  nomes: string[];
  bloqueado?: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [lista, setLista] = useState<Lista | null>(null);
  const [causa, setCausa] = useState("");
  const [enviando, setEnviando] = useState("");
  const [msg, setMsg] = useState<{ texto: string; erro?: boolean } | null>(null);

  function escolheu(fl: FileList | null) {
    const todos = fl ? [...fl] : [];
    if (input.current) input.current.value = "";
    setMsg(null);
    if (!todos.length) return;
    const caminho = (f: File) => f.webkitRelativePath || f.name;
    const { entram, fora } = separarArquivos(todos);
    if (entram.length > LIMITE)
      return setMsg({ texto: `Essa pasta tem ${entram.length} arquivos. Escolha a pasta de um cliente só (até ${LIMITE}).`, erro: true });
    if (!entram.length) return setMsg({ texto: "Essa pasta não tem PDF, foto nem áudio.", erro: true });
    const tem = new Set(nomes.map(chaveNome));
    setCausa(causas.length === 1 ? causas[0].id : "");
    setLista({
      pasta: caminho(todos[0]).split("/")[0],
      itens: entram
        .map((arquivo) => ({ arquivo, caminho: caminho(arquivo) }))
        .sort((a, b) => a.caminho.localeCompare(b.caminho, "pt-BR", { numeric: true }))
        .map((x, id) => {
          const jaTem = tem.has(chaveNome(x.arquivo.name));
          return { ...x, id, tipo: tipoPeloCaminho(x.caminho), marcado: !jaTem, jaTem };
        }),
      fora: fora.map((f) => ({ caminho: semRaiz(caminho(f.arquivo)), motivo: f.motivo })),
    });
  }

  const mudar = (id: number, m: Partial<Item>) =>
    setLista((l) => l && { ...l, itens: l.itens.map((i) => (i.id === id ? { ...i, ...m } : i)) });

  async function enviar() {
    if (!lista) return;
    const marcados = lista.itens.filter((i) => i.marcado);
    const falhas = new Map<number, string>();
    let ok = 0;
    for (const [n, i] of marcados.entries()) {
      setEnviando(`Enviando ${n + 1} de ${marcados.length}…`);
      try {
        const [pronto] = await prepararArquivos([i.arquivo], false);
        const problema = arquivoAceito(pronto.type, pronto.size);
        if (problema) throw new Error(problema);
        await enviarDocumento(pronto, { clienteId, tipo: i.tipo, recebimentoId: !TIPOS_PESSOAIS.includes(i.tipo) && i.tipo !== "OUTRO" ? causa || null : null });
        ok++;
      } catch (e) {
        falhas.set(i.id, e instanceof Error ? e.message : "não foi enviado.");
      }
    }
    setEnviando("");
    router.refresh();
    const texto = ok === 1 ? "1 arquivo anexado." : `${ok} arquivos anexados.`;
    if (!falhas.size) {
      setLista(null);
      return setMsg({ texto });
    }
    // Fica na tela só o que falhou, para tentar de novo.
    setLista({ ...lista, fora: [], itens: lista.itens.filter((i) => falhas.has(i.id)).map((i) => ({ ...i, erro: falhas.get(i.id) })) });
    setMsg({ texto: `${ok ? `${texto} ` : ""}${falhas.size === 1 ? "1 não foi enviado e ficou" : `${falhas.size} não foram enviados e ficaram`} na lista para tentar de novo.`, erro: true });
  }

  const marcados = lista?.itens.filter((i) => i.marcado).length ?? 0;
  const avisoMsg = msg && <p role="status" className={`text-xs ${msg.erro ? "text-rose-300" : "text-emerald-300"}`}>{msg.texto}</p>;

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        {...({ webkitdirectory: "" } as Record<string, string>)}
        onChange={(e) => escolheu(e.target.files)}
      />
      <Button type="button" variant="outline" className="w-full" disabled={bloqueado || !!enviando} onClick={() => input.current?.click()}>
        <FolderUp /> Enviar pasta
      </Button>
      {!lista && avisoMsg}

      {lista && (
        <div role="dialog" aria-modal="true" aria-label="Enviar pasta" className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-6">
          <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col rounded-t-2xl border border-border bg-card sm:rounded-2xl">
            <div className="space-y-2 border-b border-border/60 p-4">
              <p className="truncate font-semibold">Enviar pasta “{lista.pasta}”</p>
              <p className="text-xs text-muted-foreground">Confira o tipo de cada arquivo. Cada um vira um documento do cliente; foto vira PDF e áudio vira MP3.</p>
              {causas.length > 0 && (
                <CampoEscolha value={causa} onChange={(e) => setCausa(e.target.value)} aria-label="Causa" disabled={!!enviando}>
                  <option value="">Sem causa</option>
                  {causas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.titulo}
                    </option>
                  ))}
                </CampoEscolha>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
              <ul className="divide-y divide-border/60">
                {lista.itens.map((i) => (
                  <li key={i.id} className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center">
                    <label className="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0"
                        checked={i.marcado}
                        disabled={!!enviando}
                        onChange={(e) => mudar(i.id, { marcado: e.target.checked })}
                      />
                      <span className="min-w-0">
                        <span className="block break-words">{semRaiz(i.caminho)}</span>
                        {i.jaTem && !i.erro && <span className="block text-[11px] text-amber-200">já existe um documento com este nome</span>}
                        {i.erro && <span className="block text-[11px] text-rose-300">{i.erro}</span>}
                      </span>
                    </label>
                    <CampoEscolha
                      className="shrink-0 sm:w-56"
                      value={i.tipo}
                      disabled={!i.marcado || !!enviando}
                      onChange={(e) => mudar(i.id, { tipo: e.target.value as TipoDoc })}
                      aria-label={`Tipo de ${i.arquivo.name}`}
                    >
                      {[...TIPOS_PESSOAIS, ...tiposCausa, "OUTRO" as TipoDoc].map((t) => (
                        <option key={t} value={t}>
                          {rotuloTipo(t)}
                        </option>
                      ))}
                    </CampoEscolha>
                  </li>
                ))}
              </ul>
              {lista.fora.length > 0 && (
                <details className="my-2 text-xs text-muted-foreground">
                  <summary className="cursor-pointer text-amber-200">
                    {lista.fora.length === 1 ? "1 arquivo não vai entrar" : `${lista.fora.length} arquivos não vão entrar`}
                  </summary>
                  <ul className="mt-1 space-y-0.5 pl-4">
                    {lista.fora.map((f) => (
                      <li key={f.caminho} className="break-words">
                        {f.caminho} ({MOTIVOS[f.motivo]})
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>

            <div className="space-y-2 border-t border-border/60 p-4">
              {avisoMsg}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" disabled={!!enviando} onClick={() => setLista(null)}>
                  Cancelar
                </Button>
                <Button type="button" disabled={!marcados || !!enviando} onClick={() => void enviar()}>
                  {enviando ? <Loader2 className="animate-spin" /> : <Upload />}
                  {enviando || `Anexar ${marcados} arquivo${marcados === 1 ? "" : "s"}`}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
