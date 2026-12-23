// Regras dos documentos dos clientes. Puro (roda no navegador e no servidor).

export type TipoDoc =
  | "RG_CNH"
  | "CPF"
  | "COMPROVANTE_ENDERECO"
  | "CTPS"
  | "PROCURACAO"
  | "CONTRATO_HONORARIOS"
  | "DECLARACAO_HIPOSSUFICIENCIA"
  | "PETICAO"
  | "DECISAO"
  | "ACORDO_ATA"
  | "ALVARA"
  | "COMPROVANTE"
  | "TRCT"
  | "HOLERITE"
  | "EXTRATO_FGTS"
  | "CARTAO_PONTO"
  | "CONTRATO_TRABALHO"
  | "AVISO_PREVIO"
  | "ATESTADO"
  | "CAT"
  | "PRINTS"
  | "CNIS"
  | "CARTA_INSS"
  | "PROCESSO_ADMINISTRATIVO"
  | "PPP"
  | "ATIVIDADE_RURAL"
  | "CADUNICO"
  | "CERTIDAO"
  | "UNIAO_ESTAVEL"
  | "CARNES_GUIAS"
  | "MATRICULA"
  | "CONTRATO"
  | "IPTU"
  | "PLANILHA_DEBITO"
  | "NOTIFICACAO"
  | "RECIBOS"
  | "PLANTA_MEMORIAL"
  | "FOTOS"
  | "ATA_CONDOMINIO"
  | "RENDA"
  | "GASTOS_FILHOS"
  | "DOCUMENTOS_BENS"
  | "PACTO_ANTENUPCIAL"
  | "NOTA_FISCAL"
  | "PROTOCOLOS"
  | "CONSULTA_SPC"
  | "BOLETIM_OCORRENCIA"
  | "ORCAMENTOS"
  | "OUTRO";

const ROTULOS: Record<TipoDoc, string> = {
  RG_CNH: "RG / CNH",
  CPF: "CPF",
  COMPROVANTE_ENDERECO: "Comprovante de endereço",
  CTPS: "CTPS",
  PROCURACAO: "Procuração",
  CONTRATO_HONORARIOS: "Contrato de honorários",
  DECLARACAO_HIPOSSUFICIENCIA: "Declaração de hipossuficiência",
  PETICAO: "Petição",
  DECISAO: "Decisão / Sentença",
  ACORDO_ATA: "Acordo / Ata",
  ALVARA: "Alvará",
  COMPROVANTE: "Comprovante",
  TRCT: "TRCT",
  HOLERITE: "Holerite",
  EXTRATO_FGTS: "Extrato do FGTS",
  CARTAO_PONTO: "Cartão de ponto",
  CONTRATO_TRABALHO: "Contrato de trabalho",
  AVISO_PREVIO: "Aviso prévio",
  ATESTADO: "Atestado / laudo",
  CAT: "CAT",
  PRINTS: "Prints / mensagens",
  CNIS: "CNIS",
  CARTA_INSS: "Carta do INSS",
  PROCESSO_ADMINISTRATIVO: "Processo administrativo",
  PPP: "PPP",
  ATIVIDADE_RURAL: "Prova de atividade rural",
  CADUNICO: "CadÚnico",
  CERTIDAO: "Certidão",
  UNIAO_ESTAVEL: "Prova de união estável",
  CARNES_GUIAS: "Carnês e guias",
  MATRICULA: "Matrícula do imóvel",
  CONTRATO: "Contrato",
  IPTU: "IPTU",
  PLANILHA_DEBITO: "Planilha do débito",
  NOTIFICACAO: "Notificação",
  RECIBOS: "Recibos",
  PLANTA_MEMORIAL: "Planta e memorial",
  FOTOS: "Fotos",
  ATA_CONDOMINIO: "Ata de condomínio",
  RENDA: "Comprovante de renda",
  GASTOS_FILHOS: "Gastos dos filhos",
  DOCUMENTOS_BENS: "Documentos dos bens",
  PACTO_ANTENUPCIAL: "Pacto antenupcial",
  NOTA_FISCAL: "Nota fiscal",
  PROTOCOLOS: "Protocolos",
  CONSULTA_SPC: "Consulta SPC/Serasa",
  BOLETIM_OCORRENCIA: "Boletim de ocorrência",
  ORCAMENTOS: "Orçamentos",
  OUTRO: "Outro",
};

export const TIPOS_PESSOAIS: TipoDoc[] = ["RG_CNH", "CPF", "COMPROVANTE_ENDERECO", "CTPS"];
export const TIPOS_DA_CAUSA: TipoDoc[] = ["PROCURACAO", "CONTRATO_HONORARIOS", "DECLARACAO_HIPOSSUFICIENCIA", "PETICAO", "DECISAO", "ACORDO_ATA", "ALVARA", "COMPROVANTE", "TRCT", "HOLERITE", "EXTRATO_FGTS", "CARTAO_PONTO", "CONTRATO_TRABALHO", "AVISO_PREVIO", "ATESTADO", "CAT", "PRINTS"];
/** Tipos das outras áreas do direito (ver `areas.ts`). */
export const TIPOS_DAS_AREAS: TipoDoc[] = ["CNIS", "CARTA_INSS", "PROCESSO_ADMINISTRATIVO", "PPP", "ATIVIDADE_RURAL", "CADUNICO", "CERTIDAO", "UNIAO_ESTAVEL", "CARNES_GUIAS", "MATRICULA", "CONTRATO", "IPTU", "PLANILHA_DEBITO", "NOTIFICACAO", "RECIBOS", "PLANTA_MEMORIAL", "FOTOS", "ATA_CONDOMINIO", "RENDA", "GASTOS_FILHOS", "DOCUMENTOS_BENS", "PACTO_ANTENUPCIAL", "NOTA_FISCAL", "PROTOCOLOS", "CONSULTA_SPC", "BOLETIM_OCORRENCIA", "ORCAMENTOS"];
export const TODOS_OS_TIPOS: TipoDoc[] = [...TIPOS_PESSOAIS, ...TIPOS_DA_CAUSA, ...TIPOS_DAS_AREAS, "OUTRO"];
/** Tipos que só fazem sentido no trabalhista. */
export const TIPOS_SO_TRABALHISTA: TipoDoc[] = ["TRCT", "HOLERITE", "EXTRATO_FGTS", "CARTAO_PONTO", "CONTRATO_TRABALHO", "AVISO_PREVIO", "CAT"];

// CPF não é foto: é o número digitado no cadastro (conferido à parte).
const PESSOAIS_OBRIGATORIOS: TipoDoc[] = ["RG_CNH", "COMPROVANTE_ENDERECO"];
const DA_CAUSA_OBRIGATORIOS: TipoDoc[] = ["PROCURACAO", "CONTRATO_HONORARIOS", "DECLARACAO_HIPOSSUFICIENCIA"];

export function rotuloTipo(tipo: TipoDoc): string {
  return ROTULOS[tipo] ?? tipo;
}

const EXTENSAO = /\.(pdf|mp3)$/i;

/** Nome para mostrar na tela, sem ".pdf" ou ".mp3". */
export function nomeSemExtensao(nome: string): string {
  return nome.replace(EXTENSAO, "") || nome;
}

const NOMES: Partial<Record<TipoDoc, string>> = { RG_CNH: "Documento de identificação", PRINTS: "Print" };

function nomeBase(tipo: TipoDoc, ext: string): string {
  if (tipo === "PRINTS" && /mp3/i.test(ext)) return "Áudio";
  return NOMES[tipo] ?? ROTULOS[tipo].replace(" / ", " ou ").replace(/ ou (.)/, (_, c: string) => ` ou ${c.toLowerCase()}`);
}

/**
 * Nome do documento novo: o do tipo ("Holerite.pdf"), com número se já houver igual ("Holerite 2.pdf").
 * "Outro" não diz o que é: fica o nome do arquivo, a não ser que tenha sido colado.
 */
export function nomePeloTipo(tipo: TipoDoc, original: string, existentes: string[]): string {
  const ext = EXTENSAO.exec(original)?.[0].toLowerCase() ?? "";
  if (tipo === "OUTRO" && !/^colado-/i.test(original)) return original;
  const base = tipo === "OUTRO" ? "Documento" : nomeBase(tipo, ext);
  const usados = new Set(existentes.map((n) => nomeSemExtensao(n).toLowerCase()));
  let nome = base;
  for (let n = 2; usados.has(nome.toLowerCase()); n++) nome = `${base} ${n}`;
  return nome + ext;
}

/** O nome foi dado pelo app para este tipo (ninguém renomeou)? */
export function nomeEhDoTipo(tipo: TipoDoc, nome: string): boolean {
  const base = tipo === "OUTRO" ? "Documento" : nomeBase(tipo, EXTENSAO.exec(nome)?.[0] ?? "");
  const n = nomeSemExtensao(nome);
  return n === base || (n.startsWith(`${base} `) && /^\d+$/.test(n.slice(base.length + 1)));
}

/**
 * O que falta: fotos pessoais (em qualquer lugar), para cada causa procuração, contrato e declaração de
 * hipossuficiência dela, e o número do CPF no cadastro (`cpf`: true quando falta; só confere se for informado).
 */
export function documentosFaltando(
  docs: { tipo: string; recebimentoId: string | null }[],
  causas: { id: string }[],
  cpfDoCadastro?: string | null
): { pessoais: TipoDoc[]; porCausa: Record<string, TipoDoc[]>; cpf: boolean } {
  const tem = new Set(docs.map((d) => d.tipo));
  const pessoais = PESSOAIS_OBRIGATORIOS.filter((t) => !tem.has(t));
  const porCausa: Record<string, TipoDoc[]> = {};
  for (const c of causas) {
    const daCausa = new Set(docs.filter((d) => d.recebimentoId === c.id).map((d) => d.tipo));
    const falta = DA_CAUSA_OBRIGATORIOS.filter((t) => !daCausa.has(t));
    if (falta.length) porCausa[c.id] = falta;
  }
  return { pessoais, porCausa, cpf: cpfDoCadastro !== undefined && !cpfDoCadastro?.trim() };
}

export const TAMANHO_MAXIMO = 10 * 1024 * 1024;
// Foto vira PDF e áudio vira MP3 no navegador, antes de enviar.
const MIMES = ["application/pdf", "audio/mpeg"];

/** Mensagem de erro se o arquivo não puder ser enviado; null se estiver tudo certo. */
export function arquivoAceito(mime: string, tamanho: number): string | null {
  if (!MIMES.includes(mime)) return "Envie PDF, foto ou áudio.";
  if (tamanho <= 0) return "Arquivo vazio.";
  if (tamanho > TAMANHO_MAXIMO) return "Arquivo maior que 10 MB.";
  return null;
}
