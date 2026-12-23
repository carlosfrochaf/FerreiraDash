// Enviar uma pasta do computador para os documentos do cliente. Puro: lê nomes e separa o que entra.
import { ehAudio, ehMp3 } from "./audio-mp3";
import { TAMANHO_MAXIMO, type TipoDoc } from "./documentos";

const limpar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,5}$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// A ordem importa: o mais específico vem antes (ex.: "comp end" antes de "comprovante").
const REGRAS: [RegExp, TipoDoc][] = [
  [/procuracao|substabelecimento/, "PROCURACAO"],
  [/hipossuf|pobreza/, "DECLARACAO_HIPOSSUFICIENCIA"],
  [/ctps|carteira de trabalho/, "CTPS"],
  [/contrato.*\b(trabalho|experiencia)/, "CONTRATO_TRABALHO"],
  [/contrato/, "CONTRATO_HONORARIOS"],
  [/\btrct\b|rescisao|rescisorio/, "TRCT"],
  [/holerite|contra ?cheque|folha de pagamento|recibo de (pagamento|salario)/, "HOLERITE"],
  [/\bfgts\b/, "EXTRATO_FGTS"],
  [/cartao (de )?ponto|cartoes (de )?ponto|folha de ponto|\bponto\b/, "CARTAO_PONTO"],
  [/aviso previo/, "AVISO_PREVIO"],
  [/atestado|laudo/, "ATESTADO"],
  [/^cat\b|\bcat$/, "CAT"],
  [/endereco|residencia|\bcomp(rovante)? (de )?end\b|^end\b|\bcemig\b|\bcopasa\b|conta de (luz|agua)/, "COMPROVANTE_ENDERECO"],
  [/\brg\b|\bcnh\b|identidade|habilitacao/, "RG_CNH"],
  [/\bcpf\b/, "CPF"],
  [/alvara/, "ALVARA"],
  [/sentenca|decisao|acordao|despacho/, "DECISAO"],
  [/inicial|peticao|contestacao|impugnacao|contrarraz|recurso|embargos/, "PETICAO"],
  [/acordo|\bata\b/, "ACORDO_ATA"],
  [/conversa|\bprints?\b|screenshot|captura de tela/, "PRINTS"],
  [/comprovante|\bpix\b|\bpagto\b|pagamento|deposito/, "COMPROVANTE"],
];

const tipoDoTexto = (t: string) => REGRAS.find(([r]) => r.test(t))?.[1];

/** Tipo pelo nome do arquivo; sem pista no nome, pelas subpastas (a pasta escolhida não conta). */
export function tipoPeloCaminho(caminho: string): TipoDoc {
  const partes = caminho.split("/");
  const nome = partes[partes.length - 1];
  if (ehAudio({ name: nome, type: "" })) return "PRINTS"; // áudio é mensagem
  const pastas = partes.slice(1, -1).reverse();
  for (const p of [nome, ...pastas]) {
    const t = tipoDoTexto(limpar(p));
    if (t) return t;
  }
  return "OUTRO";
}

export type Motivo = "formato" | "grande" | "vazio";
export type Separados<F> = { entram: F[]; fora: { arquivo: F; motivo: Motivo }[] };
type ArquivoBase = { name: string; type: string; size: number };

const FOTO = /\.(jpe?g|png|webp|heic|heif|bmp|gif)$/i;

/** Entram PDF, foto (vira PDF) e áudio (vira MP3). Arquivos de sistema nem aparecem. */
export function separarArquivos<F extends ArquivoBase>(arquivos: F[]): Separados<F> {
  const out: Separados<F> = { entram: [], fora: [] };
  for (const a of arquivos) {
    if (a.name.startsWith(".") || a.name.startsWith("~$") || /^(thumbs\.db|desktop\.ini)$/i.test(a.name)) continue;
    const pdf = a.type === "application/pdf" || /\.pdf$/i.test(a.name);
    const foto = a.type.startsWith("image/") || FOTO.test(a.name);
    if (!pdf && !foto && !ehAudio(a)) out.fora.push({ arquivo: a, motivo: "formato" });
    else if (a.size <= 0) out.fora.push({ arquivo: a, motivo: "vazio" });
    else if ((pdf || ehMp3(a)) && a.size > TAMANHO_MAXIMO) out.fora.push({ arquivo: a, motivo: "grande" });
    else out.entram.push(a);
  }
  return out;
}

/** Nome sem extensão, para saber se o documento já está no cliente. */
export function chaveNome(nome: string): string {
  return nome.replace(/(\.(pdf|jpe?g|png|webp|heic|heif|bmp|gif|ogg|oga|opus|mp3|m4a|aac|wav))+$/i, "").trim().toLowerCase();
}
