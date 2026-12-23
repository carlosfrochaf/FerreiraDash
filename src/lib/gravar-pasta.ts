// Salvar a pasta do cliente numa pasta do computador (Chrome/Edge). Sem React, para dar para testar.

export type Arquivo = { caminho: string; conteudo: Blob };

export type PastaDoPc = {
  name?: string;
  getDirectoryHandle(nome: string, o: { create: boolean }): Promise<PastaDoPc>;
  getFileHandle(nome: string, o: { create: boolean }): Promise<{ createWritable(): Promise<{ write(b: Blob): Promise<void>; close(): Promise<void> }> }>;
  requestPermission?(o: { mode: "readwrite" }): Promise<"granted" | "denied" | "prompt">;
};

/** "cancelou": fechou a janela sem escolher (ou o navegador recusou a pasta). "negada": não deixou gravar. */
export type Escolha = { pasta: PastaDoPc } | "cancelou" | "negada" | "sem-suporte";

/**
 * Escolhe a pasta e só depois pede para gravar: pedindo junto, recusar a permissão
 * parece "fechou a janela" e não dá para avisar a pessoa.
 */
export async function escolherPasta(abrir: ((o: { id: string }) => Promise<PastaDoPc>) | undefined): Promise<Escolha> {
  if (!abrir) return "sem-suporte";
  let pasta: PastaDoPc;
  try {
    pasta = await abrir({ id: "pasta-clientes" });
  } catch (e) {
    return (e as { name?: string } | null)?.name === "AbortError" ? "cancelou" : "sem-suporte";
  }
  try {
    if (pasta.requestPermission && (await pasta.requestPermission({ mode: "readwrite" })) !== "granted") return "negada";
  } catch {
    return "negada";
  }
  return { pasta };
}

/**
 * Opera e o navegador embutido do Claude abrem a janela de pastas, mas não deixam o site gravar:
 * devolvem "cancelado" mesmo com a pasta escolhida. Neles o .zip vai direto.
 */
export function naoGravaEmPasta(userAgent: string): boolean {
  return /\b(OPR|Claude|Electron)\//.test(userAgent);
}

/** Cria a pasta do cliente (com subpastas) dentro da escolhida. */
export async function gravarNaPasta(destino: PastaDoPc, nome: string, arquivos: Arquivo[]) {
  const raiz = await destino.getDirectoryHandle(nome, { create: true });
  for (const a of arquivos) {
    const partes = a.caminho.split("/");
    let pasta = raiz;
    for (const sub of partes.slice(0, -1)) pasta = await pasta.getDirectoryHandle(sub, { create: true });
    const arq = await pasta.getFileHandle(partes[partes.length - 1], { create: true });
    const w = await arq.createWritable();
    await w.write(a.conteudo);
    await w.close();
  }
}
