import { describe, expect, it } from "vitest";
import { escolherPasta, gravarNaPasta, type PastaDoPc } from "./gravar-pasta";

function pastaFalsa(gravados: Record<string, Blob>, base = "", permissao: "granted" | "denied" = "granted"): PastaDoPc {
  return {
    getDirectoryHandle: async (n) => pastaFalsa(gravados, `${base}${n}/`),
    getFileHandle: async (n) => ({
      createWritable: async () => ({
        write: async (b) => void (gravados[`${base}${n}`] = b),
        close: async () => {},
      }),
    }),
    requestPermission: async () => permissao,
  };
}

const erro = (name: string) => Object.assign(new Error(name), { name });

describe("escolherPasta", () => {
  it("devolve a pasta quando a pessoa deixa gravar", async () => {
    const p = pastaFalsa({});
    expect(await escolherPasta(async () => p)).toEqual({ pasta: p });
  });
  it("separa fechar a janela de recusar a permissão", async () => {
    expect(await escolherPasta(async () => { throw erro("AbortError"); })).toBe("cancelou");
    expect(await escolherPasta(async () => pastaFalsa({}, "", "denied"))).toBe("negada");
  });
  it("sem suporte ou bloqueado pelo navegador", async () => {
    expect(await escolherPasta(undefined)).toBe("sem-suporte");
    expect(await escolherPasta(async () => { throw erro("SecurityError"); })).toBe("sem-suporte");
  });
  it("erro ao pedir a permissão conta como negada", async () => {
    const p = { ...pastaFalsa({}), requestPermission: async () => { throw erro("SecurityError"); } };
    expect(await escolherPasta(async () => p)).toBe("negada");
  });
});

describe("gravarNaPasta", () => {
  it("cria a pasta do cliente com as subpastas", async () => {
    const g: Record<string, Blob> = {};
    await gravarNaPasta(pastaFalsa(g), "MARIA", [
      { caminho: "RG.pdf", conteudo: new Blob(["a"]) },
      { caminho: "Provas/Prints.pdf", conteudo: new Blob(["b"]) },
    ]);
    expect(Object.keys(g)).toEqual(["MARIA/RG.pdf", "MARIA/Provas/Prints.pdf"]);
  });
});
