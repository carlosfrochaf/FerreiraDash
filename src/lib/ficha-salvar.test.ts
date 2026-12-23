import { describe, expect, it } from "vitest";
import { diferenca, mesclarDados, SalvadorFicha, separarInvalidos, type EstadoFicha, type MudancasFicha, type Rascunho, type Resposta, type Situacao } from "./ficha-salvar";

const vazio: EstadoFicha = { empresa: "", advogado: "", causa: "", cliente: { nome: "MARIA", cpf: null }, dados: {} };

function montar(inicial = vazio) {
  const enviados: { m: MudancasFicha; saindo: boolean; responder: (r: Resposta) => void }[] = [];
  let rascunho: Rascunho | null = null;
  const avisos: Situacao[] = [];
  const s = new SalvadorFicha(inicial, {
    enviar: (m, saindo) => new Promise((responder) => enviados.push({ m, saindo, responder })),
    guardar: (r) => (rascunho = r),
    avisar: (a) => avisos.push(a),
    agora: () => new Date("2026-12-01T12:00:00Z"),
  });
  return { s, enviados, avisos, rascunho: () => rascunho };
}
const espera = () => new Promise((r) => setTimeout(r));

describe("diferença", () => {
  it("manda só o campo que mudou, dentro do bloco", () => {
    const a = { ...vazio, dados: { contrato: { admissao: "2024-01-01", funcaoInicial: "caixa" }, relato: "x" } };
    const b = { ...a, dados: { contrato: { admissao: "2024-02-02", funcaoInicial: "caixa" }, relato: "x" } };
    expect(diferenca(a, b)).toEqual({ dados: { contrato: { admissao: "2024-02-02" } } });
    expect(diferenca(a, a)).toEqual({});
  });
  it("nada a salvar quando só troca vazio por nulo", () => {
    expect(diferenca(vazio, { ...vazio, cliente: { nome: "MARIA", cpf: "" }, dados: { contrato: { comissoes: null } } })).toEqual({});
  });
  it("desmarcar vira null e some ao mesclar", () => {
    const antes = { contrato: { comissoes: true, admissao: "2024-01-01" }, teses: ["A"] };
    const m = diferenca({ ...vazio, dados: antes }, { ...vazio, dados: { contrato: { comissoes: null, admissao: "2024-01-01" }, teses: [] } }).dados!;
    expect(mesclarDados(antes, m)).toEqual({ contrato: { admissao: "2024-01-01" }, teses: [] });
  });
});

describe("campos pela metade", () => {
  it("CPF incompleto não impede o resto de salvar", () => {
    const r = separarInvalidos({ cliente: { cpf: "123", telefone: "31999" }, dados: { relato: "oi" } });
    expect(r).toEqual({ enviar: { cliente: { telefone: "31999" }, dados: { relato: "oi" } }, esperando: ["CPF incompleto"] });
  });
  it("data impossível ou texto gigante espera sem travar o resto", () => {
    const r = separarInvalidos({ dados: { contrato: { admissao: "12024-01-01", funcaoInicial: "caixa", registroCtps: null }, relato: "x".repeat(50001) } });
    expect(r).toEqual({ enviar: { dados: { contrato: { funcaoInicial: "caixa", registroCtps: null } } }, esperando: ["data inválida", "texto longo demais"] });
  });
});

describe("SalvadorFicha", () => {
  it("cópia antiga não apaga o que já estava salvo", () => {
    const { s } = montar(); // tela abriu com a cópia velha
    s.mudou({ ...vazio, empresa: "ACME" });
    const e = s.receber({ ...vazio, dados: { relato: "salvo antes", contrato: { admissao: "2024-01-01" } } });
    expect(e.empresa).toBe("ACME");
    expect(e.dados).toEqual({ relato: "salvo antes", contrato: { admissao: "2024-01-01" } });
    expect(s.pendencias()).toEqual({ empresa: "ACME" });
  });

  it("um envio por vez, e o que foi digitado no meio vai no seguinte", async () => {
    const { s, enviados, rascunho } = montar();
    s.mudou({ ...vazio, empresa: "A" });
    const p = s.gravar();
    s.mudou({ ...vazio, empresa: "AB" });
    void s.gravar();
    expect(enviados).toHaveLength(1);
    enviados[0].responder({ ok: true });
    await espera();
    expect(enviados[1].m).toEqual({ empresa: "AB" });
    enviados[1].responder({ ok: true });
    expect(await p).toBe(true);
    expect(rascunho()).toBeNull();
  });

  it("falhou: continua pendente e guardado no aparelho", async () => {
    const { s, enviados, avisos, rascunho } = montar();
    s.mudou({ ...vazio, empresa: "A" });
    const p = s.gravar();
    enviados[0].responder({ ok: false, erro: "sem internet", tentarDeNovo: true });
    expect(await p).toBe(false);
    expect(rascunho()?.mudancas).toEqual({ empresa: "A" });
    expect(avisos.at(-1)).toEqual({ tipo: "erro", texto: "Não salvou: sem internet", tentarDeNovo: true });
  });

  it("sair manda na hora, mesmo com outro envio em andamento, e só apaga o rascunho se confirmar", async () => {
    const { s, enviados, rascunho } = montar();
    s.mudou({ ...vazio, empresa: "A" });
    void s.gravar();
    s.mudou({ ...vazio, empresa: "A", dados: { relato: "fim" } });
    const p = s.sair();
    void s.sair(); // pagehide + desmontar: não repete
    expect(enviados).toHaveLength(2);
    expect(enviados[1]).toMatchObject({ saindo: true, m: { empresa: "A", dados: { relato: "fim" } } });
    expect(rascunho()).not.toBeNull();
    enviados[1].responder({ ok: true });
    await p;
    expect(rascunho()).toBeNull();
  });

  it("sair sem salvar e reabrir: continua pendente por cima do que está no servidor", () => {
    const a = montar();
    a.s.mudou({ ...vazio, empresa: "A" });
    const b = montar();
    expect(b.s.restaurar(a.s.retrato()).empresa).toBe("A");
    expect(b.s.receber({ ...vazio, causa: "c1" })).toMatchObject({ empresa: "A", causa: "c1" });
    expect(b.s.pendencias()).toEqual({ empresa: "A" });
  });

  it("rascunho não confirmado volta; rascunho velho é ignorado", () => {
    const r: Rascunho = { mudancas: { dados: { relato: "não salvou", contrato: { admissao: "2024-01-01" } } }, antes: vazio, em: "2026-12-01T12:00:00Z" };
    expect(montar().s.receber(vazio, r, "2026-12-01T11:00:00Z").dados).toEqual(r.mudancas.dados);
    const depois = { ...vazio, dados: { relato: "outro aparelho" } };
    // Alguém gravou depois: o relato novo fica, e o campo que ninguém mexeu volta.
    expect(montar().s.receber(depois, r, "2026-12-01T13:00:00Z").dados).toEqual({ relato: "outro aparelho", contrato: { admissao: "2024-01-01" } });
  });
});

describe("dados das outras áreas", () => {
  it("salva só o campo da área que mudou e mescla com o que já estava", () => {
    const antes = { empresa: "Voo", advogado: "", causa: "", cliente: {}, dados: { areaDados: { fato: "A", negativado: true } } };
    const depois = { ...antes, dados: { areaDados: { fato: "B", negativado: true } } };
    const m = diferenca(antes, depois);
    expect(m.dados).toEqual({ areaDados: { fato: "B" } });
    expect(mesclarDados(antes.dados, m.dados!)).toEqual({ areaDados: { fato: "B", negativado: true } });
  });
});
