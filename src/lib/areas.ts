// Áreas do direito do produto. Puro (roda no navegador e no servidor).
// O trabalhista usa a ficha própria (`ficha.ts`/`ficha-campos.ts`); as outras áreas são modelos de
// demonstração tirados da skill `direito-brasileiro`, a revisar por um advogado da área.
import type { Campo } from "./ficha-campos";
import { TIPOS_DA_CAUSA, TIPOS_SO_TRABALHISTA, type TipoDoc } from "./documentos";

export type Area = "TRABALHISTA" | "PREVIDENCIARIO" | "IMOBILIARIO" | "FAMILIA" | "CIVEL";

export const AREAS: { id: Area; rotulo: string; demonstracao: boolean }[] = [
  { id: "TRABALHISTA", rotulo: "Trabalhista", demonstracao: false },
  { id: "PREVIDENCIARIO", rotulo: "Previdenciário", demonstracao: true },
  { id: "IMOBILIARIO", rotulo: "Imobiliário", demonstracao: true },
  { id: "FAMILIA", rotulo: "Família e sucessões", demonstracao: true },
  { id: "CIVEL", rotulo: "Cível e consumidor", demonstracao: true },
];

export function ehArea(x: unknown): x is Area {
  return typeof x === "string" && AREAS.some((a) => a.id === x);
}

/** Área gravada na ficha; o que não for conhecido é trabalhista (fichas antigas). */
export function areaDaFicha(area: string | null | undefined): Area {
  return ehArea(area) ? area : "TRABALHISTA";
}

export function rotuloArea(area: Area): string {
  return AREAS.find((a) => a.id === area)?.rotulo ?? area;
}

/** O que o aviso no celular pode dizer do caso. Família corre em segredo de justiça: nada. */
export function casoNoAviso(area: string | null | undefined, empresa: string | null | undefined): string | null {
  if (areaDaFicha(area) === "FAMILIA") return null;
  return empresa?.trim() || null;
}

export type FichaDaArea = {
  /** Guardado em `ficha.empresa`: é o título da ficha e é obrigatório para enviar ao advogado. */
  campoCaso: { rotulo: string; opcoes: readonly string[] };
  /** Como a área chama o cliente: "(segurado)", "(autor ou requerente)"... */
  parteCliente: string;
  blocos: { titulo: string; campos: Campo[] }[];
  tipos: TipoDoc[];
};

const SIM_NAO = "simnao" as const;
const OUTRAS: { titulo: string; campos: Campo[] } = {
  titulo: "Outras informações",
  campos: [{ k: "observacoes", rotulo: "Observações", tipo: "longo", largo: true }],
};

export const FICHAS: Record<Exclude<Area, "TRABALHISTA">, FichaDaArea> = {
  PREVIDENCIARIO: {
    campoCaso: {
      rotulo: "Benefício pedido",
      opcoes: [
        "Aposentadoria por idade",
        "Aposentadoria por tempo de contribuição",
        "Aposentadoria especial",
        "Aposentadoria rural",
        "Incapacidade temporária",
        "Incapacidade permanente",
        "BPC/LOAS idoso",
        "BPC/LOAS deficiência",
        "Pensão por morte",
        "Salário-maternidade",
        "Auxílio-acidente",
        "Revisão",
        "Outro",
      ],
    },
    parteCliente: "(segurado)",
    blocos: [
      {
        titulo: "Pedido no INSS",
        campos: [
          { k: "jaPediu", rotulo: "Já pediu no INSS?", tipo: SIM_NAO },
          { k: "nb", rotulo: "Número do benefício (NB)" },
          { k: "dataPedido", rotulo: "Data do pedido", tipo: "data" },
          { k: "resultado", rotulo: "Resultado", tipo: { opcoes: ["Em análise", "Concedido", "Negado", "Cessado"] } },
          { k: "motivoNegativa", rotulo: "Motivo da negativa", tipo: "longo", largo: true },
        ],
      },
      {
        titulo: "Contribuição",
        campos: [
          { k: "comoContribuiu", rotulo: "Contribuiu como", tipo: { opcoes: ["Empregado", "Autônomo", "MEI", "Rural", "Facultativo", "Outro"] } },
          { k: "ultimaContribuicao", rotulo: "Última contribuição", tipo: "data" },
          { k: "tempoSemCarteira", rotulo: "Tempo trabalhado sem carteira", largo: true },
          { k: "agenteNocivo", rotulo: "Trabalhou com agente nocivo (ruído, químico, calor)?", tipo: SIM_NAO },
        ],
      },
      {
        titulo: "Saúde",
        campos: [
          { k: "doenca", rotulo: "Doença / CID", largo: true },
          { k: "parouDeTrabalhar", rotulo: "Data em que parou de trabalhar", tipo: "data" },
          { k: "pericias", rotulo: "Perícias feitas", tipo: "longo", largo: true },
        ],
      },
      {
        titulo: "BPC (renda da família)",
        campos: [
          { k: "moradores", rotulo: "Quem mora na casa e a renda de cada um", tipo: "longo", largo: true },
          { k: "cadUnico", rotulo: "Está no CadÚnico?", tipo: SIM_NAO },
        ],
      },
      {
        titulo: "Pensão por morte",
        campos: [
          { k: "falecido", rotulo: "Nome do falecido" },
          { k: "dataObito", rotulo: "Data do óbito", tipo: "data" },
          { k: "dependentes", rotulo: "Dependentes", tipo: "longo", largo: true },
        ],
      },
      OUTRAS,
    ],
    tipos: ["CNIS", "CARTA_INSS", "PROCESSO_ADMINISTRATIVO", "PPP", "ATIVIDADE_RURAL", "CADUNICO", "CERTIDAO", "UNIAO_ESTAVEL", "CARNES_GUIAS"],
  },
  IMOBILIARIO: {
    campoCaso: {
      rotulo: "Tipo de caso",
      opcoes: [
        "Despejo",
        "Cobrança de aluguel",
        "Revisional de aluguel",
        "Renovatória",
        "Usucapião judicial",
        "Usucapião em cartório",
        "Compra e venda",
        "Atraso na obra",
        "Distrato",
        "Adjudicação compulsória",
        "Regularização",
        "Condomínio",
        "Posse",
        "Outro",
      ],
    },
    parteCliente: "(autor ou requerente)",
    blocos: [
      {
        titulo: "Caso",
        campos: [
          { k: "situacaoCliente", rotulo: "O cliente é", tipo: { opcoes: ["Dono", "Inquilino", "Comprador", "Possuidor", "Outro"] } },
          { k: "parteContraria", rotulo: "Parte contrária", largo: true },
        ],
      },
      {
        titulo: "Imóvel",
        campos: [
          { k: "enderecoImovel", rotulo: "Endereço do imóvel", largo: true },
          { k: "matricula", rotulo: "Matrícula" },
          { k: "cartorio", rotulo: "Cartório" },
          { k: "iptu", rotulo: "Inscrição do IPTU" },
        ],
      },
      {
        titulo: "Locação",
        campos: [
          { k: "valorAluguel", rotulo: "Valor do aluguel" },
          { k: "vencimento", rotulo: "Dia do vencimento" },
          { k: "inicioLocacao", rotulo: "Início", tipo: "data" },
          { k: "fimLocacao", rotulo: "Fim", tipo: "data" },
          { k: "garantia", rotulo: "Garantia", tipo: { opcoes: ["Fiador", "Caução", "Seguro-fiança", "Título de capitalização", "Nenhuma"] } },
          { k: "mesesAtraso", rotulo: "Meses em atraso" },
        ],
      },
      {
        titulo: "Posse",
        campos: [
          { k: "possoDesde", rotulo: "Mora ou usa desde" },
          { k: "comoComecou", rotulo: "Como começou", tipo: "longo", largo: true },
          { k: "quemMorouAntes", rotulo: "Quem morou antes" },
          { k: "benfeitorias", rotulo: "Benfeitorias feitas", tipo: "longo", largo: true },
          { k: "vizinhos", rotulo: "Vizinhos que confirmam", largo: true },
        ],
      },
      {
        titulo: "Compra",
        campos: [
          { k: "preco", rotulo: "Preço" },
          { k: "quantoPagou", rotulo: "Quanto já pagou" },
          { k: "dataPrometida", rotulo: "Data prometida", tipo: "data" },
        ],
      },
      OUTRAS,
    ],
    tipos: ["MATRICULA", "CONTRATO", "IPTU", "PLANILHA_DEBITO", "NOTIFICACAO", "RECIBOS", "PLANTA_MEMORIAL", "CERTIDAO", "FOTOS", "ATA_CONDOMINIO"],
  },
  FAMILIA: {
    campoCaso: {
      rotulo: "Tipo de caso",
      opcoes: [
        "Divórcio",
        "União estável",
        "Guarda e convivência",
        "Alimentos",
        "Paternidade",
        "Inventário em cartório",
        "Inventário judicial",
        "Testamento",
        "Curatela",
        "Outro",
      ],
    },
    parteCliente: "(requerente)",
    blocos: [
      {
        titulo: "Caso",
        campos: [
          { k: "parteContraria", rotulo: "Outra parte", largo: true },
          { k: "haAcordo", rotulo: "Há acordo entre as partes?", tipo: SIM_NAO },
        ],
      },
      {
        titulo: "Casamento ou união",
        campos: [
          { k: "dataUniao", rotulo: "Data do casamento ou do início da união", tipo: "data" },
          { k: "regimeBens", rotulo: "Regime de bens", tipo: { opcoes: ["Comunhão parcial", "Comunhão universal", "Separação total", "Participação final nos aquestos", "Não sabe"] } },
        ],
      },
      {
        titulo: "Filhos",
        campos: [
          { k: "filhos", rotulo: "Nomes e idades", tipo: "longo", largo: true },
          { k: "comQuemMoram", rotulo: "Com quem moram" },
          { k: "gastosFilhos", rotulo: "Gastos dos filhos por mês" },
        ],
      },
      {
        titulo: "Renda e bens",
        campos: [
          { k: "rendaCliente", rotulo: "Renda do cliente" },
          { k: "rendaOutraParte", rotulo: "Renda da outra parte" },
          { k: "bens", rotulo: "Bens", tipo: "longo", largo: true },
          { k: "dividas", rotulo: "Dívidas", tipo: "longo", largo: true },
        ],
      },
      {
        titulo: "Inventário",
        campos: [
          { k: "falecido", rotulo: "Nome do falecido" },
          { k: "dataObito", rotulo: "Data do óbito", tipo: "data" },
          { k: "herdeiros", rotulo: "Herdeiros", tipo: "longo", largo: true },
          { k: "temTestamento", rotulo: "Deixou testamento?", tipo: SIM_NAO },
          { k: "bensDeixados", rotulo: "Bens deixados", tipo: "longo", largo: true },
        ],
      },
      OUTRAS,
    ],
    tipos: ["CERTIDAO", "RENDA", "GASTOS_FILHOS", "DOCUMENTOS_BENS", "PACTO_ANTENUPCIAL"],
  },
  CIVEL: {
    campoCaso: {
      rotulo: "Tipo de caso",
      opcoes: ["Negativação indevida", "Cobrança", "Banco", "Plano de saúde", "Voo", "Golpe", "Contrato", "Dano moral", "Trânsito", "Outro"],
    },
    parteCliente: "(autor ou consumidor)",
    blocos: [
      {
        titulo: "Caso",
        campos: [{ k: "parteContraria", rotulo: "Parte contrária (réu ou fornecedor)", largo: true }],
      },
      {
        titulo: "O que aconteceu",
        campos: [
          { k: "dataFato", rotulo: "Quando aconteceu", tipo: "data" },
          { k: "fato", rotulo: "O que aconteceu", tipo: "longo", largo: true },
          { k: "prejuizo", rotulo: "Valor do prejuízo" },
        ],
      },
      {
        titulo: "Tentativas de resolver",
        campos: [
          { k: "tentouResolver", rotulo: "Tentou resolver?", tipo: SIM_NAO },
          { k: "protocolos", rotulo: "Protocolos", largo: true },
          { k: "negativado", rotulo: "Está negativado?", tipo: SIM_NAO },
        ],
      },
      {
        titulo: "Pedido",
        campos: [{ k: "querQue", rotulo: "O que o cliente quer", tipo: { opcoes: ["Devolução do dinheiro", "Conserto ou troca", "Indenização", "Limpar o nome", "Outro"] } }],
      },
      OUTRAS,
    ],
    tipos: ["CONTRATO", "NOTA_FISCAL", "PROTOCOLOS", "CONSULTA_SPC", "BOLETIM_OCORRENCIA", "ORCAMENTOS", "FOTOS", "RECIBOS"],
  },
};

/** Tipos de documento de causa para as áreas marcadas: os comuns, mais os de cada área, sem repetir. */
export function tiposDaCausaPara(areas: Area[]): TipoDoc[] {
  const comuns = TIPOS_DA_CAUSA.filter((t) => !TIPOS_SO_TRABALHISTA.includes(t));
  const lista: TipoDoc[] = areas.includes("TRABALHISTA") ? [...TIPOS_DA_CAUSA] : [...comuns];
  for (const a of areas) if (a !== "TRABALHISTA") for (const t of FICHAS[a].tipos) if (!lista.includes(t)) lista.push(t);
  return lista;
}
