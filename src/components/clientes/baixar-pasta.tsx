"use client";

import { useState } from "react";
import { FolderDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { escolherPasta, gravarNaPasta, naoGravaEmPasta, type Arquivo, type PastaDoPc } from "@/lib/gravar-pasta";
import { nomeSeguro } from "@/lib/pasta-cliente";

type Pasta = { nome: string; arquivos: { caminhoNoZip: string; url: string }[]; fichas: { id: string; empresa: string | null }[] };
type ComEscolhaDePasta = Window & { showDirectoryPicker?: (o: { id: string }) => Promise<PastaDoPc> };

async function juntarArquivos(clienteId: string): Promise<{ nome: string; arquivos: Arquivo[] }> {
  const res = await fetch(`/api/clientes/${clienteId}/pasta`);
  if (!res.ok) throw new Error();
  const p: Pasta = await res.json();
  const docs = p.arquivos.map(async (a) => {
    const r = await fetch(a.url);
    if (!r.ok) throw new Error();
    return { caminho: a.caminhoNoZip, conteudo: await r.blob() };
  });
  const fichas = p.fichas.map(async (f, i) => {
    const r = await fetch(`/api/fichas/${f.id}/word`);
    if (!r.ok) throw new Error();
    const sufixo = f.empresa ? ` x ${f.empresa}` : p.fichas.length > 1 ? ` ${i + 1}` : "";
    return { caminho: nomeSeguro(`Ficha - ${p.nome}${sufixo}`) + ".docx", conteudo: await r.blob() };
  });
  return { nome: nomeSeguro(p.nome), arquivos: await Promise.all([...docs, ...fichas]) };
}

async function baixarZip(nome: string, arquivos: Arquivo[]) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const raiz = zip.folder(nome)!;
  for (const a of arquivos) raiz.file(a.caminho, a.conteudo);
  const blob = await zip.generateAsync({ type: "blob" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${nome}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/**
 * Computador (Chrome/Edge): escolhe a pasta (ex.: a do Google Drive) e a pasta do cliente é criada lá, com subpastas.
 * Celular, outros navegadores ou se não der para gravar: baixa um .zip.
 */
export function BaixarPasta({ clienteId }: { clienteId: string }) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean; zip?: boolean } | null>(null);

  async function salvar(soZip: boolean) {
    setAviso(null);
    const escolha = soZip || naoGravaEmPasta(navigator.userAgent) ? "sem-suporte" : await escolherPasta((window as ComEscolhaDePasta).showDirectoryPicker?.bind(window));
    if (escolha === "cancelou") {
      setAviso({ texto: "Nada foi salvo: o navegador não recebeu a pasta.", erro: true, zip: true });
      return;
    }
    setOcupado(true);
    try {
      const { nome, arquivos } = await juntarArquivos(clienteId);
      if (typeof escolha === "object") {
        try {
          await gravarNaPasta(escolha.pasta, nome, arquivos);
          setAviso({ texto: `Salvo em ${escolha.pasta.name ? `${escolha.pasta.name} › ` : ""}${nome}` });
          return;
        } catch (e) {
          console.error("[baixar pasta]", e);
        }
      }
      await baixarZip(nome, arquivos);
      setAviso({
        texto:
          typeof escolha === "object"
            ? "Não deu para gravar nessa pasta. Baixei em .zip."
            : escolha === "negada"
              ? "O navegador não deixou gravar na pasta. Baixei em .zip."
              : "Baixado em .zip.",
      });
    } catch (e) {
      console.error("[baixar pasta]", e);
      setAviso({ texto: "Não foi possível pegar os arquivos. Tente de novo.", erro: true });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => void salvar(false)} disabled={ocupado} title="Ficha, documentos e provas numa pasta">
        {ocupado ? <Loader2 className="animate-spin" /> : <FolderDown />}
        {ocupado ? "Salvando…" : "Baixar pasta"}
      </Button>
      {aviso && (
        <p role="status" className={`order-last w-full text-xs ${aviso.erro ? "text-amber-200" : "text-emerald-300"}`}>
          {aviso.texto}{" "}
          {aviso.zip && (
            <button type="button" className="underline" onClick={() => void salvar(true)}>
              Baixar em .zip
            </button>
          )}
        </p>
      )}
    </>
  );
}
