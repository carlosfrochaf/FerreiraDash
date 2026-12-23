// Documento assinado no ZapSign → cliente, documentos, ficha e aviso. Só no servidor.
import { areasDoEscritorio } from "./configuracao";
import { TipoDocumento, type Prisma } from "@prisma/client";
import { completarCadastro, completarEmpresa, lerContratoPadrao } from "./contrato-padrao";
import { buscarCep, buscarCnpj } from "./consulta-publica";
import { chaveCliente } from "./clientes";
import { prisma } from "./prisma";
import { abrir } from "./cifra";
import { segredoSessao } from "./sessao";
import { TAMANHO_MAXIMO } from "./documentos";
import { apagarArquivo, enviarArquivo, storageConfigurado } from "./storage";
import { hojeSaoPaulo } from "./datas";
import { avisarUsuarios } from "./fichas-servico";
import { arquivosAssinados, chaveTelefone, detalharDocumento, escolherCliente, type ZapDocumento } from "./zapsign";

export const ID_ZAPSIGN = "zapsign";

/** Token e segredo do aviso, ou null se o escritório não conectou o ZapSign. */
export async function lerZapsign(): Promise<{ token: string; segredo: string } | null> {
  const i = await prisma.integracao.findUnique({ where: { id: ID_ZAPSIGN } });
  const chave = segredoSessao();
  if (!i || !chave) return null;
  try {
    return { token: abrir(i.tokenCifrado, chave), segredo: i.segredoAviso };
  } catch {
    console.error("[zapsign] não foi possível abrir o token (SESSION_SECRET mudou?)");
    return null;
  }
}

const digitos = (s: string | null) => (s ?? "").replace(/\D/g, "");

type Pessoa = NonNullable<ReturnType<typeof escolherCliente>>;
type ClienteBusca = { id: string; nome: string; cpf: string | null; telefone: string | null };

/** Cliente já cadastrado: CPF, depois telefone, depois o mesmo nome (sem acento/maiúscula). */
export function clienteExistente<T extends ClienteBusca>(todos: T[], p: Pessoa): T | null {
  return (
    (p.cpf && todos.find((c) => digitos(c.cpf) === p.cpf)) ||
    (p.telefone && todos.find((c) => chaveTelefone(c.telefone) === p.telefone)) ||
    todos.find((c) => chaveCliente(c.nome) === chaveCliente(p.nome)) ||
    null
  );
}

async function acharOuCriarCliente(p: Pessoa): Promise<{ id: string; nome: string; novo: boolean }> {
  const todos = await prisma.cliente.findMany({ select: { id: true, nome: true, cpf: true, telefone: true } });
  const achado = clienteExistente(todos, p);
  if (achado) {
    // Completa o que faltava no cadastro, sem sobrescrever.
    const atual = await prisma.cliente.findUniqueOrThrow({ where: { id: achado.id } });
    await prisma.cliente.update({
      where: { id: achado.id },
      data: {
        ...(!atual.cpf && p.cpf && { cpf: p.cpf }),
        ...(!atual.telefone && p.telefone && { telefone: p.telefone }),
        ...(!atual.email && p.email && { email: p.email }),
      },
    });
    return { id: achado.id, nome: achado.nome, novo: false };
  }
  const novo = await prisma.cliente.create({ data: { nome: p.nome, cpf: p.cpf, telefone: p.telefone, email: p.email } });
  return { id: novo.id, nome: novo.nome, novo: true };
}

async function baixarPdf(url: string): Promise<Blob | null> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  // Confere que é PDF de verdade e cabe no limite.
  if (buf.length === 0 || buf.length > TAMANHO_MAXIMO || buf.subarray(0, 5).toString("latin1") !== "%PDF-") return null;
  return new Blob([new Uint8Array(buf)], { type: "application/pdf" });
}

export type ResultadoAssinatura = { situacao: "ignorado" | "pronto"; motivo?: string; clienteId?: string; novos?: number };

/** Processa um documento do ZapSign. Seguro para repetir: o mesmo arquivo nunca entra duas vezes. */
export async function processarAssinatura(token: string, docToken: string): Promise<ResultadoAssinatura> {
  if (!storageConfigurado()) return { situacao: "ignorado", motivo: "documentos não configurados" };
  // Não confia no corpo do aviso: consulta o documento no ZapSign.
  const doc = await detalharDocumento(token, docToken);
  if (doc.status !== "signed") return { situacao: "ignorado", motivo: "ainda não assinado por todos" };
  const pessoa = escolherCliente(doc.signers ?? []);
  if (!pessoa) return { situacao: "ignorado", motivo: "sem signatário" };

  const arquivos = arquivosAssinados(doc);
  const ja = new Set(
    (await prisma.documento.findMany({ where: { origemExterna: { in: arquivos.map((a) => a.origem) } }, select: { origemExterna: true } })).map((d) => d.origemExterna),
  );
  const faltam = arquivos.filter((a) => !ja.has(a.origem));
  if (faltam.length === 0) return { situacao: "ignorado", motivo: "já recebido" };

  const cliente = await acharOuCriarCliente(pessoa);
  let novos = 0;
  for (const a of faltam) {
    const pdf = await baixarPdf(a.url);
    if (!pdf) {
      console.error("[zapsign] arquivo não baixou ou não é PDF", a.origem);
      continue;
    }
    const id = crypto.randomUUID();
    const nomeSeguro = a.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);
    const caminho = `clientes/${cliente.id}/${id}-${nomeSeguro}`;
    await enviarArquivo(caminho, pdf, "application/pdf");
    try {
      await prisma.documento.create({
        data: { id, clienteId: cliente.id, tipo: a.tipo as TipoDocumento, nome: a.nome, caminho, mime: "application/pdf", tamanho: pdf.size, origemExterna: a.origem },
      });
      novos++;
    } catch (e) {
      // Outro aviso igual chegou junto e já gravou: desfaz este arquivo.
      await apagarArquivo(caminho).catch(() => {});
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  if (novos === 0) return { situacao: "ignorado", motivo: "nenhum arquivo novo", clienteId: cliente.id };

  // Sem o trabalhista marcado, a ficha nasce vazia na primeira área do escritório.
  const areas = await areasDoEscritorio();
  const areaNova = areas.includes("TRABALHISTA") ? "TRABALHISTA" : areas[0];
  const rascunho =
    (await prisma.ficha.findFirst({ where: { clienteId: cliente.id, situacao: "RASCUNHO", area: areaNova }, select: { id: true } })) ??
    (await prisma.ficha.create({ data: { clienteId: cliente.id, area: areaNova, dados: { dataAtendimento: hojeSaoPaulo() } }, select: { id: true } }));

  // Lê o Contrato Padrão e completa cadastro e ficha (só o trabalhista tem esse modelo). Falhar aqui não atrapalha o resto.
  if (areaNova === "TRABALHISTA") await completarPeloContrato(doc, cliente.id, rascunho.id).catch((e) => console.error("[zapsign] leitura do contrato", e));

  await avisarUsuarios(
    { perfil: { in: ["DONO", "SECRETARIA"] } },
    {
      title: "Contrato assinado",
      body: `${cliente.nome}${cliente.novo ? " (cliente novo)" : ""}. Preencher a ficha.`,
      url: `/clientes/${cliente.id}/fichas/${rascunho.id}`,
      tag: "zapsign",
    },
  ).catch((err) => console.error("[zapsign] aviso", err));

  return { situacao: "pronto", clienteId: cliente.id, novos };
}

/** Lê nascimento, CPF, endereço, CEP, telefone, empresa e CNPJ do contrato assinado; só preenche o que está vazio. */
async function completarPeloContrato(doc: ZapDocumento, clienteId: string, fichaId: string) {
  const arquivo = arquivosAssinados(doc).find((a) => a.tipo === "CONTRATO_HONORARIOS");
  if (!arquivo) return;
  const pdf = await baixarPdf(arquivo.url);
  if (!pdf) return;
  const { extractText, getDocumentProxy } = await import("unpdf");
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(await pdf.arrayBuffer())), { mergePages: true });
  const d = lerContratoPadrao(text);
  if (Object.keys(d).length === 0) return;
  const [cep, achada] = await Promise.all([d.cep ? buscarCep(d.cep) : null, d.cnpj ? buscarCnpj(d.cnpj) : null]);

  const atual = await prisma.cliente.findUnique({
    where: { id: clienteId },
    select: { cpf: true, telefone: true, endereco: true, cep: true, cidadeUf: true, dataNascimento: true },
  });
  if (atual) {
    const novo = completarCadastro(atual, d, cep?.cidadeUf ?? null);
    if (Object.keys(novo).length) await prisma.cliente.update({ where: { id: clienteId }, data: novo });
  }
  if (!d.empresa && !d.cnpj) return;
  const ficha = await prisma.ficha.findUnique({ where: { id: fichaId }, select: { dados: true } });
  if (!ficha) return;
  const dados = (ficha.dados && typeof ficha.dados === "object" ? ficha.dados : {}) as Record<string, unknown>;
  const empresa = completarEmpresa(dados.empresa as Parameters<typeof completarEmpresa>[0], d, typeof achada === "object" ? achada : null);
  await prisma.ficha.update({ where: { id: fichaId }, data: { dados: { ...dados, empresa } as Prisma.InputJsonValue } });
}
