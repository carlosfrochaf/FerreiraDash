# Áreas do direito — plano de construção

> **Para quem executa:** use superpowers:executing-plans. Os passos usam caixas `- [ ]`.

**Objetivo:** o dono marca as áreas do escritório. A ficha, os tipos de documento e o Word seguem a área. O trabalhista fica como está, e as outras quatro áreas entram como demonstração.

**Arquitetura:**
- Um módulo puro, `src/lib/areas.ts`, define as áreas, os campos da ficha de cada área e os tipos de documento.
- O banco ganha `fichas.area` e uma tabela de configuração de uma linha só.
- A ficha trabalhista continua com o formulário atual. As outras áreas usam um formulário genérico montado a partir da definição da área e gravam os valores em `dados.areaDados`.

**Ferramentas:** Next.js 15, Prisma, zod, vitest e Supabase (banco do teste `flkcburgjogyzkkzjyzs`).

**Desenho:** `docs/superpowers/specs/2026-12-23-areas-do-direito-design.md`

## Regras gerais
- Trabalhar só em `G:/FerreiraDash`, branch `feat/login-por-pessoa`. Nunca mexer em `G:/FerreiraDash-principal` nem em origin/main.
- Fichas trabalhistas antigas não mudam: o padrão de `area` é `"TRABALHISTA"`.
- Nenhum campo de prazo ou de prescrição calculado pelo app. Nenhum campo de senha do gov.br.
- Família: o aviso no celular diz só `Ficha nova de <nome>`.
- Verificar no fim com `npx tsc --noEmit`, `npx vitest run` e `npx next build`.

## Pontos para o revisor
1. Ficha antiga sem `area` ou com `dados` sem `areaDados`: abre como trabalhista, sem erro.
2. Área desmarcada depois de criada a ficha: a ficha continua abrindo, salvando e saindo em Word.
3. A API de configuração recebe lista vazia ou área desconhecida: responde 400, e a configuração não muda.
4. Advogado ou secretária chamam a API de configuração: responde 403.
5. Salvamento automático numa ficha de outra área: os valores de `areaDados` persistem depois de sair e voltar.

---

### Tarefa 1: Módulo das áreas e tipos de documento novos

**Arquivos:**
- criar `src/lib/areas.ts` e `src/lib/areas.test.ts`;
- mudar `src/lib/documentos.ts`.

**O que produz:**
- `type Area = "TRABALHISTA" | "PREVIDENCIARIO" | "IMOBILIARIO" | "FAMILIA" | "CIVEL"`.
- `AREAS: { id: Area; rotulo: string; demonstracao: boolean }[]`, com os rótulos "Trabalhista", "Previdenciário", "Imobiliário", "Família e sucessões" e "Cível e consumidor". Só o trabalhista tem `demonstracao: false`.
- `ehArea(x: unknown): x is Area`.
- `type FichaDaArea = { campoCaso: { rotulo: string; opcoes: readonly string[] }; parteCliente: string; blocos: { titulo: string; campos: Campo[] }[] }`.
- `FICHAS: Record<Exclude<Area, "TRABALHISTA">, FichaDaArea>`.
  - `campoCaso`: no previdenciário, "Benefício pedido"; nas outras áreas, "Tipo de caso". As opções vêm da seção "Ficha" do desenho.
  - Os blocos seguem o desenho.
  - Cada chave de campo é única dentro da área.
  - A parte contrária vira um campo `parteContraria`, fora do previdenciário.
- `areaDaFicha(area: string | null | undefined): Area`: o que for desconhecido vira `"TRABALHISTA"`.
- `tiposDaCausaPara(areas: Area[]): TipoDoc[]`: os tipos comuns, mais os de cada área marcada, sem repetir.
- Em `documentos.ts`:
  - entram os tipos novos `CNIS`, `CARTA_INSS`, `PROCESSO_ADMINISTRATIVO`, `PPP`, `ATIVIDADE_RURAL`, `CADUNICO`, `CERTIDAO`, `UNIAO_ESTAVEL`, `CARNES_GUIAS`, `MATRICULA`, `CONTRATO`, `IPTU`, `PLANILHA_DEBITO`, `NOTIFICACAO`, `RECIBOS`, `PLANTA_MEMORIAL`, `FOTOS`, `ATA_CONDOMINIO`, `RENDA`, `GASTOS_FILHOS`, `DOCUMENTOS_BENS`, `PACTO_ANTENUPCIAL`, `NOTA_FISCAL`, `PROTOCOLOS`, `CONSULTA_SPC`, `BOLETIM_OCORRENCIA` e `ORCAMENTOS`, com rótulos em português;
  - `TODOS_OS_TIPOS` passa a incluir todos;
  - `TIPOS_DA_CAUSA` continua igual (é o trabalhista).
- `TIPOS_SO_TRABALHISTA = ["TRCT", "HOLERITE", "EXTRATO_FGTS", "CARTAO_PONTO", "CONTRATO_TRABALHO", "AVISO_PREVIO", "CAT"]`.

- [ ] Testes (escrever primeiro e ver falhar):
  - `tiposDaCausaPara(["TRABALHISTA"])` é igual a `TIPOS_DA_CAUSA`;
  - `tiposDaCausaPara(["PREVIDENCIARIO"])` contém `"CNIS"` e `"PROCURACAO"` e não contém `"TRCT"`;
  - `tiposDaCausaPara(["PREVIDENCIARIO","CIVEL"])` não tem repetidos;
  - `areaDaFicha(null)`, `areaDaFicha("X")` e `areaDaFicha("FAMILIA")` dão, nessa ordem, `"TRABALHISTA"`, `"TRABALHISTA"` e `"FAMILIA"`;
  - em cada área de `FICHAS`, as chaves são únicas e nenhuma chave ou rótulo contém "senha" nem "prazo";
  - todo `TipoDoc` tem rótulo (`rotuloTipo(t) !== t`).
- [ ] Implementar e rodar `npx vitest run src/lib/areas.test.ts src/lib/documentos.test.ts`. Resultado esperado: tudo passa.
- [ ] Commit: `feat: areas do direito e tipos de documento por area`.

### Tarefa 2: Banco e configuração

**Arquivos:**
- mudar `prisma/schema.prisma`;
- criar `prisma/migrations/20261223000000_areas/migration.sql`;
- criar `src/lib/configuracao.ts`.

**O que produz:**
- `Ficha.area String @default("TRABALHISTA")`;
- `model ConfiguracaoEscritorio { id Int @id @default(1); areas String[] @default(["TRABALHISTA"]); @@map("configuracao_escritorio") }`;
- os valores novos no enum `TipoDocumento`;
- `areasDoEscritorio(): Promise<Area[]>`: sem linha, ou com lista vazia ou inválida, devolve `["TRABALHISTA"]`;
- `salvarAreas(areas: Area[]): Promise<Area[]>`, com upsert na linha `id = 1`.

- [ ] Escrever o SQL: `ALTER TYPE "TipoDocumento" ADD VALUE IF NOT EXISTS '...'` para cada tipo, `ALTER TABLE "fichas" ADD COLUMN "area" TEXT NOT NULL DEFAULT 'TRABALHISTA'` e `CREATE TABLE "configuracao_escritorio" (...)`.
- [ ] Rodar `npx prisma generate` e `npx tsc --noEmit`, que devem ficar limpos.
- [ ] Aplicar a migração **só** no banco do teste (`flkcburgjogyzkkzjyzs`) e registrar em `_prisma_migrations` como as anteriores.
- [ ] Commit: `feat: area da ficha e configuracao do escritorio no banco`.

### Tarefa 3: Tela "Meu escritório"

**Arquivos:**
- criar `src/app/api/configuracao/route.ts`, `src/app/meu-escritorio/page.tsx`, `src/app/meu-escritorio/areas-form.tsx` e `src/lib/configuracao.test.ts`;
- mudar `src/components/layout/menu.ts` e `src/lib/perfis.ts`, se `podeVerTela` precisar da rota.

**O que usa:** `Area`, `AREAS`, `ehArea`, `areasDoEscritorio` e `salvarAreas`.

**O que produz:** `areasSchema = z.array(z.string()).min(1).refine(todas são Area)`, exportado de `configuracao.ts`. O `PUT /api/configuracao` recebe `{ areas }` e é só do DONO (`exigirPerfilApi`).

- [ ] Testes do `areasSchema`:
  - `[]` falha;
  - `["X"]` falha;
  - `["TRABALHISTA","FAMILIA"]` passa;
  - itens repetidos são removidos.
- [ ] Rota PUT: perfil diferente de DONO responde 403; corpo inválido responde 400 e não grava nada.
- [ ] Página só do DONO:
  - uma caixa por área de `AREAS`, com "demonstração" ao lado das áreas de demonstração;
  - o botão Salvar fica desligado com nenhuma área marcada;
  - o aviso "Modelos de partida: peça a um advogado da área para revisar antes de usar com clientes.".
- [ ] Item "Meu escritório" no menu Ajustes, com o ícone `Building2`, visível só para o DONO.
- [ ] Commit: `feat: tela meu escritorio com as areas`.

### Tarefa 4: Nova ficha com área

**Arquivos:**
- mudar `src/app/api/fichas/route.ts`, `src/components/fichas/fichas-do-cliente.tsx`, `src/app/clientes/[id]/page.tsx` (passa `areas`) e `src/lib/fichas-servico.ts`, que passa a ter `area: Area` em `FichaSerializada` via `areaDaFicha`;
- mudar `src/lib/zapsign-servico.ts:119`.

- [ ] POST `/api/fichas`:
  - aceita `area` opcional;
  - sem área, usa a primeira das áreas do escritório;
  - área fora das marcadas responde 400 com "Esta área não está ativa no escritório.".
- [ ] `FichasDoCliente`:
  - recebe a prop `areas: Area[]`;
  - com uma área, cria a ficha direto;
  - com mais de uma, o botão "Nova ficha" abre botões com os rótulos das áreas;
  - na lista de fichas, mostra o rótulo da área quando não for trabalhista.
- [ ] ZapSign: com o trabalhista marcado, nada muda. Sem ele, a ficha é criada com `area` igual à primeira área marcada e o preenchimento pelo contrato é pulado.
- [ ] Commit: `feat: nova ficha escolhe a area`.

### Tarefa 5: Formulário, envio e Word das outras áreas

**Arquivos:**
- mudar `src/lib/ficha.ts` (o schema e `podeEnviarFicha`), `src/lib/ficha.test.ts`, `src/components/fichas/ficha-form.tsx`, `src/lib/ficha-word.ts`, `src/lib/ficha-word.test.ts` e `src/app/api/fichas/[id]/route.ts`.

**O que usa:** `FICHAS`, `areaDaFicha` e `FichaSerializada.area`.

- [ ] `fichaDadosSchema` ganha `areaDados: z.record(z.string().max(60), z.union([z.string().max(20000), z.boolean(), z.null()])).optional()`.
- [ ] `podeEnviarFicha(f: { empresa; advogadoChave; area? })`: com campo vazio, a mensagem é "Informe a empresa." no trabalhista, "Escolha o benefício." no previdenciário e "Escolha o tipo de caso." nas demais áreas.
- [ ] Testes:
  - `podeEnviarFicha` com cada uma das três mensagens;
  - `fichaDadosSchema` mantém `areaDados: { tipoImovel: "Casa", acordo: true }`;
  - `secoesDaFicha` de uma ficha `CIVEL` traz o bloco "O que aconteceu" com o valor preenchido e não traz "Contrato de trabalho";
  - `secoesDaFicha` de uma ficha trabalhista continua igual (os testes atuais passam).
- [ ] Formulário com `ficha.area !== "TRABALHISTA"`:
  - **Seção 0:** igual à de hoje.
  - **Seção 1:** "Dados do(a) cliente" mais `FICHAS[area].parteCliente`.
  - **Seção 2:** "Caso". O campo `campoCaso` fica ligado ao estado `empresa` e é obrigatório.
  - **Depois:** os blocos da área, com `Grade` ligada a `dados.areaDados`, e depois o relato.
  - **Fica de fora:** CNPJ, conversa, áudio, a lista de documentos trazidos e as teses.
  - **Cabeçalho:** o título mostra "Ficha de atendimento · <rótulo da área>".
- [ ] `secoesDaFicha` faz o mesmo nas outras áreas: atendimento, cliente, caso, blocos da área e relato.
- [ ] Na rota PATCH, o aviso da família tem o corpo `Ficha nova de ${nome}`; nas outras áreas, nada muda.
- [ ] Commit: `feat: ficha e word das outras areas`.

### Tarefa 6: Documentos por área

**Arquivos:**
- mudar `src/components/documentos/documentos-cliente.tsx`, `editar-documento.tsx` e `enviar-pasta.tsx`, e a página que monta esses componentes, que passa `areas`.

- [ ] Trocar `TIPOS_DA_CAUSA` por `tiposDaCausaPara(areas)` nas três listas de escolha. Um documento que já tem um tipo fora da lista continua aparecendo no editar, como opção atual.
- [ ] Em `enviar-pasta.tsx`, a verificação "é da causa" passa a usar `!TIPOS_PESSOAIS.includes(tipo)`.
- [ ] Commit: `feat: tipos de documento seguem as areas do escritorio`.

### Tarefa 7: Verificar, revisar e publicar
- [ ] Rodar `npx tsc --noEmit`, `npx vitest run` e `npx next build`, que devem ficar limpos.
- [ ] Fazer uma revisão de todo o branch com um revisor novo.
- [ ] Fazer push de `feat/login-por-pessoa` e esperar a Vercel ficar Ready.
- [ ] No navegador do teste:
  - marcar o previdenciário e o cível;
  - criar uma ficha previdenciária, preencher, sair e voltar;
  - baixar o Word;
  - ver o CNIS na lista de tipos.
