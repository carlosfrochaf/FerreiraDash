"use client";

import { tiposDaCausaPara, type Area } from "@/lib/areas";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Crop,
  Download,
  Eye,
  FileText,
  Loader2,
  ClipboardPaste,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CampoEscolha } from "@/components/ui/campo-escolha";
import { formatarDataCurta } from "@/lib/datas";
import { ehAudio, prepararArquivos } from "@/lib/audio-mp3";
import { ehImagem, ehPdf, paraPdf, pdfEmFotos } from "@/lib/pdf-imagem";
import { AjustarFoto } from "@/components/documentos/ajustar-foto";
import { EditarDocumento } from "@/components/documentos/editar-documento";
import { EnviarPasta } from "@/components/documentos/enviar-pasta";
import { enviarDocumento } from "@/lib/enviar-documento";
import {
  arquivoAceito,
  documentosFaltando,
  nomePeloTipo,
  nomeSemExtensao,
  rotuloTipo,
  TIPOS_PESSOAIS,
  type TipoDoc,
} from "@/lib/documentos";

// Assinados ou vindos do processo: ajustar viraria foto e perderia a assinatura digital.
const NAO_AJUSTA: TipoDoc[] = ["PROCURACAO", "CONTRATO_HONORARIOS", "DECLARACAO_HIPOSSUFICIENCIA", "PETICAO", "DECISAO", "ACORDO_ATA", "ALVARA", "COMPROVANTE"];

export type DocumentoDaFicha = {
  id: string;
  tipo: TipoDoc;
  nome: string;
  mime: string;
  tamanho: number;
  recebimentoId: string | null;
  enviadoEm: string;
  enviadoPorId?: string | null;
};

type Causa = { id: string; titulo: string };

function tamanhoLegivel(b: number) {
  return b < 1024 * 1024
    ? `${Math.max(1, Math.round(b / 1024))} KB`
    : `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export function DocumentosCliente({
  clienteId,
  documentos,
  causas,
  storagePronto,
  podeEditar = true,
  apagaSoOsMeus,
  cpf,
  areas = ["TRABALHISTA"],
}: {
  clienteId: string;
  documentos: DocumentoDaFicha[];
  causas: Causa[];
  storagePronto: boolean;
  podeEditar?: boolean;
  /** Id de quem está usando: se vier, só renomeia/apaga os que ele mesmo enviou (advogado). */
  apagaSoOsMeus?: string;
  /** Número do CPF do cadastro (o CPF é digitado, não é foto). */
  cpf?: string | null;
  /** Áreas do escritório: decidem os tipos de documento da causa. */
  areas?: Area[];
}) {
  const tiposCausa = tiposDaCausaPara(areas);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<TipoDoc>("RG_CNH");
  const [causa, setCausa] = useState("");
  const [enviando, setEnviando] = useState("");
  const [erro, setErro] = useState("");
  const [pending, startTransition] = useTransition();
  // Várias fotos de uma vez: pergunta se junta num PDF só antes de enviar.
  const [fotos, setFotos] = useState<File[] | null>(null);
  const [juntar, setJuntar] = useState(true);
  const [editando, setEditando] = useState<DocumentoDaFicha | null>(null);
  // Fotos abertas na tela de ajuste e o que fazer com elas depois.
  const [ajustando, setAjustando] = useState<{ arquivos: File[]; pronto: (f: File[]) => void } | null>(null);

  // Imagem copiada (WhatsApp, print) e colada com Ctrl+V: ajusta e espera no painel, para juntar frente e verso.
  const ocupado = !!(enviando || ajustando || editando);
  const colar = useRef<(e: ClipboardEvent) => void>(() => {});
  colar.current = (e) => {
    const arquivos = [...(e.clipboardData?.files ?? [])];
    if (!arquivos.length || ocupado) return;
    e.preventDefault();
    setErro("");
    const agora = new Date();
    const hora = `${String(agora.getHours()).padStart(2, "0")}h${String(agora.getMinutes()).padStart(2, "0")}m${String(agora.getSeconds()).padStart(2, "0")}`;
    const comNome = arquivos.map((a, i) =>
      ehImagem(a.type) && /^image\.\w+$/i.test(a.name)
        ? new File([a], `colado-${hora}${arquivos.length > 1 ? `-${i + 1}` : ""}.${a.type.split("/")[1] || "png"}`, { type: a.type })
        : a,
    );
    const imagens = comNome.filter((a) => ehImagem(a.type));
    const outros = comNome.filter((a) => !ehImagem(a.type));
    if (outros.length) void enviar(outros, false);
    if (!imagens.length) return;
    setAjustando({
      arquivos: imagens,
      pronto: (ajustadas) => {
        setAjustando(null);
        setFotos((f) => {
          if (!f?.length) setJuntar(true);
          return [...(f ?? []), ...ajustadas];
        });
      },
    });
  };
  const aceitaColar = podeEditar && storagePronto;
  useEffect(() => {
    if (!aceitaColar) return;
    const ouvir = (e: ClipboardEvent) => colar.current(e);
    document.addEventListener("paste", ouvir);
    return () => document.removeEventListener("paste", ouvir);
  }, [aceitaColar]);

  const faltando = documentosFaltando(documentos, causas, cpf ?? null);
  const pessoais = documentos.filter((d) => !d.recebimentoId);
  const podeMexer = (d: DocumentoDaFicha) =>
    podeEditar && (!apagaSoOsMeus || d.enviadoPorId === apagaSoOsMeus);

  function escolher(lista: FileList | null) {
    const arquivos = lista ? [...lista] : [];
    if (input.current) input.current.value = "";
    if (!arquivos.length) return;
    const fotosEscolhidas = arquivos.filter((a) => ehImagem(a.type));
    if (fotosEscolhidas.length) {
      // Antes de virar PDF, abre a tela para endireitar, cortar e clarear.
      setAjustando({
        arquivos: fotosEscolhidas,
        pronto: (ajustadas) => {
          setAjustando(null);
          let k = 0;
          seguirEscolha(arquivos.map((a) => (ehImagem(a.type) ? ajustadas[k++] : a)));
        },
      });
      return;
    }
    seguirEscolha(arquivos);
  }

  function seguirEscolha(arquivos: File[]) {
    if (arquivos.filter((a) => ehImagem(a.type)).length >= 2) {
      setJuntar(true);
      setFotos(arquivos);
      return;
    }
    void enviar(arquivos, false);
  }

  async function enviar(escolhidos: File[], juntarTudo: boolean) {
    setFotos(null);
    setErro("");
    const erros: string[] = [];
    let arquivos: File[];
    try {
      setEnviando("Convertendo…");
      arquivos = await prepararArquivos(escolhidos, juntarTudo);
    } catch (e) {
      setEnviando("");
      setErro(
        e instanceof Error ? e.message : "Não foi possível converter o arquivo.",
      );
      return;
    }
    const nomes = documentos.map((d) => d.nome);
    for (const [i, a] of arquivos.entries()) {
      const problema = arquivoAceito(a.type, a.size);
      if (problema) {
        erros.push(`${a.name}: ${problema}`);
        continue;
      }
      setEnviando(`Enviando ${i + 1} de ${arquivos.length}…`);
      try {
        // Áudio nunca é RG, CTPS etc.: se ficou um tipo pessoal, vai como mensagem.
        const t = ehAudio(a) && TIPOS_PESSOAIS.includes(tipo) ? "PRINTS" : tipo;
        const nome = nomePeloTipo(t, a.name, nomes);
        await enviarDocumento(new File([a], nome, { type: a.type }), {
          clienteId,
          tipo: t,
          recebimentoId: causa || null,
        });
        nomes.push(nome);
      } catch (e) {
        erros.push(
          e instanceof Error ? e.message : `${a.name}: não foi enviado.`,
        );
      }
    }
    setEnviando("");
    if (erros.length) setErro(erros.join(" "));
    router.refresh();
  }

  // Documento já enviado: abre as páginas na tela de ajuste e troca pelo ajustado.
  async function ajustar(d: DocumentoDaFicha) {
    setErro("");
    setEnviando("Abrindo…");
    let paginas: File[];
    try {
      const res = await fetch(`/api/documentos/${d.id}`);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const arq = new File([blob], d.nome, { type: blob.type || d.mime });
      paginas = ehPdf(arq) ? await pdfEmFotos(arq, d.nome) : [arq];
    } catch {
      setEnviando("");
      setErro(`Não foi possível abrir "${d.nome}".`);
      return;
    }
    setEnviando("");
    setAjustando({
      arquivos: paginas,
      pronto: async (ajustadas) => {
        setAjustando(null);
        try {
          setEnviando("Salvando o ajuste…");
          const [pdf] = await paraPdf(ajustadas, true);
          const nome = /\.pdf$/i.test(d.nome) ? d.nome : `${d.nome}.pdf`;
          const final = new File([pdf], nome, { type: "application/pdf" });
          const problema = arquivoAceito(final.type, final.size);
          if (problema) throw new Error(problema);
          await enviarDocumento(final, { clienteId, tipo: d.tipo, recebimentoId: d.recebimentoId });
          const res = await fetch(`/api/documentos/${d.id}`, { method: "DELETE" }).catch(() => null);
          if (!res?.ok) setErro("O ajustado foi salvo, mas o antigo não saiu. Apague o antigo à mão.");
        } catch (e) {
          setErro(e instanceof Error && e.message ? e.message : "Não foi possível salvar o ajuste.");
        }
        setEnviando("");
        // Até a lista atualizar, a linha antiga (já apagada) fica travada.
        startTransition(() => router.refresh());
      },
    });
  }

  function apagar(d: DocumentoDaFicha) {
    if (!confirm(`Apagar "${d.nome}"? O arquivo some de vez.`)) return;
    startTransition(async () => {
      const res = await fetch(`/api/documentos/${d.id}`, {
        method: "DELETE",
      }).catch(() => null);
      if (!res?.ok) setErro("Não foi possível apagar agora. Tente de novo.");
      router.refresh();
    });
  }

  const Lista = ({
    itens,
    vazio,
  }: {
    itens: DocumentoDaFicha[];
    vazio: string;
  }) =>
    itens.length === 0 ? (
      <p className="px-3 py-2 text-xs text-muted-foreground">{vazio}</p>
    ) : (
      <ul className="divide-y divide-border/60">
        {itens.map((d) => (
          <li key={d.id} className="flex items-center gap-2 px-3 py-2">
            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{nomeSemExtensao(d.nome)}</p>
              <p className="text-[11px] text-muted-foreground">
                {rotuloTipo(d.tipo)} ·{" "}
                {formatarDataCurta(d.enviadoEm.slice(0, 10))} ·{" "}
                {tamanhoLegivel(d.tamanho)}
              </p>
            </div>
            <a
              href={`/api/documentos/${d.id}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
              title="Ver"
              aria-label="Ver"
            >
              <Eye className="h-4 w-4" />
            </a>
            <a
              href={`/api/documentos/${d.id}?baixar=1`}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
              title="Baixar"
              aria-label="Baixar"
            >
              <Download className="h-4 w-4" />
            </a>
            {podeMexer(d) && !NAO_AJUSTA.includes(d.tipo) && !d.mime.startsWith("audio/") && (
              <button
                type="button"
                onClick={() => void ajustar(d)}
                disabled={!!enviando || pending}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
                title="Ajustar (endireitar, cortar, clarear)"
                aria-label="Ajustar"
              >
                <Crop className="h-4 w-4" />
              </button>
            )}
            {podeMexer(d) && (
              <button
                type="button"
                onClick={() => setEditando(d)}
                disabled={!!enviando || pending}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent"
                title="Editar nome e categoria"
                aria-label="Editar"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {podeMexer(d) && (
              <button
                type="button"
                onClick={() => apagar(d)}
                disabled={!!enviando || pending}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-300"
                title="Apagar"
                aria-label="Apagar"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
    );

  const textoFalta = (l: TipoDoc[]) =>
    l.map(rotuloTipo).join(", ").toLowerCase();

  return (
    <section className="space-y-3">
      {editando && (
        <EditarDocumento
          key={editando.id}
          doc={editando}
          nomes={documentos.filter((d) => d.id !== editando.id).map((d) => d.nome)}
          causas={causas}
          tiposCausa={tiposCausa}
          onFechar={() => setEditando(null)}
          onSalvo={() => {
            setEditando(null);
            router.refresh();
          }}
        />
      )}
      {ajustando && (
        <AjustarFoto
          arquivos={ajustando.arquivos}
          onPronto={ajustando.pronto}
          onCancelar={() => setAjustando(null)}
        />
      )}
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
        Documentos
      </h2>

      {(faltando.cpf ||
        faltando.pessoais.length > 0 ||
        Object.keys(faltando.porCausa).length > 0) && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200">
          {faltando.cpf && (
            <p>Falta o número do CPF: digite em &quot;Editar dados&quot;.</p>
          )}
          {faltando.pessoais.length > 0 && (
            <p>Falta foto: {textoFalta(faltando.pessoais)}.</p>
          )}
          {causas
            .filter((c) => faltando.porCausa[c.id])
            .map((c) => (
              <p key={c.id}>
                {c.titulo}: falta {textoFalta(faltando.porCausa[c.id])}.
              </p>
            ))}
        </div>
      )}

      {!podeEditar ? null : storagePronto ? (
        <div className="space-y-2 rounded-xl border border-border bg-card p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <CampoEscolha
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoDoc)}
              aria-label="Tipo do documento"
            >
              <optgroup label="Pessoais">
                {TIPOS_PESSOAIS.map((t) => (
                  <option key={t} value={t}>
                    {rotuloTipo(t)}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Da causa">
                {tiposCausa.map((t) => (
                  <option key={t} value={t}>
                    {rotuloTipo(t)}
                  </option>
                ))}
              </optgroup>
              <option value="OUTRO">Outro</option>
            </CampoEscolha>
            {causas.length > 0 && (
              <CampoEscolha
                value={causa}
                onChange={(e) => setCausa(e.target.value)}
                aria-label="Causa"
              >
                <option value="">Sem causa (documento pessoal)</option>
                {causas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.titulo}
                  </option>
                ))}
              </CampoEscolha>
            )}
          </div>
          <input
            ref={input}
            type="file"
            multiple
            accept="image/*,application/pdf,audio/*,.ogg,.oga,.opus,.mp3,.m4a,.aac,.wav"
            className="hidden"
            onChange={(e) => escolher(e.target.files)}
          />
          {fotos && (
            <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
              <p>
                {fotos.length === 1 ? "1 imagem pronta." : `${fotos.length} arquivos escolhidos.`} Vai como{" "}
                <strong>{rotuloTipo(tipo)}</strong>
                {causa ? ` (${causas.find((c) => c.id === causa)?.titulo ?? "causa"})` : ""}. Pode colar mais (Ctrl+V).
              </p>
              {fotos.length > 1 && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={juntar}
                    onChange={(e) => setJuntar(e.target.checked)}
                  />
                  Juntar em um PDF só (ex.: frente e verso do RG)
                </label>
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => enviar(fotos, fotos.length > 1 && juntar)}
                >
                  <Upload /> Enviar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setFotos(null)}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={!!enviando}
            onClick={() => input.current?.click()}
          >
            {enviando ? <Loader2 className="animate-spin" /> : <Upload />}{" "}
            {enviando || "Enviar arquivos (foto vira PDF, áudio vira MP3; até 10 MB)"}
          </Button>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ClipboardPaste className="h-3.5 w-3.5 shrink-0" />
            Ou copie a imagem no WhatsApp (botão direito → Copiar imagem) e aperte Ctrl+V aqui.
          </p>
          <EnviarPasta
            clienteId={clienteId}
            causas={causas}
            tiposCausa={tiposCausa}
            nomes={documentos.map((d) => d.nome)}
            bloqueado={!!enviando}
          />
          {erro && <p className="text-xs text-rose-300">{erro}</p>}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground">
          Documentos ainda não configurados neste ambiente.
        </p>
      )}

      <div className="rounded-xl border border-border bg-card">
        <p className="border-b border-border/60 px-3 py-2 text-xs font-semibold">
          Pessoais
        </p>
        <Lista itens={pessoais} vazio="Nenhum documento pessoal." />
      </div>
      {causas.map((c) => (
        <div key={c.id} className="rounded-xl border border-border bg-card">
          <p className="border-b border-border/60 px-3 py-2 text-xs font-semibold">
            {c.titulo}
          </p>
          <Lista
            itens={documentos.filter((d) => d.recebimentoId === c.id)}
            vazio="Nenhum documento desta causa."
          />
        </div>
      ))}
    </section>
  );
}
