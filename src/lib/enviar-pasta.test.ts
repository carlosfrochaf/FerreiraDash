import { describe, expect, it } from "vitest";
import { chaveNome, separarArquivos, tipoPeloCaminho } from "./enviar-pasta";

describe("tipoPeloCaminho", () => {
  it.each([
    ["MARIA/PROCURAÇÃO ASSINADA.pdf", "PROCURACAO"],
    ["MARIA/HIPOSSUFICIENCIA ASS.pdf", "DECLARACAO_HIPOSSUFICIENCIA"],
    ["MARIA/CONTRATO.pdf", "CONTRATO_HONORARIOS"],
    ["MARIA/Contrato de trabalho.pdf", "CONTRATO_TRABALHO"],
    ["MARIA/CTPS digital.pdf", "CTPS"],
    ["MARIA/COMP END.pdf", "COMPROVANTE_ENDERECO"],
    ["MARIA/comprovante de endereço.jpg", "COMPROVANTE_ENDERECO"],
    ["MARIA/COMP PIX 2.pdf", "COMPROVANTE"],
    ["MARIA/CNH.jpeg", "RG_CNH"],
    ["MARIA/RG frente_verso.jpg", "RG_CNH"],
    ["MARIA/EXTRATO FGTS.pdf", "EXTRATO_FGTS"],
    ["MARIA/cartão de ponto 03.pdf", "CARTAO_PONTO"],
    ["MARIA/ACÓRDÃO.pdf", "DECISAO"],
    ["MARIA/ACORDO.pdf", "ACORDO_ATA"],
    ["MARIA/INICIAL.pdf", "PETICAO"],
    ["MARIA/conversa com a chefe.pdf", "PRINTS"],
    ["MARIA/WhatsApp Ptt 2026-11-29.ogg", "PRINTS"],
  ])("%s", (caminho, tipo) => expect(tipoPeloCaminho(caminho)).toBe(tipo));

  it("sem pista no nome usa a subpasta, mas não a pasta do cliente", () => {
    expect(tipoPeloCaminho("MARIA/HOLERITES/IMG_001.jpg")).toBe("HOLERITE");
    expect(tipoPeloCaminho("ACORDO MARIA/IMG_001.jpg")).toBe("OUTRO");
  });
  it("foto do WhatsApp pode ser qualquer coisa: a pessoa escolhe", () => {
    expect(tipoPeloCaminho("MARIA/WhatsApp Image 2026-11-20 at 11.24.03.jpeg")).toBe("OUTRO");
  });
});

describe("separarArquivos", () => {
  it("PDF, foto e áudio entram; Word, vídeo, vazio e PDF grande ficam de fora", () => {
    const f = (name: string, type: string, size = 10) => ({ name, type, size });
    const r = separarArquivos([
      f("a.pdf", "application/pdf"),
      f("b.HEIC", ""),
      f("c.jpg", "image/jpeg", 20 * 1024 * 1024),
      f("ptt.ogg", "video/ogg"),
      f("video.mp4", "video/mp4"),
      f("ficha.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
      f("grande.pdf", "application/pdf", 11 * 1024 * 1024),
      f("vazio.pdf", "application/pdf", 0),
      f("Thumbs.db", ""),
      f("~$ficha.docx", ""),
    ]);
    expect(r.entram.map((a) => a.name)).toEqual(["a.pdf", "b.HEIC", "c.jpg", "ptt.ogg"]);
    expect(r.fora.map((x) => [x.arquivo.name, x.motivo])).toEqual([
      ["video.mp4", "formato"],
      ["ficha.docx", "formato"],
      ["grande.pdf", "grande"],
      ["vazio.pdf", "vazio"],
    ]);
  });
});

describe("chaveNome", () => {
  it("foto e o PDF dela são o mesmo documento", () => {
    expect(chaveNome("CNH.JPG")).toBe(chaveNome("cnh.pdf"));
    expect(chaveNome("CNH-e.pdf.pdf")).toBe("cnh-e");
  });
});
