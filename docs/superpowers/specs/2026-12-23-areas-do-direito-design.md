# Áreas do direito no produto (1ª versão: previdenciário, imobiliário, família e cível)

## Por quê
O produto (app de teste, `feat/login-por-pessoa`) vai ser vendido a outros escritórios. Hoje ele só atende o trabalhista: a ficha, os tipos de documento e o aviso de "documentos faltando" estão fixos no código. Um escritório de outra área não tem onde anotar o caso dele. Ainda não há comprador em vista. O usuário pediu que a 1ª versão já tenha as outras áreas, não só o previdenciário: entram **previdenciário, imobiliário, família e sucessões, cível e consumidor**.

## Decisão do usuário (23/12)
O foco é o **trabalhista**, que é a área que o usuário conhece. As outras quatro áreas entram como **demonstração**. Servem para apresentar a outro escritório, que depois ajuda a moldar a área dele.
- Na tela "Meu escritório", essas áreas aparecem com a marca "demonstração".
- O formulário, os documentos e o Word delas funcionam, mas sem capricho extra.
- Não terão lista de documentos trazidos; essa lista fica só no trabalhista.
- A assinatura eletrônica dentro do app fica para um projeto depois deste. Ela usará o serviço de assinatura mais barato que tenha validade jurídica, sem depender do ZapSign.

## Objetivos
- O dono escolhe, numa tela **"Meu escritório"**, as áreas que o escritório atende: trabalhista, previdenciário, imobiliário, família e sucessões, cível e consumidor.
- **Nova ficha:** com mais de uma área marcada, o app pergunta a área. Com uma só, abre direto nela.
- A ficha de cada área tem os campos do modelo de partida da skill `direito-brasileiro`.
- Na hora de enviar documento, a lista de tipos mostra os da área.
- A ficha de cada área sai em Word como a trabalhista.

## Fora desta versão (e o motivo)
- **Criminal, tributário, empresarial e administrativo:** ficam para depois, porque a skill ainda não cobre essas áreas.
- **O escritório editar os campos da ficha:** dá muito mais trabalho. Os modelos são fixos e foram feitos a partir da skill.
- **Nome, cor e logo na tela:** continuam nas variáveis da Vercel, definidas na instalação. Levar isso para a tela mexe no app inteiro (o ícone e o título são gerados na publicação).
- **Tipos de honorário:** o financeiro continua em "% do escritório". O tipo de honorário vira um projeto à parte.
- **Nomes nas telas comuns** ("reclamada" em audiências e causas): ficam como estão. A ficha previdenciária usa "segurado" e "INSS".
- **Preencher a ficha pela conversa do WhatsApp ou pelo ZapSign:** só no trabalhista.

## O que não pode acontecer
- Fichas trabalhistas que já existem mudarem ou perderem dados.
- O app calcular prazo ou dizer que um direito prescreveu (regra 3 da skill).
- Pedir a senha do gov.br do cliente.
- Mudanças no app do escritório (`G:/FerreiraDash-principal`, origin/main).

## Como fica
### Banco (migração nova no teste)
- `Ficha.area`, texto, padrão `"TRABALHISTA"`. As fichas antigas ficam trabalhistas.
- A tabela `configuracoes` recebe uma linha por escritório com `areas` (lista de textos), padrão `["TRABALHISTA"]`. Ou uma linha chave/valor, o que for mais simples.

### Regras (código puro e testado)
- `src/lib/areas.ts`:
  - `Area = "TRABALHISTA" | "PREVIDENCIARIO" | "IMOBILIARIO" | "FAMILIA" | "CIVEL"`;
  - rótulos;
  - os tipos de documento de cada área;
  - a definição da ficha de cada área não trabalhista (blocos e campos, no mesmo formato `Campo` de `ficha-campos.ts`).
- **Ficha previdenciária**, em blocos:
  - **Benefício:** benefício pedido, com as opções da skill (aposentadoria por idade, tempo, especial ou rural; incapacidade temporária; incapacidade permanente; BPC/LOAS idoso; BPC/LOAS deficiência; pensão por morte; salário-maternidade; auxílio-acidente; revisão; outro).
  - **Pedido no INSS:** já pediu?; número do benefício (NB); data do pedido; resultado; motivo da negativa.
  - **Contribuição:** como contribuiu (empregado, autônomo, MEI, rural, facultativo); última contribuição; tempo sem carteira; trabalho com agente nocivo.
  - **Saúde** (incapacidade e BPC deficiência): doença/CID; data em que parou de trabalhar; perícias feitas.
  - **BPC:** quem mora na casa e a renda de cada um; está no CadÚnico?
  - **Pensão por morte:** nome do falecido; data do óbito; dependentes.
  - **Outras informações:** texto livre.
  - Os blocos aparecem todos, e o advogado preenche o que se aplica. Esconder blocos conforme o benefício fica para depois.
- **Ficha imobiliária:**
  - **Caso:** tipo de caso (despejo, cobrança de aluguel, revisional, renovatória, usucapião judicial, usucapião em cartório, compra e venda, atraso na obra, distrato, adjudicação compulsória, regularização, condomínio, posse, outro); situação do cliente (dono, inquilino, comprador, possuidor, outro); parte contrária.
  - **Imóvel:** endereço; matrícula; cartório; inscrição do IPTU.
  - **Locação:** valor; vencimento; início; fim; garantia; meses em atraso.
  - **Posse:** desde quando; como começou; quem morou antes; benfeitorias; vizinhos que confirmam.
  - **Compra:** preço; quanto já pagou; data prometida.
  - **Outras informações.**
- **Ficha de família e sucessões:**
  - **Caso:** tipo de caso (divórcio, união estável, guarda e convivência, alimentos, paternidade, inventário em cartório, inventário judicial, testamento, curatela, outro); parte contrária; há acordo?
  - **Casamento ou união:** data; regime de bens.
  - **Filhos:** nomes e idades; com quem moram; gastos dos filhos.
  - **Renda e bens:** renda do cliente; renda da outra parte; bens; dívidas.
  - **Inventário:** nome do falecido; data do óbito; herdeiros; tem testamento?; bens deixados.
  - **Outras informações.**
  - **Cuidado (segredo de justiça):** os avisos no celular desta área não mostram o tipo de caso, só "Ficha nova de <nome>".
- **Ficha de cível e consumidor:**
  - **Caso:** tipo de caso (negativação indevida, cobrança, banco, plano de saúde, voo, golpe, contrato, dano moral, trânsito, outro); parte contrária (réu ou fornecedor).
  - **O que aconteceu:** data; relato do fato; valor do prejuízo.
  - **Tentativas:** tentou resolver?; protocolos; está negativado?
  - **Pedido:** o que quer (devolução, conserto, indenização, outro).
  - **Outras informações.**
- **Tipos de documento novos** (somam aos de hoje):
  - CNIS;
  - carta do INSS (concessão ou indeferimento);
  - processo administrativo;
  - laudos e exames (já existe "Atestado / laudo", que é reaproveitado);
  - PPP;
  - prova de atividade rural;
  - CadÚnico;
  - certidão (óbito, casamento, nascimento);
  - prova de união estável;
  - carnês e guias.
  - **Imobiliário:** matrícula; contrato de locação ou de compra e venda; IPTU; planilha do débito; notificação; recibos; planta e memorial; contas antigas; certidão (já listada); fotos; ata de condomínio.
  - **Família:** certidões (já listadas); comprovante de renda; gastos dos filhos; documentos dos bens; pacto antenupcial.
  - **Cível:** contrato (o mesmo do imobiliário); nota fiscal; protocolos; consulta SPC/Serasa; boletim de ocorrência; orçamentos.
  - **Comuns a todas as áreas:** RG/CNH, CPF, comprovante de endereço, procuração, contrato de honorários, declaração de hipossuficiência.
- **"Faltando" continua igual:** RG e comprovante de endereço por cliente; procuração, contrato e declaração por causa. Isso vale nas duas áreas.

### Telas
- **Menu Ajustes → "Meu escritório"**, só para o dono:
  - caixas para marcar trabalhista e previdenciário, com pelo menos uma marcada;
  - o aviso "Modelos de partida: peça a um advogado da área para revisar".
- **Cliente → Nova ficha:** se houver mais de uma área, abre a escolha entre "Trabalhista" e "Previdenciário". A ficha mostra a área no título.
- **Formulário da ficha:**
  - Trabalhista: continua exatamente como hoje.
  - Outra área: o formulário mostra os dados do cliente (os mesmos `CAMPOS_CLIENTE`) e os blocos da área, com o mesmo salvamento automático (`usarSalvarSozinho`), o mesmo advogado responsável e o mesmo vínculo com a causa.
- **Documentos do cliente:** a lista de tipos mostra os comuns, mais os das áreas que o escritório marcou.
- **Word:** a ficha de outra área sai com os mesmos cabeçalhos, os dados do cliente e os blocos da área.

### Quem pode o quê
- Os perfis continuam como hoje.
- "Meu escritório" é só do DONO, protegido na página e na API (`exigirPerfilApi`).

## Decisões do revisor (minhas, para conferir)
1. **Campo `empresa` nas outras áreas:** no previdenciário, guarda o benefício pedido; nas demais áreas, o tipo de caso. Para enviar ao advogado, é preciso ter preenchido esse campo. O título fica "nome × benefício" ou "nome × tipo de caso" e aparece na lista e no nome do Word. No aviso, isso vale exceto em família, que mostra só o nome.
2. **Partes que as fichas das outras áreas mantêm:**
   - data do atendimento;
   - advogado;
   - causa;
   - relato do cliente;
   - As teses ficam só no trabalhista.
3. **Tipos de documento:**
   - **Só do trabalhista:** TRCT, holerite, extrato do FGTS, cartão de ponto, contrato de trabalho, aviso prévio e CAT.
   - **Valem para todas as áreas:** RG/CNH, CPF, comprovante, CTPS, procuração, contrato de honorários, declaração, petição, decisão, acordo/ata, alvará, comprovante de pagamento, atestado/laudo, prints e outro.
   - **Banco:** os tipos novos entram no enum `TipoDocumento` por migração.
   - **Telas:** o filtro vale nas três telas (enviar, editar, enviar pasta). A API aceita qualquer tipo conhecido.
4. **ZapSign:** se o trabalhista estiver marcado, funciona como hoje. Se não estiver, a ficha é criada vazia na área marcada, ou na primeira delas, sem o preenchimento automático.
5. **Área desmarcada:** só some da escolha de "Nova ficha" e da lista de tipos ao enviar. As fichas e os documentos que já existem continuam abrindo, salvando e saindo em Word.
6. **Configuração:** fica numa tabela de uma linha só (`configuracao_escritorio`), porque cada escritório tem a sua instalação.

## Abordagens consideradas
1. **Modelos fixos por área, escolhidos na tela** (escolhida). É rápida e segura, e cada área nova é só uma lista.
2. **O escritório monta a própria ficha** (editor de campos). É mais flexível, mas é um projeto grande e fica fácil o cliente se perder. Fica para depois.
3. **Uma cópia do app por área.** É simples, mas não serve para escritório com mais de uma área.

## Deixado para quem constrói
- Onde guardar a área: guardar também dentro de `dados` ou só na coluna.
- O texto exato dos rótulos.
- O formato da escolha da área (janela ou dois botões).
- Como a lista de documentos recebe as áreas do escritório (servidor passa como propriedade).

## Verificação
- Testes de `areas.ts`: tipos por área, campos sem chave repetida, área padrão.
- Testes da API de configuração: só o dono altera, e pelo menos uma área fica marcada.
- `tsc`, `vitest` e `next build` limpos.
- Migração aplicada no banco do teste (`flkcburgjogyzkkzjyzs`) antes de publicar.
- No navegador do teste:
  - marcar o previdenciário;
  - criar uma ficha previdenciária, preencher, sair e voltar (os dados ficaram salvos);
  - baixar o Word;
  - enviar um CNIS.
