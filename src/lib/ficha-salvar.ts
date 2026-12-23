// Salvamento automático da ficha: manda só o que mudou (nunca a ficha inteira), um pedido por vez,
// e guarda o que ainda não foi confirmado. Puro: não usa React nem o navegador.

import { fichaDadosSchema } from "./ficha";

type Obj = Record<string, unknown>;

export type EstadoFicha = { empresa: string; advogado: string; causa: string; cliente: Obj; dados: Obj };
export type MudancasFicha = { empresa?: string; advogado?: string; causa?: string; cliente?: Obj; dados?: Obj };

const ehObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function chavesMudadas(antes: Obj, depois: Obj): Obj {
  const out: Obj = {};
  for (const k of new Set([...Object.keys(antes), ...Object.keys(depois)]))
    if (!igual(antes[k], depois[k])) out[k] = depois[k] ?? null;
  return out;
}

/** Campo a campo, dentro de cada bloco. `null` quer dizer "apagar". */
export function diferencaDados(antes: Obj, depois: Obj): Obj {
  const out: Obj = {};
  for (const k of new Set([...Object.keys(antes), ...Object.keys(depois)])) {
    const a = antes[k];
    const d = depois[k];
    if (ehObj(a) || ehObj(d)) {
      const m = chavesMudadas(ehObj(a) ? a : {}, ehObj(d) ? d : {});
      if (Object.keys(m).length) out[k] = m;
    } else if (!igual(a, d)) out[k] = d ?? null;
  }
  return out;
}

function juntar(antes: Obj, m: Obj): Obj {
  const out = { ...antes };
  for (const [k, v] of Object.entries(m)) {
    if (v === null || v === undefined) delete out[k];
    else out[k] = v;
  }
  return out;
}

/** Aplica as mudanças sobre os dados que já existem, sem tocar nos outros campos. */
export function mesclarDados(antes: Obj, m: Obj): Obj {
  const out = { ...antes };
  for (const [k, v] of Object.entries(m)) {
    if (ehObj(v)) out[k] = juntar(ehObj(out[k]) ? (out[k] as Obj) : {}, v);
    else if (v === null || v === undefined) delete out[k];
    else out[k] = v;
  }
  return out;
}

export function diferenca(antes: EstadoFicha, depois: EstadoFicha): MudancasFicha {
  const out: MudancasFicha = {};
  for (const k of ["empresa", "advogado", "causa"] as const) if (antes[k] !== depois[k]) out[k] = depois[k];
  const cliente: Obj = {};
  for (const k of Object.keys(depois.cliente))
    if ((antes.cliente[k] ?? "") !== (depois.cliente[k] ?? "")) cliente[k] = depois.cliente[k] ?? "";
  if (Object.keys(cliente).length) out.cliente = cliente;
  const dados = diferencaDados(antes.dados, depois.dados);
  if (Object.keys(dados).length) out.dados = dados;
  return out;
}

export function aplicar(e: EstadoFicha, m: MudancasFicha): EstadoFicha {
  return {
    empresa: m.empresa ?? e.empresa,
    advogado: m.advogado ?? e.advogado,
    causa: m.causa ?? e.causa,
    cliente: { ...e.cliente, ...m.cliente },
    dados: m.dados ? mesclarDados(e.dados, m.dados) : e.dados,
  };
}

export const semMudancas = (m: MudancasFicha) => Object.keys(m).length === 0;

const REGRAS_CLIENTE: Record<string, [(v: string) => boolean, string]> = {
  nome: [(v) => !!v, "nome em branco"],
  cpf: [(v) => !v || v.replace(/\D/g, "").length === 11, "CPF incompleto"],
  email: [(v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "e-mail incompleto"],
  dataNascimento: [(v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "data de nascimento incompleta"],
};

const problemaDado = (v: Obj) => {
  const r = fichaDadosSchema.safeParse(v);
  return r.success ? "" : r.error.issues[0].code === "too_big" ? "texto longo demais" : "data inválida";
};

/** Campo pela metade ou inválido espera; o resto salva normalmente. */
export function separarInvalidos(m: MudancasFicha): { enviar: MudancasFicha; esperando: string[] } {
  const esperando = new Set<string>();
  const enviar: MudancasFicha = { ...m };
  if (m.cliente) {
    const cliente: Obj = {};
    for (const [k, v] of Object.entries(m.cliente)) {
      const r = REGRAS_CLIENTE[k];
      if (r && !r[0](String(v ?? "").trim())) esperando.add(r[1]);
      else cliente[k] = v;
    }
    if (Object.keys(cliente).length) enviar.cliente = cliente;
    else delete enviar.cliente;
  }
  if (m.dados) {
    const dados: Obj = {};
    for (const [k, v] of Object.entries(m.dados)) {
      if (ehObj(v)) {
        const bloco: Obj = {};
        for (const [c, x] of Object.entries(v)) {
          const p = x === null ? "" : problemaDado({ [k]: { [c]: x } });
          if (p) esperando.add(p);
          else bloco[c] = x;
        }
        if (Object.keys(bloco).length) dados[k] = bloco;
      } else {
        const p = v === null ? "" : problemaDado({ [k]: v });
        if (p) esperando.add(p);
        else dados[k] = v;
      }
    }
    if (Object.keys(dados).length) enviar.dados = dados;
    else delete enviar.dados;
  }
  return { enviar, esperando: [...esperando] };
}

/** Tira de `m` os campos que também aparecem em `outro`. */
function semOsCampos(m: MudancasFicha, outro: MudancasFicha): MudancasFicha {
  const out: MudancasFicha = {};
  for (const k of ["empresa", "advogado", "causa"] as const) if (m[k] !== undefined && outro[k] === undefined) out[k] = m[k];
  const cliente = Object.fromEntries(Object.entries(m.cliente ?? {}).filter(([k]) => !(k in (outro.cliente ?? {}))));
  if (Object.keys(cliente).length) out.cliente = cliente;
  const dados: Obj = {};
  for (const [k, v] of Object.entries(m.dados ?? {})) {
    const o = outro.dados?.[k];
    if (o === undefined) dados[k] = v;
    else if (ehObj(v) && ehObj(o)) {
      const b = Object.fromEntries(Object.entries(v).filter(([c]) => !(c in o)));
      if (Object.keys(b).length) dados[k] = b;
    }
  }
  if (Object.keys(dados).length) out.dados = dados;
  return out;
}

/** Corpo do PATCH /api/fichas/[id]. */
export function corpoDasMudancas(m: MudancasFicha): Obj {
  return {
    ...(m.empresa !== undefined && { empresa: m.empresa }),
    ...(m.advogado !== undefined && { advogadoChave: m.advogado || null }),
    ...(m.causa !== undefined && { recebimentoId: m.causa || null }),
    ...(m.cliente && { cliente: m.cliente }),
    ...(m.dados && { mudancas: m.dados }),
  };
}

export type Resposta = { ok: true } | { ok: false; erro: string; tentarDeNovo: boolean };
export type Situacao = { tipo: "parado" | "salvando" | "salvo" | "erro"; texto: string; tentarDeNovo?: boolean };
/** `antes`: o que estava salvo quando a pessoa digitou. */
export type Rascunho = { mudancas: MudancasFicha; antes: EstadoFicha; em: string };

type Opcoes = {
  enviar: (m: MudancasFicha, saindo: boolean) => Promise<Resposta>;
  /** Guarda no aparelho o que o servidor ainda não confirmou (null = tudo confirmado). */
  guardar: (r: Rascunho | null) => void;
  avisar: (s: Situacao) => void;
  agora?: () => Date;
};

export class SalvadorFicha {
  private base: EstadoFicha;
  private atual: EstadoFicha;
  private rodando: Promise<boolean> | null = null;
  /** Sobe a cada envio e a cada confirmação: quem busca do servidor sabe se a resposta já ficou velha. */
  versao = 0;
  private saindo: { texto: string; promessa: Promise<void> } | null = null;

  constructor(
    inicial: EstadoFicha,
    private o: Opcoes,
  ) {
    this.base = inicial;
    this.atual = inicial;
  }

  pendencias(): MudancasFicha {
    return diferenca(this.base, this.atual);
  }

  retrato() {
    return { base: this.base, atual: this.atual };
  }

  /** Reabriu a ficha: o que não tinha sido confirmado continua pendente. */
  restaurar(r: { base: EstadoFicha; atual: EstadoFicha }): EstadoFicha {
    this.base = r.base;
    this.atual = r.atual;
    return r.atual;
  }

  mudou(e: EstadoFicha) {
    this.atual = e;
    this.guardar();
  }

  /** Estado atual do servidor: vira a base, e o que a pessoa digitou aqui continua por cima. */
  receber(servidor: EstadoFicha, rascunho: Rascunho | null = null, atualizadaEm = ""): EstadoFicha {
    const daqui = this.pendencias();
    this.base = servidor;
    let e = servidor;
    if (rascunho) {
      // Mais velho que a última gravação (5 s de folga): só volta o campo que ninguém mudou depois.
      const novo = !atualizadaEm || Date.parse(rascunho.em) >= Date.parse(atualizadaEm) - 5000;
      e = aplicar(e, novo ? rascunho.mudancas : semOsCampos(rascunho.mudancas, diferenca(rascunho.antes, servidor)));
    }
    e = aplicar(e, daqui);
    this.atual = e;
    this.guardar();
    return e;
  }

  private ultimaFalhaDeRede = false;

  /** O último envio falhou por conexão ou servidor (não por dado inválido). */
  valeTentar() {
    return this.ultimaFalhaDeRede;
  }

  /** Espera os envios em andamento terminarem. */
  async esperar(): Promise<void> {
    await Promise.all([this.rodando, this.saindo?.promessa]);
  }

  /** Um pedido por vez; o que for digitado durante o envio vai no seguinte. */
  gravar(): Promise<boolean> {
    this.rodando ??= this.rodar().finally(() => (this.rodando = null));
    return this.rodando;
  }

  /** Saindo da tela: manda já, sem esperar a vez. */
  sair(): Promise<void> {
    const { enviar } = separarInvalidos(this.pendencias());
    if (semMudancas(enviar)) return this.rodando?.then(() => {}) ?? Promise.resolve();
    const texto = JSON.stringify(enviar);
    if (this.saindo?.texto === texto) return this.saindo.promessa;
    this.versao++;
    const promessa = this.o.enviar(enviar, true).then((r) => {
      if (r.ok) this.confirmar(enviar);
      if (this.saindo?.promessa === promessa) this.saindo = null;
    });
    this.saindo = { texto, promessa };
    return promessa;
  }

  private async rodar(): Promise<boolean> {
    for (;;) {
      const { enviar, esperando } = separarInvalidos(this.pendencias());
      if (semMudancas(enviar)) {
        this.ultimaFalhaDeRede = false;
        if (esperando.length) this.o.avisar({ tipo: "erro", texto: `Falta completar: ${esperando.join(", ")}` });
        else this.o.avisar({ tipo: "salvo", texto: "Salvo" });
        return !esperando.length;
      }
      this.o.avisar({ tipo: "salvando", texto: "Salvando…" });
      this.versao++;
      const r = await this.o.enviar(enviar, false);
      this.ultimaFalhaDeRede = !r.ok && r.tentarDeNovo;
      if (!r.ok) {
        this.o.avisar({ tipo: "erro", texto: `Não salvou: ${r.erro}`, tentarDeNovo: r.tentarDeNovo });
        return false;
      }
      this.confirmar(enviar);
    }
  }

  private confirmar(m: MudancasFicha) {
    this.versao++;
    this.base = aplicar(this.base, m);
    this.guardar();
  }

  private guardar() {
    const m = this.pendencias();
    this.o.guardar(semMudancas(m) ? null : { mudancas: m, antes: this.base, em: (this.o.agora?.() ?? new Date()).toISOString() });
  }
}
