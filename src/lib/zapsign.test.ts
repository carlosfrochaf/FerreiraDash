import { describe, expect, it } from "vitest";
import { arquivosAssinados, chaveTelefone, escolherCliente, tipoPeloNome } from "./zapsign";
import { abrir, fechar } from "./cifra";
import { clienteExistente } from "./zapsign-servico";

describe("tipoPeloNome", () => {
  it("reconhece os três documentos", () => {
    expect(tipoPeloNome("Procuração - Ana.pdf")).toBe("PROCURACAO");
    expect(tipoPeloNome("Contrato de Honorários")).toBe("CONTRATO_HONORARIOS");
    expect(tipoPeloNome("DECLARAÇÃO DE HIPOSSUFICIÊNCIA")).toBe("DECLARACAO_HIPOSSUFICIENCIA");
    expect(tipoPeloNome("Termo qualquer")).toBe("OUTRO");
  });
});

describe("escolherCliente", () => {
  it("pega o primeiro signatário, com CPF e telefone só em números", () => {
    const c = escolherCliente([{ name: " Ana Souza ", email: "a@x.com", phone_country: "55", phone_number: "(11) 98888-7777", cpf: "123.456.789-01" }]);
    expect(c).toEqual({ nome: "Ana Souza", email: "a@x.com", telefone: "11988887777", cpf: "12345678901" });
  });
  it("sem signatário → null", () => {
    expect(escolherCliente([])).toBeNull();
  });
});

describe("chaveTelefone", () => {
  it("compara pelos últimos 11 números", () => {
    expect(chaveTelefone("+55 (11) 98888-7777")).toBe("11988887777");
    expect(chaveTelefone("123")).toBeNull();
  });
});

describe("arquivosAssinados", () => {
  it("junta o principal e os extras assinados", () => {
    const l = arquivosAssinados({
      token: "d1",
      name: "Contrato de honorários",
      signed_file: "https://x/1.pdf",
      extra_docs: [
        { token: "e1", name: "Procuração", signed_file: "https://x/2.pdf" },
        { token: "e2", name: "Declaração", signed_file: null },
      ],
    });
    expect(l).toEqual([
      { origem: "zapsign:d1", nome: "Contrato de honorários.pdf", url: "https://x/1.pdf", tipo: "CONTRATO_HONORARIOS" },
      { origem: "zapsign:e1", nome: "Procuração.pdf", url: "https://x/2.pdf", tipo: "PROCURACAO" },
    ]);
  });
});

describe("nome do arquivo do ZapSign", () => {
  it("tira .docx/.doc do nome", () => {
    const doc = { token: "d1", name: "Procuração.docx", signed_file: "https://z/1.pdf", extra_docs: [{ token: "e1", name: "Hipossuficiência.DOC.pdf", signed_file: "https://z/2.pdf" }] };
    expect(arquivosAssinados(doc).map((a) => a.nome)).toEqual(["Procuração.pdf", "Hipossuficiência.pdf"]);
  });
});

describe("clienteExistente", () => {
  const todos = [
    { id: "1", nome: "MARIA SOUZA", cpf: null, telefone: null },
    { id: "2", nome: "Ana", cpf: "12345678901", telefone: null },
  ];
  it("CPF primeiro", () => {
    expect(clienteExistente(todos, { nome: "Outra", cpf: "12345678901", telefone: null, email: null })?.id).toBe("2");
  });
  it("sem CPF/telefone conhecidos, acha pelo nome (sem acento/maiúscula)", () => {
    expect(clienteExistente(todos, { nome: "Maria Souza", cpf: "99999999999", telefone: "11988887777", email: null })?.id).toBe("1");
  });
  it("ninguém parecido → null", () => {
    expect(clienteExistente(todos, { nome: "Pedro", cpf: null, telefone: null, email: null })).toBeNull();
  });
});

describe("cifra", () => {
  it("fecha e abre com a mesma chave; outra chave falha", () => {
    const t = fechar("token-secreto", "chave-a");
    expect(t).not.toContain("token-secreto");
    expect(abrir(t, "chave-a")).toBe("token-secreto");
    expect(() => abrir(t, "chave-b")).toThrow();
  });
});
