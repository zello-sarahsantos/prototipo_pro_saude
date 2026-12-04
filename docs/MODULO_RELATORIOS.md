# Documentação Técnica — Módulo de Relatórios, Planilha Padronizada e Requerimentos ASSETRAN

> **Branch de trabalho:** `feature-modulo-pagamentos` (mesma branch do Módulo de Pagamento —
> ainda não foi criada uma branch dedicada para este módulo).
> **Escopo:** este documento cobre o Módulo de Relatórios (novo) e os ajustes na área da
> Associação (planilha de envio mensal e requerimentos em nome do beneficiário) — assuntos
> tratados na reunião de levantamento de requisitos com a GERDAB (ata:
> `Ata_Reuniao_Levantamento_Requisitos_Modulo_Relatorios_Pro_Saude.pdf`). Segue o mesmo padrão
> de documentação separada por assunto já usado em `docs/MODULO_PAGAMENTO.md` e
> `docs/PORTAL_SERVIDOR_NAVEGACAO_E_CADASTRO.md`.
> **Plano de referência:** `/Users/User/.claude/plans/ol-como-fa-o-para-atomic-sun.md` — plano
> completo aprovado pelo usuário, com a Parte 1 (ajustes já aprovados pela stakeholder) e a
> Parte 2 (Módulo de Relatórios, etapas R1-R9, ainda não iniciadas).

---

## 1. Contexto

Reunião de levantamento de requisitos com a GERDAB cobriu três frentes: um Módulo de Relatórios
novo (ainda não construído), a padronização da planilha mensal enviada pelas
associações/operadoras (já em desenvolvimento nesta sessão), e o fluxo de requerimentos que a
ASSETRAN pode preencher em nome de um beneficiário. Dois mockups em PNG (telas "Gerenciamento
ASSETRAN" e "Upload de Planilha") foram desenhados e aprovados pela stakeholder, com ressalvas
que geraram os dois ajustes documentados na seção 2.

**Decisão explícita de escopo, registrada no plano aprovado:** os casos especiais de
ressarcimentos/retroativos **não entram nesta rodada** — a própria ata registra que esse fluxo
"exige tratamento próprio" e será detalhado em reunião específica futura. Ver seção 4 para a
lista completa de exclusões de escopo do Módulo de Relatórios.

> **Atualização — ata 22/09/2026:** a "reunião específica futura" citada acima aconteceu — o
> Ressarcimento Retroativo entrou em escopo e foi implementado (seções 3.20 a 3.30, e o
> apontamento atualizado na seção 4). Este parágrafo é mantido como registro histórico da decisão
> original, não como o estado atual do escopo.

---

## 2. Ajustes aprovados — Planilha modelo e Requerimentos ASSETRAN

### 2.1 Planilha modelo: CPF do titular (não matrícula), conferência macro+detalhe, bloqueio até 100% válido

**Arquivo:** `src/routes/associacao.upload.tsx`; planilha `docs/modelo_envio_mensal_associacoes.xlsx`
(gerada por um script Python com `openpyxl`, não versionado no repositório — reproduzível a
partir das especificações desta seção).

**Motivação:** a stakeholder aprovou o mockup anterior com 3 ressalvas — (1) o campo de
identificação do titular deve pedir **CPF**, não matrícula, porque **associações não têm acesso
à matrícula do DETRAN**; (2) a conferência deve mostrar o **macro** (quantos registros já estão
válidos) como visão primária, detalhando **linha a linha só os registros com pendência** — não
a lista inteira; (3) o envio para a GERDAB só deve ser liberado quando **100% dos registros**
estiverem válidos.

- **`RegistroPlanilha.matricula` foi renomeado para `cpfTitular`** — é a chave de conferência
  junto com o CPF do beneficiário (já existente). A matrícula deixou de aparecer em qualquer
  ponto da tela ou da planilha.
- **Conferência em 2 camadas:** o bloco macro (4 cards: Total, Válidos, Com Atenção, Não
  Elegíveis) é a visão primária, com uma linha de resumo textual — sem travessão, para não
  soar "gerado por IA" (`"3 de 7 registros válidos. Corrija 4 linhas antes de enviar."`, em vez
  de `"3 de 7 registros válidos — 4 precisam de correção antes do envio."`). A tabela detalhada
  só lista os registros com `status !== "válido"` — quando não há nenhuma pendência, um estado
  vazio ("Nenhuma pendência — todos os registros já estão válidos") substitui a tabela.
- **`ValidationStatus` tem só 3 valores — `"não_cadastrado"` foi condensado em
  `"não_elegível"` (ajuste pontual pós-teste):** na primeira versão, "não_cadastrado" (CPF do
  titular/beneficiário não bate com nenhum registro) era uma categoria separada de
  "não_elegível" (vínculo fora das regras do Pró-Saúde, tipo pai/mãe/irmão). O usuário apontou
  que essa distinção não se sustenta na prática: **se o vínculo não é previsto pelo Pró-Saúde,
  a pessoa nem estaria cadastrada** — as duas causas levam ao mesmo resultado (a pessoa não é
  elegível ao ressarcimento), então foram unificadas em uma única categoria `"não_elegível"`.
- **`"atenção"` passou a significar dado incompleto, não mais "processo SEI ausente"**: o
  usuário definiu o critério explicitamente — CPF, vínculo, valor ou nome ausente, para um
  registro que a princípio bateria com o cadastro. O exemplo de mock foi ajustado (Ricardo
  Mendes com `beneficiario: ""`, motivo "Nome do beneficiário não informado") para refletir
  esse critério, em vez do exemplo antigo (SEI ausente).
- **Bloqueio de envio:** `podeEnviar = registrosComPendencia === 0`; o botão "Enviar para
  análise da GERDAB" fica `disabled` (com texto explicando o motivo) enquanto houver qualquer
  registro não-válido. `valorConsiderado` soma só os registros `"válido"`.
- **Planilha `.xlsx`:** 3 abas (Instruções, Beneficiários Cadastrados — referência, Envio
  Mensal — a aba preenchida pela associação), com a coluna "Matrícula do Servidor" renomeada
  para "CPF do Servidor (Titular)" nas 3 abas, dropdowns de validação (Associação, Parentesco/
  Vínculo, Operadora do Plano) e 2 linhas de exemplo marcadas para apagar antes do envio.
- **Painel lateral "Modelo de Planilha"** (tela de upload): lista as 11 colunas reais da aba
  "Envio Mensal" (antes mostrava só 7 + "outras 12 colunas", considerado vago pelo usuário).

**Ressalva registrada, não resolvida nesta rodada:** a própria ata (seção "Pontos em aberto")
deixa claro que "algumas entidades possuem CPF, enquanto outras podem trabalhar melhor com
matrícula" — a troca para CPF foi validada especificamente para a ASSETRAN. Se outra
associação/operadora precisar de um identificador diferente no futuro, isso exige uma decisão
própria, não deve ser generalizado a partir desta implementação.

**Testado manualmente no navegador:** conferência com 7 registros (3 válidos, 1 atenção, 3 não
elegíveis) — cards corretos, resumo textual correto (sem travessão), tabela mostrando só os 4
registros com pendência, botão de envio `disabled` com a mensagem explicativa. `tsc --noEmit` e
`npm run build` limpos (sem novos erros além dos 3 já pré-existentes e não relacionados).

### 2.2 Requerimentos ASSETRAN — linha inteira clicável, requerimentos visíveis lado a lado (sem modal)

**Arquivos:** `src/routes/associacao.gerenciamento.index.tsx`, `src/routes/associacao.gerenciamento.$id.tsx`.
(`src/components/ModalRequerimentosAssetran.tsx` foi criado numa primeira versão e **removido**
no ajuste pontual descrito abaixo — ver "Histórico".)

**Motivação (versão original, ainda válida para a lista principal):** a stakeholder aprovou o
mockup anterior (4 cards de requerimento sempre visíveis no topo da lista principal) com uma
ressalva: os 3 requerimentos recorrentes (Mudança de Plano, Inclusão de Dependente, Exclusão)
não devem competir visualmente com "Nova Inclusão de Beneficiário" — que continua sendo a única
ação sempre fixa na tela principal.

**Ajuste pontual pós-teste, pedido pelo usuário após ver o resultado:** ter que clicar só para
*ver* as opções de requerimento dificultava o uso — o modal (que exigia um clique extra para
revelar os 3 tipos) foi **removido por completo**. O modelo final:

- **Tabela de Gerenciamento** (`/associacao/gerenciamento`):
  - Coluna "Matrícula" → **"CPF"** (usa `servidoresList[].cpf`, campo novo).
  - Nova primeira coluna, **"Processo SEI"** (`servidoresList[].processoSEI`, campo novo) — em
    destaque à esquerda, para facilitar a busca visual (mesmo raciocínio da ata, seção 3.6:
    "Número do processo SEI em posição de destaque").
  - Nova coluna **"Requerimento (GERDAB)"** — mostra o status do requerimento mais recente do
    beneficiário (`requerimentos.filter(r => r.matricula === s.matricula)`, já existente em
    `mock-data.ts`) via `StatusBadge`, ou "Nenhum" quando não há nenhum. Distinta da coluna
    "Status" já existente, que é o status cadastral (ativo/pendente/inativo/alerta).
  - **A linha inteira agora navega** para a ficha de detalhe ao ser clicada (`onClick` no
    `<tr>`, via `useNavigate()`), não só o nome ou o link "Ver/Editar" — o nome do beneficiário
    voltou a ser texto simples (não é mais um botão que abre modal). O link "Ver/Editar" chama
    `e.stopPropagation()` para não disparar a navegação da linha duas vezes.
- **Ficha de detalhe** (`/associacao/gerenciamento/$id`): o botão único "Novo Requerimento"
  (que abria o modal) foi substituído por **3 links lado a lado, sempre visíveis**, com o rótulo
  completo pedido pelo usuário: "Requerimento de Mudança de Plano", "Requerimento de Inclusão de
  Dependente", "Requerimento de Exclusão de Dependente / Plano" — mesmos 3 destinos de sempre
  (`/servidor/requerimento/novo-plano`, `/servidor/requerimento/incluir-dependente`,
  `/servidor/requerimento/exclusao`), sem nenhuma tela nova.

**Histórico — por que o modal existiu e foi removido:** a primeira implementação (aprovada pela
stakeholder no mockup) usava um modal disparado ao clicar no nome do beneficiário, com um botão
único "Novo Requerimento" na ficha. Depois de testar, o usuário decidiu que esse clique extra
"dificulta" a visualização — por isso o modal foi removido e as 3 opções passaram a ficar
sempre visíveis, tanto que a navegação da lista para a ficha também mudou (linha inteira
clicável, não mais o nome) para não haver ambiguidade entre "abrir o menu de requerimentos" e
"ver a ficha".

**Nota técnica — bug pré-existente encontrado e corrigido durante o teste do modal (permanece
corrigido mesmo após a remoção do modal):** `associacao.gerenciamento.tsx` existia como arquivo
de rota próprio para `/associacao/gerenciamento`, o que faz o TanStack Router tratá-lo como
**rota-pai** de `associacao.gerenciamento.$id.tsx` (convenção de arquivo por ponto). Como o
componente da rota pai não renderizava `<Outlet />`, a ficha de detalhe **nunca aparecia** ao
clicar em "Ver/Editar" — a URL mudava, mas o conteúdo continuava sendo o da lista. Esse bug não
tinha relação com os ajustes desta sessão; só foi descoberto porque o teste dependia da
navegação para a ficha funcionar. **Corrigido** renomeando o arquivo para
`associacao.gerenciamento.index.tsx` (rota `/associacao/gerenciamento/`, com barra final) —
mesmo padrão já usado em `admin.servidores.index.tsx` + `admin.servidores.$id.tsx` (sem nenhum
arquivo `admin.servidores.tsx` de layout), que evita a nidificação pai-filho por completo.

**Testado manualmente no navegador:** clique em qualquer célula da linha (não só no nome ou em
"Ver/Editar") navega para a ficha de detalhe; "Ver/Editar" continua funcionando isoladamente,
sem navegação duplicada; a ficha de detalhe mostra os 3 requerimentos lado a lado, sem
necessidade de nenhum clique adicional para vê-los. `tsc --noEmit` e `npm run build` limpos.

### 2.3 Ajustes pontuais de acabamento — visual do botão e simplificação dos campos da planilha

**Arquivos:** `src/routes/associacao.gerenciamento.$id.tsx`, `src/routes/associacao.upload.tsx`.

- **Visual dos 3 links de requerimento** (seção 2.2): o usuário enviou um print de referência
  (botão azul sólido, `rounded-full`, ícone + rótulo, sombra leve) porque o visual anterior
  (borda fina, fundo transparente, `rounded-md`) "não agradou". Trocado para
  `bg-primary text-primary-foreground rounded-full shadow-card hover:bg-primary-light`, em uma
  linha `flex flex-wrap` (os botões ocupam só a largura do próprio texto, não mais colunas de
  grid de largura igual).
- **Lista de campos esperados na planilha, drasticamente simplificada:** o painel lateral da
  tela de Upload listava as 11 colunas completas do modelo `.xlsx` (seção 2.1) — o usuário
  apontou que isso é excesso de detalhe para o que o protótipo precisa comunicar agora. A lista
  foi reduzida a 5 campos essenciais: **Nome do Beneficiário, Titular, CPFs (Titular e
  Beneficiário), Valor, Vínculo**. O texto de apoio e a caixa de aviso amarela (regra de "só
  quem já está cadastrado") não mudaram — só a lista de campos no painel escuro.
- **Nota registrada para o futuro (pedido explícito do usuário, "já anote"):** um modelo
  `.xlsx` oficial, mais detalhado, será construído futuramente para documentar esse padrão com
  precisão — e a conferência da planilha passará a validar os campos **automaticamente via
  OCR**, em vez da simulação manual de hoje (`dadosSimulados` fixo no componente). Um aviso
  nesse sentido foi adicionado diretamente na tela (painel "Modelo de Planilha"), e fica
  registrado aqui como próximo passo: **a validação por OCR e o modelo `.xlsx` definitivo não
  foram implementados nesta rodada** — o modelo já entregue
  (`docs/modelo_envio_mensal_associacoes.xlsx`, seção 2.1) continua servindo de rascunho/base,
  mas não deve ser tratado como a versão final até essa etapa futura acontecer.
- **Efeito colateral, mesma sessão:** duas outras ocorrências de travessão em texto visível ao
  usuário, na mesma tela de Upload, foram reescritas sem travessão (a mensagem de estado vazio
  "Nenhuma pendência" e a nova nota sobre OCR) — mesmo motivo já apontado pelo usuário na
  seção 2.1 (frase "muito característica de IA"). Ocorrências em comentários de código e em
  texto que já existia antes desta sessão (ex: cabeçalho do modal "Editar dados", em
  `associacao.gerenciamento.$id.tsx`) não foram tocadas — fora do escopo pedido.

**Testado manualmente no navegador:** botão de requerimento com o visual novo (preenchido,
arredondado, sombra) igual ao print enviado; painel "Modelo de Planilha" mostrando só os 5
campos + o aviso sobre o modelo `.xlsx` futuro e a validação por OCR. `tsc --noEmit` e
`npm run build` limpos.

---

### 2.4 Nova Inclusão via `FlowInclusao`, cabeçalho do Gerenciamento, sino de notificação e pendências por aba

**Arquivos:** `src/routes/primeiro-acesso.tsx`, `src/routes/associacao.nova-inclusao.tsx`,
`src/components/NotificationBell.tsx`, `src/lib/notificacoes-associacao.ts` (novo),
`src/routes/associacao.gerenciamento.index.tsx`, `src/routes/associacao.gerenciamento.$id.tsx`.

- **Modal "Nova Inclusão de Beneficiário" replicando o Requerimento de Primeira Inclusão:** a
  tela `/associacao/nova-inclusao` tinha um formulário próprio, simplificado, com campos
  diferentes do requerimento padrão de primeira inclusão. O usuário pediu que os campos fossem
  exatamente os mesmos, tratando de forma diferente só a Operadora/Administradora (que vira uma
  Associação fixa: "Assetran"). Em vez de duplicar o formulário, `FlowInclusao` — o componente
  de 5 passos (Titular → Plano → Dependentes → Docs → Final) já usado em `/primeiro-acesso`, e
  que já tinha um prop `isAssociacao` preparado mas nunca usado em nenhum outro lugar do
  código — foi estendido com um novo prop `associacaoFixa?: string`:
  - No passo **Plano**, quando `associacaoFixa` é informado, os campos Operadora (dropdown) e
    Administradora somem e são substituídos por um único campo somente leitura
    ("Associação: Assetran") — a associação já É o vínculo do beneficiário, não faz sentido
    perguntar. A validação do passo foi ajustada para não exigir Operadora/Administradora nesse
    caso.
  - No passo **Docs**, o rótulo do upload principal foi renomeado para **"Requerimento de
    Inclusão Assinado (Titular)"** (nome exato pedido pelo usuário — é o requerimento físico já
    assinado pelo beneficiário e digitalizado pela associação) e continua obrigatório. A
    mensagem de dispensa de comprovantes pessoais, que antes só aparecia para
    `operadora === "ASSEFAZ / OUTRO CONVÊNIO"`, foi generalizada para também aparecer quando
    `associacaoFixa` está definido — mesma lógica (a associação envia a comprovação
    coletivamente depois, o beneficiário não precisa anexar nada pessoalmente agora).
  - `associacao.nova-inclusao.tsx` foi reescrita como um wrapper fino:
    `<FlowInclusao isAssociacao associacaoFixa="Assetran" onCancel={...} onDone={...} />`, sem
    mais nenhum formulário próprio.
  - **Correção de segurança de dados encontrada durante a implementação:** `handleSubmit` de
    `FlowInclusao` chamava `saveTitularCadastro(...)` incondicionalmente. Isso nunca tinha sido
    um problema porque `FlowInclusao` só era usado em `/primeiro-acesso` (o próprio usuário
    logado se cadastrando). Ao reaproveitar o componente para a associação cadastrar **outra
    pessoa**, gravar sem essa proteção sobrescreveria o cadastro do usuário da associação
    logado com os dados do beneficiário sendo incluído — bug real que existiria a partir do
    momento em que o componente fosse reaproveitado. Corrigido com
    `if (!isAssociacao) saveTitularCadastro(...)`.
- **Botão "Nova Inclusão" reposicionado:** em `/associacao/gerenciamento`, o botão ficava do
  lado oposto do cabeçalho em relação ao título/subtítulo, dificultando a visualização. Movido
  para ficar logo abaixo do texto "Beneficiários vinculados à sua associação".
- **Sino de notificação:** `NotificationBell` (usado hoje só no Portal do Servidor, lendo
  `getNotificacoesPagamento()`) foi generalizado para aceitar um prop opcional `notificacoes` —
  quando informado, usa essa lista em vez de calcular a original (comportamento antigo
  preservado para quem não passa o prop). Criado `notificacoes-associacao.ts` com
  `getNotificacoesAssociacao(associacao)`, que deriva notificações a partir dos dados já
  existentes do módulo de Cadastro (`servidoresList`, `requerimentos`) — status de
  requerimentos e situações de cadastro "pendente"/"alerta" dos beneficiários vinculados àquela
  associação — sem inventar nenhum campo novo de mock. O sino aparece no canto superior direito
  do cabeçalho de `/associacao/gerenciamento`.
- **Indicativo de pendência nas abas "Dados", "Dependentes" e "Requerimentos"** (ficha do
  beneficiário, `/associacao/gerenciamento/$id`): um pequeno badge vermelho circular (componente
  `TabBadge`) aparece ao lado do nome de cada aba quando há algo pendente — calculado a partir
  dos mesmos dados mock já usados na tela (requerimentos com status "pendente"/"análise" para
  Dados/Requerimentos; dependentes com `.alerta` verdadeiro para Dependentes). Nenhum campo novo
  de mock foi criado — o indicativo é só uma leitura diferente do que já existia.
- **Inclusão de novo documento quando a GERDAB solicita:** a aba "Dados" passou a exibir um
  aviso ("GERDAB solicitou documentação complementar") quando há requerimento pendente, com um
  botão "Incluir documento" que expande e revela a mesma caixa de upload (`UploadBox`, já usada
  em outras telas de requerimento) mais os botões Cancelar/Enviar documento — simulado, sem
  persistência real (mesmo tratamento de outras ações mockadas do protótipo).

**Testado manualmente no navegador:** fluxo completo de `/associacao/nova-inclusao` do passo 1
ao envio, confirmando que o passo Plano mostra só "Associação: Assetran" (sem Operadora/
Administradora), o passo Docs mostra "Requerimento de Inclusão Assinado (Titular)" + a mensagem
de dispensa de comprovantes, e que o envio conclui com sucesso sem gravar em
`prosaude_titular_cadastro` (chave permaneceu `null` antes e depois do envio). Em
`/associacao/gerenciamento`: botão "Nova Inclusão" abaixo do subtítulo, sino mostrando contagem
2 e o dropdown com as mensagens corretas. Em `/associacao/gerenciamento/34567`: badges "1"
(Dados), "2" (Dependentes), "1" (Requerimentos) visíveis na barra de abas, e o botão "Incluir
documento" expandindo corretamente para a caixa de upload. `tsc --noEmit` (2 erros
pré-existentes, não relacionados — reduzido de 3 para 2 como efeito colateral da tipagem
explícita adicionada) e `npm run build` limpos.

---

### 2.5 Lado GERDAB — Histórico (linha do tempo) e Observações na ficha do servidor

**Arquivos:** `src/routes/admin.servidores.$id.tsx`, `src/routes/admin.servidores.index.tsx`,
`src/lib/prosaude-storage.ts`.

- **Contexto:** o usuário pediu, antes de avançar para a Parte 2, uma forma do Analista/Gerência
  GERDAB visualizar tudo o que mudou num servidor (o quê, quem, quando) e registrar anotações
  próprias — direcionadas ao servidor ou à associação — diretamente da própria tela, além de uma
  tela inicial mais visual, inspirada no padrão de conferência do SISPRO (print de referência
  enviado pelo usuário). Antes de tocar em código, foi publicado um mockup em HTML (aprovado
  pelo usuário) reproduzindo campo a campo os arquivos reais listados acima.
- **Aba "Histórico" — de tabela estática para linha do tempo derivada:** `admin.servidores.$id.tsx`
  já tinha uma aba "Histórico" (`TabHistorico`), mas era uma tabela com só 2 linhas fixas de
  mock, sem nenhuma relação com o resto dos dados do servidor. Virou uma timeline visual
  (pontos conectados, mais legível que tabela) que reúne, sem persistir nenhum campo novo:
  as mesmas 2 transições de status de exemplo + os requerimentos do servidor (`requerimentos`,
  filtrado por matrícula) + as pendências documentais dos dependentes (`dependentes[].alerta`) —
  mesmo padrão de "recalcular na hora, nunca persistir como campo novo" já usado em
  `getNotificacoesAssociacao` e nos badges de pendência da Área da Associação. Um aviso fixo no
  rodapé deixa explícito que **Histórico é só leitura** — diferente de Observações, nenhum
  evento pode ser editado ou apagado, porque é gerado automaticamente pelas próprias ações do
  sistema.
- **Aba "Observações" (nova):** anotação livre do analista/gerência, direcionada **ao servidor**
  ou **à associação** (esta segunda opção só aparece quando o servidor tem associação vinculada
  — `servidorAtual.associacao !== "—"`). Cada item mostra data, autor (nome + cargo, derivados
  de `getAdminRole()` — "Rebeca — Analista GERDAB" ou "Erandir — Gerência GERDAB", mesmos nomes
  já usados no rodapé do `AdminLayout`), o destino em uma tag colorida, e pode ser excluído a
  qualquer momento (ação manual — por isso vive numa aba separada do Histórico, que é imutável).
  Persistido em `localStorage` via 3 novas funções em `prosaude-storage.ts`
  (`loadObservacoesGerdab`/`addObservacaoGerdab`/`removeObservacaoGerdab`, tipo
  `ObservacaoGerdab`), seguindo exatamente o mesmo padrão já usado ali (chave registrada em
  `PROSAUDE_STORAGE_KEYS`, `JSON.parse` protegido por try/catch).
- **Contadores nas abas:** "Histórico" e "Observações" ganharam um badge numérico ao lado do
  nome (`TabCount`) — Histórico mostra o total de eventos da timeline; Observações mostra a
  quantidade de anotações daquele servidor (some quando é zero), mesmo espírito do indicativo de
  pendência já pedido para a Área da Associação, adaptado ao estilo de aba sublinhada (não
  chip/pílula) que este arquivo já usava.
- **`/admin/servidores` — filtros em chip:** os mesmos 3 filtros funcionais de sempre (Status,
  Associação, Plano) e a busca por nome/matrícula passaram de retângulo (`rounded-md`) para
  pílula (`rounded-full`), inspirados no padrão de chip do SISPRO — nenhuma lógica de filtro
  mudou. Foi adicionado 1 chip novo, "Só com pendência", que filtra direto para
  status `pendente`/`alerta` combinado com os demais filtros já ativos. A tabela em si (9
  colunas) não foi alterada — converter a lista inteira para cards expansíveis, como no mockup,
  ficou de fora desta rodada por ser uma mudança maior, sem necessidade demonstrada ainda.

**Testado manualmente no navegador:** em `/admin/servidores`, o chip "Só com pendência" filtra
corretamente para os 2 servidores com status pendente/alerta ("Exibindo 2 de 2 cadastrados"). Em
`/admin/servidores/12345678`: aba "Histórico" mostra "5" no badge e a timeline com as 5 entradas
esperadas (2 transições + 1 requerimento + 2 pendências de dependente); aba "Observações" — ciclo
completo testado: criar uma observação "Para o servidor" (badge passa a mostrar "1", autor
"Rebeca (Analista GERDAB)" e data de hoje aparecem corretos, valor confirmado também via
`localStorage.getItem('prosaude_observacoes_gerdab')`) e depois excluí-la (badge some, lista volta
ao estado vazio, chave removida do localStorage ao final do teste). `tsc --noEmit` (2 erros
pré-existentes, não relacionados, sem mudança) e `npm run build` limpos.

### 2.6 Ajustes pontuais sobre a 2.5 — Histórico mais simples, engrenagem "Ação", linha clicável e solicitação de documento

**Arquivos:** `src/routes/admin.servidores.$id.tsx`, `src/routes/admin.servidores.index.tsx`,
`src/lib/prosaude-storage.ts`.

- **Histórico visualmente mais simples:** a primeira versão (2.5) tinha, para cada mudança de
  status, um chip separado com "de" riscado em vermelho + seta + "para" em verde — o usuário
  achou confuso e enviou um print de outro sistema como referência (marcador circular vazado,
  linha pontilhada, "Realizado por **Nome**" na mesma linha da data, descrição em texto corrido
  logo abaixo, sem chip). A timeline foi refeita nesse padrão: a mudança de status agora vem
  **embutida na própria frase** (ex.: `Alterou o status do cadastro de "Aguardando Validação"
  para "Ativo".`), sem nenhum elemento vermelho/seta separado. `EventoHistorico` perdeu os
  campos `de`/`para`/`cargo` (o cargo do responsável deixou de aparecer, seguindo a referência,
  que só mostra o nome).
- **Engrenagem "Ação" na listagem:** o usuário gostou do botão com ícone de engrenagem + "Ação"
  do mockup do SISPRO (feito antes de qualquer código) e pediu para incorporar de verdade.
  Adicionado em `/admin/servidores`, ao lado de "Carga Inicial" (que passou a ser um botão
  secundário, com borda, para o botão de destaque ficar só no "Ação"): um menu suspenso
  (`AcaoMenu`) com 2 itens simulados — "Exportar lista (.xlsx)" e "Notificar pendentes" — mock,
  sem efeito real, mesmo tratamento de outras ações simuladas do protótipo. Fecha ao clicar fora,
  mesmo padrão já usado no `NotificationBell`.
- **Linha da tabela inteira clicável:** clicar em qualquer célula de uma linha em
  `/admin/servidores` agora navega para a ficha do servidor (`/admin/servidores/$id`), não só o
  link "Ver" (que continua existindo, com `stopPropagation` para não disparar navegação
  duplicada) — mesmo padrão já usado em `associacao.gerenciamento.index.tsx`.
- **Solicitação de documento dentro de Observações:** a aba ganhou um segundo "tipo" de registro,
  ao lado da observação em texto livre. Ao abrir "Nova observação", um seletor de tipo aparece
  primeiro (**Observação** vs. **Solicitar documento**); ao escolher "Solicitar documento", um
  campo obrigatório "Documento solicitado" aparece (ex.: "Declaração de Imposto de Renda do
  dependente"), com o texto livre virando um detalhe opcional (motivo/prazo). Continua podendo
  ser direcionado ao servidor ou à associação, igual à observação comum. Na listagem, uma
  solicitação de documento é visualmente distinta (ícone de alerta, cor de destaque) da
  observação em texto simples, para o analista/gerência identificar rapidamente o que é um
  pedido em aberto. Modelo de dados: `ObservacaoGerdab` ganhou `tipo: "observacao" |
  "solicitacao_documento"` e `documento?: string` em `prosaude-storage.ts`.

**Testado manualmente no navegador:** timeline do Histórico conferida visualmente — sem chip
vermelho/seta, marcador vazado + linha pontilhada, "Realizado por Nome" na mesma linha da data.
Botão "Ação" abrindo o menu com os 2 itens mock e fechando ao clicar fora. Clique em uma linha
da tabela (Carlos Pereira) navegando corretamente para `/admin/servidores/34567`. Ciclo completo
de "Solicitar documento": selecionado o tipo, preenchido "Comprovante de matrícula escolar",
salvo — item aparece destacado em âmbar com ícone de alerta ("Documento solicitado: Comprovante
de matrícula escolar"), badge da aba atualiza para "1"; observação removida ao final do teste
(chave do localStorage limpa). `tsc --noEmit` (2 erros pré-existentes, sem mudança) e
`npm run build` limpos.

### 2.7 Fechando o ciclo — onde o servidor/associação envia o documento pedido

**Arquivos:** `src/components/SolicitacaoDocumentoBanner.tsx` (novo), `src/routes/servidor.inicio.tsx`,
`src/routes/associacao.gerenciamento.$id.tsx`, `src/lib/prosaude-storage.ts`.

- **Contexto:** depois de criar a "Solicitação de documento" (2.6), faltava o outro lado — onde
  quem recebeu o pedido (servidor ou associação, conforme o `destino` escolhido pela GERDAB)
  consegue efetivamente enviar o documento. O campo `destino` já modelado decide isso sozinho:
  não é uma escolha nova, é usar o que já existia.
  - `destino: "servidor"` → aparece no **Portal do Servidor** (`/servidor/inicio`), como um
    banner logo abaixo da saudação, antes do card "Meu cadastro" — o servidor que não tem
    associação cuidando da comprovação por ele (`servidorAtual.associacao === "—"`) resolve
    diretamente ali.
  - `destino: "associacao"` → aparece na **Área da Associação**
    (`associacao.gerenciamento.$id.tsx`), na aba "Dados" da ficha do beneficiário — trocando o
    mock fixo que existia ali (2.4) por uma leitura de verdade das solicitações reais.
- **Componente único reaproveitado nos dois lados:** `SolicitacaoDocumentoBanner` (novo, em
  `src/components/`) — mesmo aviso "GERDAB solicitou documentação complementar" + `UploadBox` +
  botões Cancelar/Enviar documento, extraído para não duplicar a lógica entre os dois contextos.
- **Fechamento do ciclo:** `prosaude-storage.ts` ganhou `atendidaEm?: string` em
  `ObservacaoGerdab`, a função `marcarObservacaoAtendida(id)` (chamada ao clicar "Enviar
  documento" — mock, não guarda o arquivo em si, mas marca o pedido como resolvido) e
  `getSolicitacoesDocumentoPendentes(matricula, destino)` (helper único usado pelos dois lados
  para filtrar só as solicitações **não atendidas**). Assim que atendida, o banner some da tela
  de quem recebeu o pedido, e a aba "Observações" do lado GERDAB passa a mostrar o item em verde
  com "✓ Atendida em DD/MM/AAAA", sem removê-lo do histórico.

**Testado manualmente no navegador:** criada uma solicitação "Para o servidor" em
`/admin/servidores/12345678` → banner apareceu em `/servidor/inicio`, logo abaixo da saudação →
"Enviar documento" → banner sumiu → voltando à ficha GERDAB, a mesma observação aparece em verde
com "✓ Atendida em 31/08/2026". Testado também o caminho "Para a associação" (semeado via
`localStorage`, já que o servidor de exemplo usado na ficha GERDAB é fixo e não tem associação
vinculada — mesma simplificação de dado único já registrada em seções anteriores): banner
apareceu em `/associacao/gerenciamento/34567`, badge da aba "Dados" foi de 1 para 2, e ao enviar
o documento o banner sumiu e o badge voltou a 1. `tsc --noEmit` (2 erros pré-existentes, sem
mudança) e `npm run build` limpos.

### 2.8 Pendência documental unificada — regras de prazo/consequência do sistema + solicitação manual do analista

**Arquivos:** `src/lib/pendencias-documentais.ts` (novo), `src/lib/mock-data.ts`,
`src/components/SolicitacaoDocumentoBanner.tsx`, `src/routes/servidor.inicio.tsx`,
`src/routes/servidor.dependentes.tsx`, `src/routes/associacao.gerenciamento.$id.tsx`.

- **Contexto:** depois de fechar o ciclo da solicitação manual (2.7), o usuário observou que
  pendência documental nem sempre vem de uma ação do analista — boa parte é **gerada pelo
  próprio sistema** (ex.: comprovante de matrícula, IRPF de dependente), com **prazo** e
  **consequência** conhecidos de antemão, diferente do pedido manual (que não tem prazo
  mapeado e só fica em aberto até ser atendido). O usuário definiu as 3 decisões de modelo:
  1. Unificar os dois em um único conceito de pendência (`origem: "sistema" | "analista"`);
  2. Consequência é uma **regra fixa por tipo de documento**, não escolhida pelo analista;
  3. Prazo: se o tipo já tem regra de sistema mapeada, a data **não pode ser alterada
     manualmente**; se for um pedido do analista sem regra conhecida, **não há prazo** — a
     pendência só fica em aberto até ser resolvida (comportamento já implementado na 2.6/2.7,
     mantido sem mudança). A regra de prazo dos **comprovantes de despesa** do Módulo de
     Pagamento (`competencias-pendentes.ts`) é um conceito totalmente separado e não foi tocada.
- **`pendencias-documentais.ts` (novo):** define `TipoPendenciaDocumento` com as 4 regras
  mapeadas pelo usuário (tabela "Validade Documental, Prazos e Trava de Inativação Automática")
  + `"outro"` para pedidos manuais sem regra:
  - `comprovante_matricula` — janela por semestre (1º: 1/jan até o 2º dia útil de março; 2º:
    1/jul até o 2º dia útil de agosto), consequência `bloqueio_temporario_beneficio`.
  - `declaracao_irpf_enteado` — anual, até 31 de maio, mesma consequência.
  - `laudo_invalidez` — a cada 24 meses a partir do último laudo aceito; **mapeada, mas não
    demonstrada com dado mock** (nenhum dependente do protótipo tem `ultimoLaudoEm` cadastrado
    ainda) — `calcularPrazo` retorna `null` nesse caso, documentado como pendente de dado real.
  - `limite_idade` — gatilho é a idade (24 anos), não uma data de envio; consequência
    `inativacao_definitiva`. Mapeada na regra, mas a inativação automática de fato (mudar
    `status` do dependente sozinha) **não foi implementada** — fora de escopo desta rodada,
    fica só como regra documentada para quando fizer sentido automatizar.
  - `getPendenciasDocumentaisDoServidor(matricula, destino)` — função única que combina as duas
    fontes (pendências de sistema derivadas de `dependentes[].pendenciaTipo` + solicitações
    manuais de `ObservacaoGerdab`), sempre recalculada na hora, nunca persistida como campo
    novo. O **destino** de uma pendência de sistema segue a mesma regra já usada na solicitação
    manual: se o servidor tem associação, é ela quem resolve; senão, o próprio servidor.
  - `marcarPendenciaDocumentalAtendida` — atende pendência de qualquer origem: para "analista"
    reaproveita `marcarObservacaoAtendida` (já existia); para "sistema", usa um novo override em
    `localStorage` (`prosaude_pendencias_sistema_atendidas`, mesmo padrão de
    `valoresCadastradosBeneficiarios` — override sobre mock estático).
- **`mock-data.ts`:** `Dependente` ganhou `pendenciaTipo?: TipoPendenciaDocumento`. Os dois
  dependentes que já tinham `alerta` (Lucas Souza, Marcos Lima) ganharam
  `pendenciaTipo: "comprovante_matricula"` e `"declaracao_irpf_enteado"` respectivamente — o
  texto de `alerta` continua existindo, agora como detalhe complementar da pendência
  estruturada, não mais a única fonte de informação.
- **`SolicitacaoDocumentoBanner` (reescrito):** passa a receber `pendencia: PendenciaDocumental`
  em vez de `ObservacaoGerdab` — mostra o prazo (ou "Sem prazo definido"), destaca em vermelho
  quando **vencido**, e exibe o texto da consequência daquele tipo. Continua reaproveitado nos
  3 lugares: `/servidor/inicio`, `/servidor/dependentes` e a ficha do beneficiário na Área da
  Associação.
- **`servidor.dependentes.tsx`:** o botão "Enviar Comprovante" por dependente **já existia na
  tela, mas nunca tinha ação nenhuma** (nem `onClick`) — foi conectado para abrir o mesmo banner
  de pendência, agora com o prazo/consequência daquele dependente específico.

**Testado manualmente no navegador (com a data real da máquina, 31/08/2026):** as duas
pendências de exemplo já nasceram **vencidas** — a janela do 2º semestre do comprovante de
matrícula fechou em 04/08/2026 e o prazo do IRPF fechou em 31/05/2026 — então ambas apareceram
destacadas em vermelho (não em âmbar) tanto em `/servidor/inicio` quanto em
`/servidor/dependentes`, com a consequência de bloqueio temporário do benefício explicada.
Resolvida a pendência de Lucas Souza em ambas as telas (banner some, override gravado em
`prosaude_pendencias_sistema_atendidas`, confirmado e depois limpo do `localStorage`).
`tsc --noEmit` (2 erros pré-existentes, sem mudança) e `npm run build` limpos.

### 2.9 Tabela de Servidores — novas colunas, status Suspenso e situação financeira

**Arquivos:** `src/routes/admin.servidores.index.tsx`, `src/lib/mock-data.ts`,
`src/components/StatusBadge.tsx`, `src/styles.css`.

- **Contexto:** evolução pontual da tabela em `/admin/servidores` (não uma tela nova) — troca
  de colunas, novos campos e dois novos indicadores de status, preservando filtros, ações,
  paginação mock e o clique na linha inteira (já existente) para abrir a ficha.
- **Colunas, na ordem pedida:** Nº Processo SEI, Nome, CPF, Operadora, Associação, Dep., Valor
  Plano, Auxílio Previsto, Status, Último Reajuste, Telefone, E-mail, Ações. **Matrícula saiu da
  tabela visível** (não estava na lista de colunas pedida) — continua existindo nos dados e é
  usada internamente como chave de linha, parâmetro de navegação para a ficha e na busca, só não
  aparece mais como coluna. **"Plano" virou "Operadora"** — é o mesmo campo (`plano`, que já
  guardava nomes de operadora: Bradesco, SulAmérica, Amil, CASSI), só renomeado no cabeçalho e no
  filtro, sem duplicar dado.
- **Nº Processo SEI:** número + botão de copiar (ícone, com feedback visual — vira um check
  verde por 1,5s após copiar) via `navigator.clipboard.writeText`. O clique no botão usa
  `stopPropagation` para não disparar a navegação da linha (mesmo tratamento já usado no link
  "Ver").
- **CPF e Telefone:** exibidos já formatados a partir do mock (`123.456.789-00`,
  `(61) 98765-4321`) — os dados de exemplo já nascem mascarados, mesmo padrão de
  `servidorAtual` usado no resto do protótipo; não foi necessário aplicar máscara em tempo de
  render.
- **E-mail:** truncado visualmente (`truncate` + `max-width`), com o endereço completo
  disponível via `title` nativo do HTML (tooltip ao passar o mouse) — sem componente de tooltip
  novo, suficiente para o caso.
- **Status "Suspenso" (novo):** adicionado a `StatusKey` em `mock-data.ts`, com token de cor
  próprio (`--status-suspenso-bg`/`-fg`, tom violeta) em `styles.css`, e mapeado em
  `StatusBadge.tsx` — mesmo padrão visual dos demais badges, mas com cor que não colide com
  nenhum status existente (verde=aprovado/ativo, âmbar=pendente/alerta, vermelho=rejeitado,
  cinza=inativo, laranja=análise).
- **Situação financeira (Adimplente/Inadimplente) — modelagem avaliada antes de implementar,
  conforme pedido:** não virou um valor de `StatusKey`. É um campo próprio,
  `SituacaoFinanceira` (`"adimplente" | "inadimplente"`), independente do status cadastral — um
  servidor pode estar `ativo` (cadastral) e `inadimplente` (financeiro) ao mesmo tempo, exemplo
  citado explicitamente no pedido. Exibido como um segundo selo, menor e discreto
  (`SituacaoFinanceiraBadge`), empilhado abaixo do `StatusBadge` **dentro da mesma célula de
  Status** — nenhuma coluna nova foi criada. Omitido quando não se aplica (ex: cadastro ainda
  "Pendente de Validação").
- **Filtros:** busca por nome, CPF ou nº do processo SEI (busca por matrícula continua
  funcionando, só não é mais o texto do placeholder); filtro por Status (agora incluindo
  "Suspensos"); novo filtro por Situação financeira (Todas/Adimplente/Inadimplente); filtro por
  Associação (mantido); filtro por Operadora (mesmo filtro de antes, renomeado). Como Status
  cadastral e Situação financeira são campos independentes, as combinações pedidas ("Ativo +
  Adimplente", "Ativo + Inadimplente" etc.) já funcionam naturalmente selecionando os dois
  filtros ao mesmo tempo — não foi necessário um seletor de combinações dedicado.
- **Layout:** tabela com `min-w-[1500px]` dentro do container `overflow-x-auto` já existente,
  para não comprimir colunas nem reduzir fonte — a rolagem horizontal aparece quando a tela é
  mais estreita que isso. **Nome fica fixo (`sticky left-0`) e Ações fica fixo à direita
  (`sticky right-0`)** durante a rolagem, com uma borda sutil marcando a transição e o fundo
  acompanhando o hover da linha (`group-hover`), para não parecerem "grudados" sem contexto.
- **Dado de exemplo:** um novo servidor fictício (Eduardo Nascimento) foi acrescentado só para
  demonstrar o status "Suspenso" (combinado com "Inadimplente"); os demais já existentes
  ganharam CPF/telefone/e-mail/reajuste coerentes e alguns receberam situação financeira
  (adimplente ou inadimplente) para demonstrar a coexistência com o status cadastral.

**Testado manualmente no navegador (1400×900, para ver a tabela sem rolagem forçada):** todas as
13 colunas conferidas na ordem pedida; botão de copiar do processo SEI clicado (não navega para
a ficha, confirmado via URL inalterada); rolagem horizontal testada via `scrollLeft` — Nome e
Ações permanecem visíveis e fixos enquanto CPF/Operadora/Associação passam por baixo; badge de
Situação Financeira visível abaixo do StatusBadge para os servidores com o dado preenchido,
incluindo "Suspenso + Inadimplente" (Eduardo Nascimento); filtro combinado "Ativos" +
"Inadimplente" retornou exatamente 1 resultado (Maria Oliveira), confirmando que os dois campos
filtram de forma independente e combinável. `tsc --noEmit` (2 erros pré-existentes, sem mudança)
e `npm run build` limpos.

### 2.10 Simplificação da tabela de Servidores + nova aba "Documentação" na ficha

O usuário pediu para separar em dois pedidos bem distintos, a partir do feedback sobre a 2.9: a
tabela de servidores ficou "excessivamente carregada" depois de tantas colunas novas, e faltava
um lugar para consultar os documentos do titular e de cada dependente sem misturá-los.

**Arquivos:** `src/routes/admin.servidores.index.tsx`, `src/routes/admin.servidores.$id.tsx`,
`src/lib/mock-data.ts`, `src/routes/associacao.gerenciamento.index.tsx`.

#### Tabela de Servidores — simplificada de 13 para 8 colunas

- **Colunas finais:** Nº Processo SEI, Servidor, Operadora / Associação, Dep., Valor Plano,
  Auxílio Previsto, Situação, Ações. CPF, Telefone, E-mail e Último Reajuste **saíram da tabela**
  (continuam nos dados e na ficha detalhada) — a busca continua funcionando por nome, CPF e
  processo SEI mesmo sem essas colunas visíveis, sem nenhuma mudança na lógica de filtro.
- **Operadora e Associação consolidadas em uma única célula** (`OperadoraAssociacaoCell`), sem
  assumir uma relação que não existe no cadastro: quando as duas informações existem, a
  associação vem em destaque e a operadora como complemento (ex: Maria Oliveira — "Assefaz" +
  "SulAmérica"); quando só uma existe, mostra só essa (Carlos Pereira, ASSETRAN, aparece só
  "Assetran" — nenhuma operadora foi inventada). O campo `plano` de `ServidorListItem` virou
  `operadora?: string` (opcional), refletindo que nem todo cadastro tem essa informação —
  ajustado também em `associacao.gerenciamento.index.tsx` (único outro consumidor do campo, com
  fallback `"—"` quando ausente).
- **Situação** mais compacta: o selo de situação financeira deixou de ser uma segunda pílula
  (como na 2.9) e virou um texto simples colorido abaixo do `StatusBadge` — mesma informação,
  menos "badge" ocupando espaço.
- **Sem rolagem horizontal forçada:** removidos o `min-w` artificial e as colunas fixas
  (sticky) da 2.9, que não fazem mais sentido com só 8 colunas — a tabela cabe inteira em
  telas ≥ 1440px aproximadamente; em telas mais estreitas, o `overflow-x-auto` já existente
  continua servindo de rede de segurança.
- **Dado de exemplo ajustado:** Carlos Pereira (ASSETRAN) ficou sem operadora vinculada; Roberto
  Santos (ASSETRAN) manteve a operadora (CASSI), para demonstrar que a relação pode existir às
  vezes, não é regra fixa da associação.

#### Nova aba "Documentação" na ficha do servidor

- Adicionada entre "Requerimentos" e "Cálculo do Reembolso" na tira de abas de
  `admin.servidores.$id.tsx`.
- **Separação clara por beneficiário:** um bloco expansível (`BlocoDocumentosBeneficiario`) por
  pessoa — um para o Titular (aberto por padrão) e um para cada Dependente (fechado por padrão,
  mostrando nome, parentesco e a contagem de documentos no cabeçalho) — nunca uma lista única
  misturando documentos de pessoas diferentes do grupo familiar.
- **Cada documento** (`DocumentoRow`) mostra nome/tipo, data de envio e competência (quando
  aplicável), com as ações "Visualizar" (só quando o formato permite — reaproveita o componente
  `DocPreview` já existente, usado também na fila de requerimentos, dentro de um modal) e
  "Baixar" (mock — sem arquivo real por trás, dá um retorno visual rápido de "Baixado", mesmo
  espírito do botão de copiar da listagem de servidores).
- **Estado vazio:** quando um beneficiário não tem nenhum documento, mostra "Nenhum documento
  disponível para este beneficiário." em vez de uma lista em branco.
- **Novo modelo de dados** em `mock-data.ts`: `DocumentoBeneficiario` +
  `documentosServidor: DocumentoBeneficiario[]`, com `beneficiarioId: "titular" | <id do
  dependente>`. Dados de exemplo cobrem os cenários pedidos: titular com múltiplos documentos
  (incluindo um não visualizável, só "Baixar" — `.docx`), dependentes com documentos diferentes
  entre si, e um dependente (Marcos Lima) propositalmente sem nenhum documento.
- Nenhuma ação de exclusão ou alteração foi criada nessa aba — só consulta (visualizar/baixar),
  como pedido.

**Testado manualmente no navegador:** tabela de servidores conferida em 1600px (sem rolagem
horizontal) e 1300px (com rolagem, aceitável em tela mais estreita); célula
Operadora/Associação conferida nos 3 casos (só operadora, só associação, ambas); aba
"Documentação" navegada — bloco do Titular aberto por padrão com 4 documentos, "Termo de
Responsabilidade" mostrando só "Baixar" (sem "Visualizar"); "Visualizar" no RG abrindo o modal
com `DocPreview` corretamente; expandido o bloco de Marcos Lima confirmando a mensagem de estado
vazio. `tsc --noEmit` (2 erros pré-existentes, sem mudança) e `npm run build` limpos.

### 2.11 Integração Documentação ↔ Histórico — rastreabilidade de solicitações de documento

O usuário pediu para a aba "Documentação" mostrar não só os documentos já recebidos, mas também
os **pendentes** e o estado de suas solicitações — com uma distinção conceitual explícita entre
"pendência identificada" (o fato de faltar um documento, que pode ser detectado pelo sistema) e
"documento solicitado" (o pedido em si, automático ou manual), e integração completa com a aba
Histórico (toda solicitação vira um evento) sem nunca sobrescrever ocorrências anteriores.

**Arquivos:** `src/lib/pendencias-documentais.ts`, `src/lib/prosaude-storage.ts`,
`src/routes/admin.servidores.$id.tsx`.

- **`ObservacaoGerdab` ganhou `beneficiarioId`/`beneficiarioNome`** — antes uma "Solicitação de
  documento" só sabia o destino (servidor/associação), não **de quem** era o documento dentro do
  grupo familiar. Agora toda solicitação (manual ou automática) sabe se é do titular ou de qual
  dependente.
- **Notificação automática do sistema (`garantirSolicitacoesAutomaticas`):** ao abrir a aba
  Documentação, para cada pendência de sistema ainda em aberto (comprovante de matrícula, IRPF
  de enteado) que ainda não tenha nenhuma solicitação registrada, é criada uma solicitação com
  `autor: "Sistema"`, `cargo: "Automático"` — representando a notificação automática enviada ao
  responsável. Idempotente: não duplica em re-renders, nem recria se a pendência já foi
  atendida.
- **`getStatusDocumentosDoServidor`** (nova): agrupa todas as solicitações de um servidor por
  documento+beneficiário, sem nunca descartar ocorrências — expõe a solicitação **mais recente**
  (quem pediu, quando) e o **total de vezes** que aquele documento foi pedido, além do status
  atual (`aguardando_envio` ou `recebido`).
  - **Aba Documentação:** cada documento pendente aparece com o rótulo "Aguardando envio", a
    data/hora e autor da última solicitação (com "(automático)" quando foi o Sistema), a
    contagem "N solicitações realizadas" quando há mais de uma, e o botão **"Solicitar
    novamente"** — que reaproveita a mesma função `addObservacaoGerdab` já usada pela solicitação
    manual (nenhum fluxo paralelo), criando uma nova entrada em nome do analista logado
    (`getAdminRole()`), sem apagar as anteriores.
  - Quando o documento é enviado (via `SolicitacaoDocumentoBanner`, já existente no Portal do
    Servidor / Área da Associação), `marcarPendenciaDocumentalAtendida` agora também fecha a
    solicitação em aberto mais recente daquele documento+beneficiário — a aba Documentação passa
    a mostrar **"Recebido / Disponível"** com a data de recebimento, mantendo visível o total de
    solicitações já feitas (nada é removido do histórico).
- **Aba Observações** ganhou um seletor de **Beneficiário** (Titular ou cada Dependente) ao
  criar uma "Solicitação de documento" — antes só existia o seletor de destino
  (servidor/associação); a listagem de observações também passou a exibir o nome do
  beneficiário junto ao documento solicitado.
- **Aba Histórico** passou a incluir um evento para cada solicitação de documento já feita
  (`Solicitado {documento} para {beneficiário} — realizado por {autor}.`, com data e hora) —
  cada nova solicitação do mesmo documento gera uma linha nova, nenhuma sobrescreve a anterior.
  A contagem da aba (badge) passou a somar também essas solicitações.

**Testado manualmente no navegador:** aberta a aba Documentação de João da Silva — Lucas Souza e
Marcos Lima já apareceram com badge "1 pendente" assim que a notificação automática foi criada
(sem nenhuma ação manual); clicado "Solicitar novamente" em Lucas Souza — passou a mostrar "2
solicitações realizadas" e "Realizado por Rebeca"; conferido na aba Histórico que **as duas**
solicitações (a automática do Sistema e a manual da Rebeca) aparecem como eventos separados, sem
nenhuma sobrescrever a outra; resolvida a pendência de Lucas Souza via "Enviar Comprovante" em
`/servidor/dependentes` — ao voltar para a ficha GERDAB, o documento passou a mostrar "Recebido /
Disponível" com a data de recebimento, ainda exibindo "2 solicitações realizadas". Dados de teste
limpos do `localStorage` ao final. `tsc --noEmit` (2 erros pré-existentes, sem mudança) e
`npm run build` limpos.

### 2.12 Validação do documento enviado — Aprovar / Solicitar reenvio (com justificativa)

O usuário pediu para o documento **recebido** passar por uma validação, no mesmo espírito já
usado para requerimentos/comprovantes no Módulo de Pagamento: o analista/gerência abre o
documento e decide entre aprovar ou solicitar reenvio (em caso de falha na leitura), sempre com
justificativa nesse segundo caso — e que o servidor/associação também enxergue esse resultado.

**Arquivos:** `src/lib/prosaude-storage.ts`, `src/lib/pendencias-documentais.ts`,
`src/components/SolicitacaoDocumentoBanner.tsx`, `src/routes/admin.servidores.$id.tsx`,
`src/routes/servidor.inicio.tsx`, `src/routes/servidor.dependentes.tsx`,
`src/routes/associacao.gerenciamento.$id.tsx`.

- **`ObservacaoGerdab` ganhou o ciclo de análise:** `analiseStatus` (`"aguardando_analise" |
  "aprovado" | "reenvio_solicitado"`), `analisadoPor`, `analisadoCargo`, `analisadoEm` e
  `justificativaReenvio`. Ao marcar um documento como enviado (`marcarObservacaoAtendida`), ele
  entra automaticamente na fila de análise (`aguardando_analise`) — não fica "pronto" sozinho.
- **`DocumentoPendenteView` ganhou um terceiro estado** (`aguardando_envio` → `aguardando_analise`
  → `aprovado`), calculado a partir da solicitação mais recente do agrupamento documento+
  beneficiário — sem precisar de nenhum campo novo de "estado atual" guardado à parte.
- **`aprovarDocumento` / `solicitarReenvioDocumento`** (novas, em `pendencias-documentais.ts`):
  - Aprovar só marca `analiseStatus: "aprovado"` — fim do ciclo.
  - Solicitar reenvio marca o registro atual como `reenvio_solicitado` (com a justificativa,
    permanece intacto no Histórico) **e cria uma nova solicitação em aberto** com a mesma
    justificativa em `texto`/`detalhe` — reaproveita exatamente o mecanismo de "Solicitar
    novamente" já existente (nenhum fluxo paralelo), então o documento volta a aparecer como
    pendente para quem vai reenviar, agora com o motivo visível.
- **Aba Documentação (GERDAB):** documentos "Recebido" (rótulo da 2.11) viraram "Aguardando
  análise" — com o botão **"Analisar documento"**, que abre um modal reaproveitando `DocPreview`
  (mesmo componente da fila de requerimentos) com dois botões: **Aprovar** e **Solicitar
  reenvio** (este último revela um campo de justificativa obrigatório antes de confirmar).
  Documentos aprovados mostram "Aprovado em DD/MM, HH:mm · por Fulano", sem ação — fim do ciclo.
- **Portal do Servidor / Área da Associação** — novo componente `StatusDocumentoEnviadoCard`,
  exibido ao lado do banner de pendência já existente: mostra "Aguardando análise da GERDAB"
  logo após o envio, e "Aprovado ... pela GERDAB" quando aceito. Quando um reenvio é solicitado,
  este card some sozinho e o banner de pendência de sempre reaparece, agora com a justificativa
  do analista visível (reaproveitando o campo `detalhe` que já existia).
- **Histórico** ganhou um evento por decisão de análise — `"Aprovou o documento X de Y —
  realizado por Z."` ou `"Solicitou reenvio de X para Y (justificativa) — realizado por Z."` —
  além do evento original da solicitação (que continua intacto, nunca é substituído).

**Testado manualmente no navegador, ciclo completo:** Lucas Souza enviou o comprovante
("Aguardando análise" no lado GERDAB) → analista clicou "Analisar documento" → "Solicitar
reenvio" com justificativa ("Falha na leitura...") → documento voltou a "Aguardando envio" com
a justificativa visível, "2 solicitações realizadas"; do lado do servidor, o banner de pendência
reapareceu mostrando a mesma justificativa. Em seguida, Marcos Lima enviou seu documento →
GERDAB abriu "Analisar documento" → **Aprovar** → documento passou a "Aprovado em DD/MM, HH:mm ·
por Rebeca" sem ação disponível; do lado do servidor, o card mudou para "Aprovado ... pela
GERDAB" e o botão do card voltou ao normal ("Solicitar exclusão"). Badge de Histórico
incrementou a cada solicitação e a cada decisão de análise, sem nenhuma sobrescrever a anterior.
Dados de teste limpos do `localStorage` ao final. `tsc --noEmit` (2 erros pré-existentes, sem
mudança) e `npm run build` limpos.

### 2.13 Exemplo mockado permanente — documento já enviado, pronto para Aprovar/Solicitar reenvio

O usuário pediu um exemplo já pronto no protótipo, sem precisar passar primeiro pelo Portal do
Servidor para simular o envio — para demonstrar o ciclo de validação (2.12) imediatamente.

**Arquivo:** `src/lib/pendencias-documentais.ts` (`garantirExemploDocumentoEmAnalise`), chamada
junto de `garantirSolicitacoesAutomaticas` no `useEffect` de `TabDocumentacao`.

- Ao abrir a aba Documentação pela primeira vez (ou depois de um `localStorage` limpo), **Pedro
  da Silva** (o único dependente sem nenhuma outra pendência de exemplo — Lucas Souza e Marcos
  Lima já ilustram a 2.11/2.12) passa a ter, automaticamente, um documento "Comprovante de
  Matrícula" já enviado e **Aguardando análise**, como se um analista tivesse pedido
  manualmente e o servidor já tivesse respondido.
- Idempotente (checa um id fixo, `obs-exemplo-analise-d2`, antes de criar) — reaparece sozinho
  mesmo depois de limpar o `localStorage`, sem duplicar em re-renders.
- Basta abrir a ficha de João da Silva → aba Documentação → Pedro da Silva → "Analisar
  documento" para já testar **Aprovar** ou **Solicitar reenvio** sem nenhum passo manual antes.

**Testado manualmente no navegador (localStorage limpo):** aba Documentação aberta do zero —
Pedro da Silva já apareceu com badge "1 P/ Analisar"; expandido, mostrou "Comprovante de
Matrícula — Aguardando análise"; "Analisar documento" abriu o modal com preview e os botões
Aprovar/Solicitar reenvio prontos para uso. `tsc --noEmit` (2 erros pré-existentes, sem mudança)
e `npm run build` limpos.

### 2.14 Correção de regra — ASSETRAN sempre tem operadora vinculada

A seção 2.10 modelou a ASSETRAN como podendo existir **sem** operadora vinculada (baseado no
pedido original "não inventar nem exigir uma operadora para a ASSETRAN"). O usuário corrigiu:
isso estava errado — a ASSETRAN **sempre** tem uma operadora, e informar só a associação no
requerimento não é suficiente.

**Arquivos:** `src/routes/primeiro-acesso.tsx`, `src/lib/mock-data.ts`.

- **`FlowInclusao` (Nova Inclusão de Beneficiário, `associacaoFixa`):** antes, quando
  `associacaoFixa` estava definida (ex: ASSETRAN), o passo "Plano" substituía Operadora e
  Administradora por um único campo somente-leitura "Associação: Assetran" — e o estado
  `plano.operadora` nascia preenchido com o **nome da associação**, o que é semanticamente
  errado (associação não é operadora). Corrigido, em duas rodadas:
  1. Primeira correção: o campo "Associação" (somente leitura) continua aparecendo, mas
     **Operadora volta a ser exigida** normalmente — `plano.operadora` nasce vazio, e a
     validação do passo "Plano" passou a exigir Operadora mesmo com `associacaoFixa` definida.
  2. **Ajuste pontual seguinte** (o usuário pediu para não ir além do que foi corrigido):
     **Administradora continua fora do requerimento da ASSETRAN** — só Operadora foi
     adicionada, nada mais. `!associacaoFixa &&` voltou a esconder o campo Administradora (e a
     dispensar sua validação), exatamente como estava antes da 2.14 — só a exigência de
     Operadora é nova.
- **`servidoresList` (tabela de servidores):** Carlos Pereira (ASSETRAN), que a 2.10 deixou
  deliberadamente sem `operadora` como exemplo de "associação sem operadora", passou a ter
  `operadora: "Amil"` — igual ao Roberto Santos (o outro exemplo ASSETRAN, que já tinha
  operadora). Não sobrou mais nenhum exemplo de ASSETRAN sem operadora no protótipo, porque essa
  situação não deveria existir de fato.

**Testado manualmente no navegador:** fluxo de `/associacao/nova-inclusao` refeito do zero — o
passo "Plano" mostra "Associação: Assetran" **e**, ao lado, "Operadora \*" obrigatória, **sem**
nenhum campo "Administradora" na tela; clicar "Próximo" sem selecionar operadora bloqueia o
avanço (mesma mensagem de campos obrigatórios de sempre); preenchendo só Operadora + Modalidade +
Valor + Vigência (sem Administradora), o fluxo avança normalmente para "Dependentes". Em
`/admin/servidores`, Carlos Pereira aparece como "Assetran / Amil" (associação + operadora,
mesma hierarquia visual já usada para os casos ASSEFAZ). `tsc --noEmit` (2 erros pré-existentes,
sem mudança) e `npm run build` limpos.

### 2.15 Administradora de volta para ASSETRAN + novo questionamento de associação no requerimento padrão

Depois de conversar com o stakeholder, o usuário trouxe duas correções sobre a 2.14:

**Arquivos:** `src/routes/primeiro-acesso.tsx`, `src/lib/prosaude-storage.ts`.

- **Administradora volta a aparecer para a ASSETRAN:** o ajuste pontual da 2.14 (esconder
  Administradora quando `associacaoFixa` está definida) foi revertido — o stakeholder confirmou
  que o campo deve continuar no requerimento da ASSETRAN. `!associacaoFixa &&` foi removido de
  novo; Administradora volta a ser exigida sempre, igual à Operadora.
- **Novo questionamento no requerimento padrão de primeira inclusão** (`/primeiro-acesso`, sem
  `associacaoFixa` — não aparece na Nova Inclusão da ASSETRAN, cuja associação já é conhecida):
  um toggle "Associação" no passo "Plano", no mesmo padrão visual do "Empresarial" logo acima
  ("Faz parte de alguma associação?" Sim/Não). Ao marcar "Sim", aparece um select "Qual
  associação? *" com a única opção disponível hoje, **ASSEFAZ** — deixado como select (não texto
  livre) para já comportar mais associações no futuro, mesmo só uma existindo agora. Não altera
  nada mais no formulário: Operadora e Administradora continuam preenchidas normalmente,
  independente da resposta.
  - Novos campos `plano.associacaoVinculada`/`plano.associacao`, validados só quando
    `associacaoVinculada` é `true` (associação passa a ser obrigatória nesse caso).
  - `TitularCadastroPlano` (prosaude-storage.ts) ganhou os mesmos dois campos opcionais, e
    `handleSubmit` os inclui no cadastro salvo — mesmo tratamento dos demais campos do plano.

**Testado manualmente no navegador:** `/associacao/nova-inclusao` (ASSETRAN) — "Administradora
\*" voltou a aparecer junto de "Operadora \*"; nenhum questionamento de associação aparece aqui
(esperado). `/primeiro-acesso` (requerimento padrão) — passo "Plano" mostra o novo bloco
"Associação — Não / Faz parte de alguma associação?"; ativando o toggle, aparece "Qual
associação? *" com a opção "ASSEFAZ"; preenchido tudo (Operadora, Administradora, Associação =
ASSEFAZ, Modalidade, Valor, Vigência), o fluxo avança normalmente para "Dependentes". `tsc
--noEmit` (2 erros pré-existentes, sem mudança) e `npm run build` limpos.

---

## 3. Módulo de Relatórios

> **Correção de escopo (v3 do plano):** ao contrário do que uma versão anterior deste plano
> registrava, o Módulo de Relatórios **inteiro** entra nesta rodada — só o aprofundamento
> funcional de Ressarcimentos/Retroativos (motor de cálculo, casos especiais e a própria tela
> administrativa) fica para uma rodada futura, após levantamento específico com a stakeholder.
> Ver a versão completa e revisada do plano (arquitetura, matriz de tratamento dos relatórios do
> SISPRO, matriz de campos/colunas aprovada com ajustes v3.1) em
> `/Users/User/.claude/plans/ol-como-fa-o-para-atomic-sun.md`.

Esta seção é preenchida progressivamente, etapa a etapa, seguindo o mesmo processo já usado no
Módulo de Pagamento (implementar → testar → documentar → autorização explícita → commit).

### 3.1 Fechamento de Pagamento — estrutura visual e classificação (primeira etapa)

**Contexto:** o Relatório de Pagamento do SISPRO nunca funcionou bem, segundo a stakeholder — a
GERDAB acabou usando documentos manuais para reportar ao NURFI. O pedido explícito foi não
copiar aquela tela, e sim construir um "Relatório de Pagamento" que nasça do próprio Módulo de
Pagamento já implementado (`Comprovante`/`AcaoComprovante`) e represente o fechamento
operacional mensal da competência — não uma tela de consulta "quanto o servidor X recebeu".

**Arquivos:** `src/lib/fechamento-pagamento.ts` (novo — motor de classificação);
`src/routes/admin.relatorios.pagamentos.tsx` (novo — tela); `src/lib/mock-data.ts` (novos tipos
`FechamentoPagamento`, `ObservacaoNurfi`, campo `matricula?` em `BeneficiarioPagamento`);
`src/lib/prosaude-storage.ts` (novas funções de persistência); `src/components/AdminLayout.tsx`
(novo item de menu "Relatórios").

- **Uma única tela**, não duas — `Fechamento de Pagamento — [Competência]`, com abas
  Adimplentes | Inadimplentes | Requer análise, exatamente como desenhado no plano (nunca
  "Relatório de Adimplentes" e "Relatório de Inadimplentes" como funcionalidades separadas).
- **Unidade de classificação: o servidor titular**, não cada dependente isoladamente —
  `getRegistrosFechamento()` filtra `beneficiariosPagamento` por `parentesco === 'Titular'` e
  agrega o status de todo o grupo familiar dele (excluindo dependentes com comprovação coletiva
  via associação, regra 6b do Módulo de Pagamento) para decidir a classificação daquele
  servidor.
- **Classificação por competência, nunca persistida** — mesmo padrão "recompute on demand" já
  usado em notificações/pendências: `StatusComprovante` aprovado/aprovado_com_ressalva →
  Adimplente; recusado → Inadimplente; sem nenhum comprovante do grupo → Inadimplente
  ("Situação"/"Motivo" pré-preenchidos: "Suspender" / "Não apresentou comprovante de pagamento
  nesta competência", ou o motivo da dispensa quando o servidor optou por "continuar sem
  comprovante"); qualquer status ainda em decisão (`em_analise`, `ilegivel`,
  `correcao_solicitada`, retroativo aguardando aprovação, etc.) → Requer análise. **Este
  mapeamento é proposta técnica, não regra de negócio fechada** — marcado como tal em
  comentário no próprio código e na seção 8 abaixo.
- **Situação, Motivo e Observação NURFI são três campos sempre distintos** na aba Inadimplentes
  — Motivo é reaproveitado automaticamente de `AcaoComprovante.motivo` quando a recusa já
  registrou uma causa; Observação NURFI é um `<textarea>` opcional, persistido por
  (beneficiário, competência) via `salvarObservacaoNurfi()`, nunca obrigatório e nunca
  substituindo os outros dois campos.
- **Coluna "QT"** exibida só como sequencial de exibição (`i + 1` da própria listagem), rotulada
  "(a validar)" — não é tratada como indicador agregado (correção de leitura do documento manual
  da GERDAB, onde os valores aparecem sequenciais, não como contagem por situação).
- **Coluna "Competência de pagamento"** (aba Adimplentes) exibida com o mesmo valor da
  competência de referência e rotulada "(a validar)" — o modelo de dados atual não tem um campo
  separado para uma eventual competência de processamento distinta da de referência; criar esse
  campo depende de confirmação da stakeholder (seção 8).
- **Cabeçalho com rastreabilidade real**: os 3 contadores (Adimplentes/Inadimplentes/Requer
  análise) são clicáveis e trocam a aba ativa — nunca um número solto sem lista por trás.
- **Fechamento de competência**: `FechamentoPagamento` (novo tipo, distinto de
  `ConclusaoCompetencia` — este último é o Servidor dizendo "terminei de enviar", aquele é a
  GERDAB dizendo "revisei e vou gerar o relatório para o NURFI"). O botão "Fechar competência"
  fica desabilitado enquanto houver qualquer registro em Requer análise
  (`podeFecharCompetencia()`), com mensagem explicando o motivo — regra recomendada pelo plano,
  também marcada como pendente de confirmação. Qualquer novo comprovante ou ação
  (`addComprovantePagamento`/`updateComprovantePagamento`) invalida automaticamente um
  fechamento existente daquela competência (`invalidarFechamentoPagamento`), mesmo mecanismo já
  usado para `ConclusaoCompetencia`.
- **Filtro Todos \| Ativos \| Inativos** dentro de cada aba, usando `BeneficiarioPagamento.situacao`
  — nunca telas separadas por vínculo.
- **Limitação de dados registrada explicitamente na própria tela** (banner acima do cabeçalho):
  o cenário de referência do Módulo de Pagamento tem só 1 grupo familiar/1 servidor titular
  (Carlos Eduardo Ramos, matrícula ilustrativa `50001` — campo novo, opcional, isolado do
  cenário de `servidoresList` como já documentado nesta seção 2), então os números do Fechamento
  são pequenos, mas **reais e rastreáveis** — nunca inflados para parecer GERDAB-escala. Expandir
  essa base é a etapa "Base de dados necessária" do plano, ainda não feita.

**Testado manualmente no navegador:** confirmado, em `/admin/relatorios/pagamentos`, que (a)
Julho/2026 (competência atual, com 1 comprovante em `em_analise`) mostra 1 registro em "Requer
análise" e bloqueia o botão "Fechar competência" com a mensagem explicativa; (b) Junho/2026
(competência fechada sem nenhum comprovante do grupo) mostra 1 registro em "Inadimplentes" com
Situação "Suspender" e Motivo "Não apresentou comprovante de pagamento nesta competência",
Observação NURFI vazia e editável, e o botão "Fechar competência" habilitado; (c) clicar em
"Fechar competência" persiste o fechamento e substitui o botão por um aviso de bloqueio ("🔒
Competência fechada em .../.../... por Erandir / Gerência"); (d) os 3 contadores do cabeçalho
trocam a aba ativa ao serem clicados; (e) o item "Relatórios" aparece no menu do `AdminLayout`
entre "Comprovantes" e "Carga Inicial". `npx tsc --noEmit` e `npm run build` limpos (só os 2
erros pré-existentes e não relacionados). Dados de teste (`prosaude_role`,
`prosaude_fechamentos_pagamento`, `prosaude_observacoes_nurfi`) limpos do `localStorage` ao
final da verificação.

> **Atualização — ata 22/09/2026 (ver seção 3.29):** o botão manual "Fechar competência" descrito
> acima **não existe mais** — foi substituído por um status automático derivado de data (2º/3º
> dia útil), e a coluna de identificação passou a ser **Matrícula**, não CPF. Todo o restante
> desta seção (estrutura das 3 abas, classificação, Situação/Motivo/Observação NURFI, filtro
> Vínculo) continua exatamente como descrito.

### 3.2 Visão Geral / Dashboard do módulo

**Contexto:** com o Fechamento de Pagamento já implementado, a Visão Geral (item 1 da
arquitetura do plano) fica simples — um ponto de entrada que destaca o Fechamento e mapeia as
demais sub-áreas ainda por implementar, sem duplicar nenhum dado.

**Arquivos:** `src/routes/admin.relatorios.index.tsx` (novo — rota `/admin/relatorios`);
`src/components/AdminLayout.tsx` (item "Relatórios" do menu passa a apontar para
`/admin/relatorios` em vez de direto para `/admin/relatorios/pagamentos`).

- Card "Fechamento de Pagamento" com o resumo real da competência mais recente
  (`getResumoFechamento`, mesma fonte de dados da tela de Fechamento — nunca um número
  duplicado/hardcoded) e link para `/admin/relatorios/pagamentos`.
- Lista "Demais áreas do módulo" com as 6 sub-áreas ainda não implementadas (Extrato do
  Servidor, Documentação e Pendências, Beneficiários/Contratos, Visões Gerenciais, Comprovante
  de Rendimentos, Ressarcimentos/Retroativos) — exibidas só como indicação de arquitetura
  ("Em construção"), sem nenhuma tela vazia criada por antecipação e sem link (não navegam para
  lugar nenhum ainda). Consistente com a decisão de não construir uma tela de
  Ressarcimentos/Retroativos nesta rodada (seção 4).

**Testado manualmente no navegador:** confirmado que `/admin/relatorios` mostra os mesmos
números da competência mais recente que `/admin/relatorios/pagamentos` exibe, que o clique no
card do Fechamento navega corretamente para a tela de Fechamento, e que as 6 áreas "Em
construção" aparecem sem links quebrados. `npx tsc --noEmit` e `npm run build` limpos (só os 2
erros pré-existentes).

### 3.3 Extrato do Servidor

> **Correção posterior (§3.8):** "Meu Extrato" como relatório separado do lado do Servidor foi
> **descontinuado** — o conceito estava incorreto (não é "histórico de pagamentos", e sim
> histórico das comprovações apresentadas por competência; o reembolso ocorre só depois da
> aprovação). O texto abaixo descreve a versão original, para registro; a versão vigente do lado
> do Servidor foi absorvida pelo "Histórico de Comprovações" dentro da área de Pagamentos (ver
> §3.8). **O lado GERDAB não mudou**: `/admin/relatorios/extrato/$matricula` e
> `/admin/relatorios/extrato` (Histórico de Pagamentos administrativo, §3.6) continuam existindo
> normalmente, reaproveitando a mesma função `getExtratoServidor`.

**Contexto:** visão individual e histórica dos pagamentos de 1 servidor ao longo das
competências — deliberadamente distinta do Fechamento de Pagamento (coletivo, por competência)
e do Comprovante de Rendimentos (consolidado anual de valores pagos, ainda não implementado),
seguindo a diretriz explícita do usuário de nunca consolidar essas três visões em uma tela só.

**Arquivos:** `src/lib/fechamento-pagamento.ts` (refatorado — o núcleo de classificação
`classificarTitularNaCompetencia` foi extraído de `getRegistrosFechamento` para ser reaproveitado
também aqui, evitando duplicar a lógica de aprovado/recusado/sem-envio/em-análise; nova função
`getExtratoServidor`); `src/routes/admin.relatorios.extrato.$matricula.tsx` (novo — lado GERDAB);
`src/routes/servidor.extrato.tsx` (novo — lado Servidor, "Meu Extrato"); `admin.relatorios.index.tsx`
(novo link para o Extrato, substituindo o card "Em construção").

- Colunas exatamente como aprovadas na matriz 2.10: Ano, Competência, Houve pagamento?, Valor,
  Status, Ocorrência (retroativo) — a coluna de retroativo só sinaliza status
  (`Comprovante.isRetroativo`), sem nenhum motor de cálculo de diferença/teto (fora de escopo,
  seção 4).
- Cobre as mesmas competências do Fechamento (`competenciasParaFechamento`) mais qualquer outra
  competência com comprovante real (`getCompetenciasConhecidas()`), para não perder um eventual
  retroativo fora dessa janela.
- Lado GERDAB (`/admin/relatorios/extrato/$matricula`) busca o titular pela matrícula na URL;
  lado Servidor (`/servidor/extrato`, "Meu Extrato") reaproveita a mesma convenção já usada em
  `servidor.pagamentos.index.tsx` — sem autenticação real, "o servidor logado" é sempre o titular
  do cenário de referência (Carlos Eduardo Ramos).

**Testado manualmente no navegador:** confirmado que `/admin/relatorios/extrato/50001` e
`/servidor/extrato` mostram as 4 competências conhecidas (Abril a Julho/2026), com Maio/2026
corretamente sinalizada como "Retroativo" (ícone + rótulo) e Julho/2026 mostrando o status "Em
Análise" (coerente com o mesmo registro que aparece em "Requer análise" no Fechamento — mesma
fonte de dados, nenhuma duplicação de lógica). `npx tsc --noEmit` e `npm run build` limpos (só os
2 erros pré-existentes).

### 3.4 Documentação e Pendências dos Beneficiários/Dependentes

**Contexto:** absorve o que o SISPRO chamava de "Relatório IRPF" (e os controles equivalentes de
IR de enteado, comprovante de matrícula/escolaridade) — são documentação obrigatória a
acompanhar, **não** valores pagos (essa distinção, pedida explicitamente pelo usuário, está
registrada na matriz de tratamento, seção 2 do plano). A consolidação continua sendo
interpretação atual, não substituição definitivamente validada (pendência registrada na seção 5).

**Arquivo:** `src/routes/admin.relatorios.documentacao.tsx` (novo). **Nenhum código novo em
`pendencias-documentais.ts`** — a tela só consome o que já existia:
`getStatusDocumentosDoServidor()` (que já trazia, prontos, os 3 campos pedidos no ajuste v3.1 da
matriz: data/hora da última solicitação, solicitado por, quantidade de solicitações) e
`getPendenciasDocumentaisDoServidor()` (para o Prazo/Vencimento e sinalizar quando está vencido,
via `estaVencida()`).

- Colunas conforme a matriz 2.10: Beneficiário/Dependente, Documento, Status, Prazo/Vencimento,
  Origem, mais os 3 campos do ajuste v3.1 (Última solicitação, Solicitado por, Qtd. solicitações).
- Filtro por status (Todos | Aguardando envio | Aguardando análise | Aprovado) — os únicos 3
  valores de `StatusDocumentoPendente`, já existentes.
- "Origem" derivada de `ultimaSolicitacao.cargo === "Automático"` (mesma convenção já usada por
  `garantirSolicitacoesAutomaticas`) — não é um campo novo, só uma leitura direta do que já
  existe.
- Ação "Ver na ficha" leva à aba Documentação já existente em `/admin/servidores/$id` (que faz o
  ciclo completo de Aprovar/Solicitar reenvio) — esta tela é uma visão consolidada/panorâmica,
  não duplica a ação de aprovação que já existe na ficha do servidor.
- **Notificação em massa** (mencionada na arquitetura do plano) não foi implementada nesta
  etapa — não há hoje uma função pronta para reaproveitar (diferente de aprovar/solicitar
  reenvio, que já existiam) e criar uma nova só para isso seria inflar escopo sem pedido
  explícito; registrado como pendência (seção 5) para quando for priorizado.
- Mesma limitação de cenário isolado já registrada no Fechamento/Extrato: os dados vêm de
  `servidorAtual`/`dependentes` (o único servidor de referência do protótipo) — não há uma
  planilha completa de todos os servidores da GERDAB.

**Testado manualmente no navegador:** confirmado que `/admin/relatorios/documentacao` mostra os
3 registros de pendência já existentes no protótipo (Lucas Souza — Comprovante de Matrícula,
vencido; Marcos Lima — Declaração de IR; Pedro da Silva — Comprovante de Matrícula,
aguardando análise), com prazo vencido destacado, filtros funcionando e o link "Ver na ficha"
apontando corretamente para `/admin/servidores/12345678`. `npx tsc --noEmit` e `npm run build`
limpos (só os 2 erros pré-existentes).

### 3.5 Comprovante de Rendimentos

**Contexto:** consolidado **anual** dos valores efetivamente pagos ao servidor — deliberadamente
distinto da Documentação e Pendências (§3.4, que é sobre documentação obrigatória, não valores)
e do Extrato do Servidor (§3.3, que é por competência, não anual). Reaproveita a mesma fonte de
dados do Extrato (`getExtratoServidor`) — só agrupa por ano, nenhum motor de cálculo novo.

**Arquivos:** `src/lib/fechamento-pagamento.ts` (novo: `getAnosDisponiveis`,
`getComprovanteRendimentos`); `src/routes/servidor.comprovante-rendimentos.tsx` (novo — única
tela, só do lado do Servidor, conforme o plano); `src/lib/mock-data.ts` (novo campo opcional
`cpf?` em `BeneficiarioPagamento`, mesmo espírito ilustrativo/isolado de `matricula`);
`admin.relatorios.index.tsx` (link de visualização para a tela do Servidor).

- Cabeçalho com Nome, Matrícula/CPF e Ano-calendário (seletor), conforme aprovado no ajuste v3.1
  da matriz — "Titular/dependentes relacionados" **não** aparece na tela: ainda não confirmado
  se o informe detalha por dependente ou só consolida o titular, e a diretriz do backlog (seção
  6) já pede não expor rótulos "a validar" ao usuário final — a limitação fica só registrada
  aqui na documentação, não na interface.
- Tabela Mês/Competência × Valor pago, somando só competências com pagamento efetivamente
  aprovado (`houvePagamento`, mesmo critério do Extrato) — nunca um valor "aprovado mas não
  pago".
- Sem tela correspondente do lado GERDAB (`/admin/...`) — o plano só previu esta visão do lado
  do Servidor.

> **Correção arquitetural (§3.6):** a Visão Geral administrativa chegou a ganhar, nesta etapa,
> um link de conveniência direto para esta tela do Portal do Servidor — isso foi revertido logo
> em seguida por violar a separação de perfis (ver §3.6). O Admin **nunca** deve ter um atalho
> que redirecione para uma rota `/servidor/...`.
>
> **Correção posterior (§3.8):** o texto de apresentação mudou de uma explicação técnica
> ("Diferente da Documentação e Pendências...") para uma frase voltada ao usuário ("Consulte os
> valores de reembolso efetivamente recebidos..."), e a tela ganhou um link "Voltar para
> Pagamentos" — o acesso deixou de depender de um item próprio no menu (removido, ver §3.8) e
> passou a ficar dentro da área de Pagamentos.

**Testado manualmente no navegador:** confirmado que `/servidor/comprovante-rendimentos` mostra
o cabeçalho correto (Carlos Eduardo Ramos, 50001 / 111.222.333-44), seletor de ano (só 2026
disponível) e a tabela com as 4 competências, total R$ 0,00 (honesto — nenhum comprovante do
cenário seed chegou a "aprovado" sem ressalva). `npx tsc --noEmit` e `npm run build` limpos (só
os 2 erros pré-existentes).

> **Correção posterior (§3.19):** "Valor pago" virou "Valor do Auxílio Recebido" (campo
> `valorPago` renomeado para `valorRecebido`) e a tela ganhou exportação real em PDF/XLSX,
> reaproveitando a camada compartilhada dos relatórios administrativos. A limitação de dados já
> conhecida ("aprovado" usado como proxy de "recebido", sem confirmação de repasse efetivo em
> folha) passou a ser explicitamente sinalizada na tela — ver §3.19 para os detalhes.

### 3.6 Correção arquitetural — separação de perfis Portal do Servidor × Módulo de Relatórios GERDAB

**Contexto:** as etapas 3.3 e 3.5 introduziram, na Visão Geral administrativa, links que
levavam diretamente a rotas `/servidor/...` (Extrato individual de uma matrícula fixa,
Comprovante de Rendimentos). Isso confundia dois perfis com responsabilidades diferentes: o
Portal do Servidor (consultas sobre os **próprios** dados) e o Módulo de Relatórios da GERDAB
(visões **consolidadas** do universo administrado, com drill-down individual). Esta correção
formaliza a regra e ajusta a navegação — nenhuma lógica de classificação foi descartada.

**Regra de arquitetura por perfil (vale para todo o Módulo de Relatórios daqui em diante):**

- **Portal do Servidor** (`/servidor/...`) apresenta consultas individuais dos **próprios**
  dados do servidor logado (Meu Extrato, Meu Comprovante de Rendimentos, Meus Pagamentos, Meus
  Requerimentos).
- **Módulo de Relatórios da GERDAB** (`/admin/relatorios/...`) apresenta prioritariamente **visões
  consolidadas** do universo administrado (todos os servidores, todas as competências, todas as
  pendências). Uma consulta individual pode existir no Admin, mas só como **drill-down** de uma
  visão consolidada — nunca como a porta de entrada.
- **Nenhuma funcionalidade do Módulo de Relatórios administrativo usa uma tela do Portal do
  Servidor como sua interface final.** O compartilhamento acontece na camada de dados/lógica/
  componentes (mesma função, mesmo tipo), nunca por navegação entre perfis — uma rota nunca
  redireciona para a outra, mesmo quando ambas usam a mesma fonte.

**Arquivos:** `src/lib/fechamento-pagamento.ts` (nova função `getHistoricoPagamentos` — reaproveita
`getExtratoServidor`, nenhum motor de classificação novo; `getCompetenciasConhecidas` exportada
para alimentar os filtros de Ano/Competência); `src/routes/admin.relatorios.extrato.index.tsx`
(novo — **Histórico de Pagamentos**, a nova porta de entrada consolidada); `admin.relatorios.extrato.$matricula.tsx`
(preservado — só o link "Voltar" passou a apontar para o Histórico, com breadcrumb "Relatórios →
Histórico de Pagamentos → Extrato Individual", em vez de para a Visão Geral); `admin.relatorios.index.tsx`
(card "Extrato do Servidor" → "Histórico de Pagamentos", agora sem parâmetro de matrícula fixo;
card "Comprovante de Rendimentos" removido por completo).

- **Comprovante de Rendimentos**: continua **exclusivo do Portal do Servidor** nesta rodada —
  não existe tela administrativa correspondente. Se a GERDAB precisar consultar rendimentos
  anuais individualmente no futuro, isso será uma funcionalidade administrativa própria (rota e
  fluxo dedicados), não um atalho para a tela do Servidor.
- **Histórico de Pagamentos** (`/admin/relatorios/extrato`, novo): tabela com **todos os
  servidores titulares** (hoje só 1, pela mesma limitação de dados já registrada — ver §3.1),
  colunas Matrícula, Servidor, Competências, Pagas, Não pagas, Em análise, Total pago, Ação ("Ver
  extrato"). Filtros: Ano, Competência, Situação do pagamento (Pago/Não pago/Em análise — cada
  um conta se o servidor tem ao menos 1 competência naquele estado, dentro do recorte de
  Ano/Competência escolhido), Todos\|Ativos\|Inativos, busca por Nome/Matrícula — só filtros
  sobre dados que já existem, nenhum inventado.
- **Hierarquia de navegação**: Relatórios → Histórico de Pagamentos → Extrato Individual (Admin);
  separadamente, Meu Extrato (Servidor) — mesma fonte de dados (`getExtratoServidor`), duas
  experiências deliberadamente distintas, sem link cruzado entre uma e outra.

**Testado manualmente no navegador:** confirmado que (a) `/admin/relatorios` não tem mais
nenhum link para `/servidor/...`; (b) o card "Histórico de Pagamentos" abre
`/admin/relatorios/extrato`, mostrando a tabela consolidada com filtros funcionando; (c) "Ver
extrato" abre `/admin/relatorios/extrato/50001` com o breadcrumb correto e o botão "Voltar"
retornando ao Histórico; (d) `/servidor/extrato` e `/servidor/comprovante-rendimentos` continuam
funcionando de forma totalmente independente, sem qualquer link administrativo apontando para
elas. `npx tsc --noEmit` e `npm run build` limpos (só os 2 erros pré-existentes) — todos os
chunks de rota (`admin.relatorios.extrato.index`, `admin.relatorios.extrato.$matricula`, etc.)
gerados corretamente.

### 3.7 Área "Relatórios" no Portal do Servidor (menu inferior) — REVERTIDA, ver §3.8

> **Esta etapa foi desfeita na §3.8 seguinte.** O item "Relatórios" no menu inferior gerou
> redundância e prejudicou o layout mobile; o texto abaixo é mantido como registro histórico do
> que foi tentado e por que foi revertido, não como o estado atual da aplicação.

**Contexto:** `/servidor/extrato` e `/servidor/comprovante-rendimentos` (§3.3, §3.5) existiam
desde as etapas anteriores, mas sem entrada no menu inferior — praticamente inacessíveis para
validação/uso normal. Esta etapa só resolve a navegação; nenhuma lógica nova.

**Arquivos:** `src/components/ServidorLayout.tsx` (menu inferior: `grid-cols-5` → `grid-cols-6`,
novo item "Relatórios" entre "Dependentes" e "Meus Dados"; `NavTab` ganhou a prop opcional
`activePaths` — rotas adicionais que também marcam a aba como ativa); `src/routes/servidor.relatorios.tsx`
(novo — página de entrada da área, só 2 links para as telas já existentes, nenhuma lógica nova).

- Menu inferior: Início | Pagamentos | Requerimentos | Dependentes | **Relatórios** | Meus Dados
  — mesmo padrão visual/ícones/estados ativo-inativo já usado nos demais itens.
  - Ícone `BarChart3` (mesmo ícone já usado para "Relatórios" no menu do `AdminLayout`,
    consistência entre os dois perfis).
- `/servidor/relatorios` lista "Meu Extrato" e "Comprovante de Rendimentos" como cards, no
  mesmo padrão visual dos cards já usados na Visão Geral administrativa — só navegação.
- A aba "Relatórios" do menu inferior permanece destacada (ativa) também quando o usuário está
  em `/servidor/extrato` ou `/servidor/comprovante-rendimentos` (via `activePaths` no `NavTab`),
  já que essas telas pertencem a essa área mesmo sem estarem sob o prefixo `/servidor/relatorios`.

**Testado manualmente no navegador:** confirmado que o menu inferior mostra os 6 itens na ordem
correta em `/servidor/inicio`; que "Relatórios" abre `/servidor/relatorios` com os 2 cards; que
clicar em "Meu Extrato" abre `/servidor/extrato` mantendo a aba "Relatórios" destacada no menu.
`npx tsc --noEmit` e `npm run build` limpos (só os 2 erros pré-existentes).

### 3.8 Correção arquitetural — remoção do item "Relatórios" e descontinuação do "Meu Extrato"

**Contexto:** a §3.7 (item "Relatórios" no menu inferior) gerou redundância e prejudicou o
layout mobile. Além disso, o conceito de "Meu Extrato" (§3.3) estava **conceitualmente errado**:
não é um "histórico de pagamentos" — é o histórico das **comprovações apresentadas** por
competência, já que o reembolso só acontece depois da apresentação e aprovação do comprovante.
Esta correção reverte a §3.7 e evolui a lógica útil do Extrato para dentro da área de Pagamentos,
sem descartar nada que já funcionava.

**Arquivos:**
- `src/components/ServidorLayout.tsx` — menu inferior volta a `grid-cols-5`, item "Relatórios"
  removido; `NavTab` volta à forma simples (sem a prop `activePaths`, que só existia para essa
  aba).
- `src/routes/servidor.relatorios.tsx` e `src/routes/servidor.extrato.tsx` — **removidos**
  (não só esvaziados). "Meu Extrato" não existe mais como relatório separado; a página de
  entrada da área "Relatórios" deixou de fazer sentido sem o item de menu.
- `src/routes/servidor.pagamentos.index.tsx` — a seção "Histórico de envios" (lista plana de
  documentos) evoluiu para **"Histórico de Comprovações"**, agrupada por competência. Ganhou um
  link de acesso ao Comprovante de Rendimentos (card, não item de menu). **Nenhum motor de
  cálculo/classificação novo**: a nova seção reaproveita `getExtratoServidor`
  (`fechamento-pagamento.ts`) — a mesma função já usada pelo Extrato administrativo — só
  enriquecida com os nomes dos arquivos apresentados em cada competência (lidos diretamente de
  `Comprovante.arquivos`, já existentes).
- `src/routes/servidor.comprovante-rendimentos.tsx` — texto de apresentação trocado por uma
  frase voltada ao usuário; ganhou link "Voltar para Pagamentos" (antes dependia do item de menu
  removido).
- `src/lib/fechamento-pagamento.ts` e `src/routes/admin.relatorios.extrato.$matricula.tsx` /
  `admin.relatorios.extrato.index.tsx` — **inalterados**. A arquitetura administrativa da GERDAB
  não faz parte desta correção (ela é específica do Portal do Servidor).

**"Histórico de Comprovações" — o que mostra por competência:**
- Se houve comprovação apresentada (nomes dos arquivos) ou "Sem comprovação apresentada";
- Situação da comprovação/análise (mesmo `ComprovanteStatusBadge` já usado no restante da tela;
  o rótulo já inclui "Retroativo" para toda a família de status `retroativo_*` —
  propositalmente **não** duplicado como um chip separado, para não repetir a mesma informação
  duas vezes na mesma linha);
- Valor aprovado, mostrado **somente quando `houvePagamento` é verdadeiro** (nunca um valor
  "aprovado mas ainda não pago" — mesmo critério já usado no Extrato/Comprovante de Rendimentos);
- Clique abre o comprovante mais recente daquela competência no mesmo modal já existente
  (`ServidorComprovanteDetail`), sem nenhuma tela nova.
- Layout em duas linhas (competência+status na primeira, documentos na segunda) para evitar que
  o rótulo mais longo de status (ex.: "Retroativo — Aguardando Aprovação") force a competência a
  ficar ilegível em telas estreitas — ajuste puramente de CSS/responsividade, sem relação com a
  regra de negócio.

**Testado manualmente no navegador (mobile, 375px):** confirmado que (a) o menu inferior do
Portal do Servidor voltou a ter 5 itens (Início | Pagamentos | Requerimentos | Dependentes |
Meus Dados); (b) `/servidor/extrato` e `/servidor/relatorios` retornam "Not Found" (rotas
removidas, não só desvinculadas do menu); (c) `/servidor/pagamentos` mostra "Histórico de
Comprovações" com as 4 competências conhecidas, cada uma com documentos e status corretos, sem
sobreposição visual mesmo com o badge de retroativo mais longo; (d) clicar numa competência com
comprovante abre o `ServidorComprovanteDetail` correto; (e) o card "Comprovante de Rendimentos"
dentro de Pagamentos abre a tela, que agora tem o texto voltado ao usuário e um link "Voltar
para Pagamentos"; (f) o Módulo de Relatórios administrativo (`/admin/relatorios/...`) continua
funcionando sem nenhuma mudança, inclusive `/admin/relatorios/extrato/$matricula` que reaproveita
a mesma `getExtratoServidor`. `npx tsc --noEmit` e `npm run build` limpos (só os 2 erros
pré-existentes).

**Atualização de interface (commit `80ba105`) — Portal do Servidor, página Pagamentos.** Mudança **somente visual e de organização**; nenhuma regra de comprovação, retroativo, valor financeiro ou status foi alterada.
- **Ordem da página:** resumo e envio de comprovantes → **Comprovante de Rendimentos** (card sempre visível, **imediatamente antes** do Histórico, com a descrição "Consulte os valores de auxílio-saúde recebidos por ano."; mesma rota e mesmo componente, apenas movido) → **Histórico de Comprovações**.
- **Histórico de Comprovações** passou a ser um cartão **inicialmente recolhido** (título, descrição resumida e o controle **Expandir**). Expandido, lista **todas as competências** com os mesmos status, valores (só quando houve pagamento), documentos e a abertura individual do detalhe de cada competência; o controle vira **Recolher** e oculta apenas a listagem. Clicar em qualquer ponto do cabeçalho alterna; clicar num item da lista abre o detalhe e **não** recolhe.
- **Ressarcimento de meses anteriores** (seção de solicitação) usa o mesmo controle e, expandido, o mesmo topo em azul claro (ver `BRIEFING_DESIGN_PRODUCAO.md` §23.1).

### 3.9 Beneficiários / Contratos — reaproveitamento de `/admin/servidores`, sem tela nova

**Contexto:** o plano (item 2.1.5 / matriz 2.10) previa uma visão "Beneficiários / Contratos"
com Processo SEI, Titular, Dependentes, Operadora, Valor do plano/auxílio, Status
(Ativo/Inativo, filtro único) e Contato. A tela `/admin/servidores` (já existente, fora do
Módulo de Relatórios) **já cobria quase tudo isso** — construir uma segunda tela duplicaria
dados e lógica de filtro sem necessidade, exatamente o tipo de fragmentação que o plano pediu
para evitar (matriz 2.2: "Pró-Saúde dos Ativos"/"Pró-Saúde dos Inativos" → consolidar em um
filtro único, não duplicar telas).

**Decisão:** não criar uma tela nova. `/admin/servidores` passa a ser, também, a "Beneficiários
/ Contratos" do Módulo de Relatórios — a Visão Geral (§3.2) linka direto para ela.

**Arquivos:** `src/routes/admin.servidores.index.tsx` (coluna **Contato** adicionada — telefone
+ e-mail; comentário adicionado explicando o duplo papel da tela); `src/routes/admin.relatorios.index.tsx`
(novo card "Beneficiários / Contratos" linkando para `/admin/servidores`, removido da lista "Em
construção").

- O filtro de status já existente (`Todos os status` / Ativos / Inativos / Pendentes / Requer
  Atenção / Suspensos) já cumpre o papel de "Todos \| Ativos \| Inativos" pedido pela matriz —
  de forma até mais granular, sem ser duas telas separadas.
- Nenhuma lógica de filtro, busca ou paginação foi duplicada ou reescrita — só a coluna Contato
  foi adicionada à tabela já existente.

**Testado manualmente no navegador:** confirmado que `/admin/relatorios` mostra o card
"Beneficiários / Contratos" (fora da lista "Em construção") e que ele abre `/admin/servidores`
com a nova coluna "Contato" (telefone + e-mail) visível na tabela, junto dos filtros e da busca
já existentes, sem nenhuma regressão nas colunas anteriores. `npx tsc --noEmit` e
`npm run build` limpos (só os 2 erros pré-existentes).

> **Correção de UX (§3.10):** a coluna "Contato" foi **removida** logo em seguida — alta
> densidade horizontal da tabela e telefone/e-mail não precisam ocupar espaço permanente na
> listagem. Ver §3.10 para o desenho final (telefone/e-mail continuam disponíveis na ficha
> individual e devem entrar na futura exportação) e para o breadcrumb de contexto adicionado.

### 3.10 Ajuste de UX — remoção da coluna Contato + breadcrumb de contexto

**Contexto:** aprovação conceitual da §3.9 (reaproveitar `/admin/servidores`, não duplicar
tela), com dois ajustes: (1) a coluna Contato adicionada em §3.9 foi removida — telefone/e-mail
continuam existindo (na ficha individual e, futuramente, na exportação), só não ocupam coluna
fixa na listagem; (2) o acesso vindo do card "Beneficiários / Contratos" ganhou um breadcrumb de
contexto ("Relatórios > Beneficiários / Contratos"), sem duplicar componente, dados ou lógica —
só um parâmetro de busca (`?origem=relatorios`) que a mesma tela lê para decidir se mostra essa
linha ou não.

**Arquivos:** `src/routes/admin.servidores.index.tsx` (coluna Contato removida da tabela;
`Route.validateSearch` novo — `{ origem?: "relatorios" }`; breadcrumb condicional no topo da
página, renderizado só quando `search.origem === "relatorios"`); `src/routes/admin.relatorios.index.tsx`
(o `Link` para `/admin/servidores` passa `search={{ origem: "relatorios" }}`; texto do card
ajustado, sem mencionar mais "contato" como coluna).

- **Colunas principais da tabela**, na ordem final: Processo SEI, Servidor, Operadora/
  Associação, Dep., Valor Plano, Auxílio Previsto, Situação, Ações — exatamente as 7 pedidas,
  nenhuma a mais.
- **Telefone/e-mail** seguem disponíveis em `/admin/servidores/$id` (já existiam antes desta
  etapa, nada mudou lá) — a futura exportação da visão (mock, ainda não implementada em nenhuma
  tela do módulo) deve incluí-los quando for construída; registrado como pendência (seção 5).
- **Busca/filtros**: não foi adicionado filtro ou campo de busca por telefone/e-mail — a busca
  existente (nome, CPF, processo SEI) já cobre a necessidade real observada; adicionar contato à
  busca ficaria como especulação sem uso identificado.
- **Padrão de breadcrumb via query param** (`Route.validateSearch` + `Route.useSearch()`) é o
  mesmo já usado em `servidor.pagamentos.enviar.tsx` (`competencia`/`beneficiario`) — reaproveita
  uma convenção já estabelecida no protótipo, não inventa uma nova. O acesso pelo menu
  "Servidores" nunca passa `origem`, então o breadcrumb nunca aparece nesse caminho — só quando
  o próprio Módulo de Relatórios é a origem da navegação.

**Testado manualmente no navegador, os dois caminhos de entrada:** (a) `/admin/servidores`
direto (menu "Servidores") — tabela sem coluna Contato, sem breadcrumb, 7 colunas principais
intactas; (b) `/admin/relatorios` → card "Beneficiários / Contratos" — mesma tabela, mesmos
dados, mas com o breadcrumb "Relatórios > Beneficiários / Contratos" no topo (o "Relatórios" é
um link de volta funcional, confirmado). `npx tsc --noEmit` e `npm run build` limpos (só os 2
erros pré-existentes).

### 3.11 Visões Gerenciais (v1 — simplificada demais, ver correção em §3.12)

> **Esta versão foi corrigida na §3.12 seguinte**, incluindo a reversão do campo
> `dataNascimento` fictício descrito abaixo. Texto mantido como registro histórico do que foi
> tentado e por quê — não reflete o estado atual da tela.

**Contexto:** último item da arquitetura do módulo (plano, seção 2.1 item 6), deliberadamente
por último na ordem de implementação (2.9) por depender da etapa "Base de dados necessária"
(data de nascimento + dataset histórico), até agora não feita.

- Tela com gráfico de barras (Operadora, Faixa Etária) + indicador de teto, sem tabela
  consolidada.
- **Faixa etária calculada sobre um campo `dataNascimento` fictício**, adicionado
  especificamente para preencher esse indicador — decisão revertida na §3.12 por instrução
  explícita ("não fabricar dado só para preencher indicador").

### 3.12 Correção — Visões Gerenciais tabulares, sem dado fictício (revisada em §3.13)

> **Duas afirmações abaixo foram corrigidas na §3.13 seguinte:** (1) `dataNascimento` **não**
> ficou de fora — o problema era de modelagem (`ServidorListItem` não carregava o campo), não de
> ausência do dado no domínio (ele já existe nos fluxos de cadastro/requerimento,
> `servidorAtual`/`Dependente`); o campo voltou, desta vez como dado cadastral legítimo. (2)
> "Ativos/Inativos" usando `status` (`StatusKey`) estava semanticamente errado — nesta visão
> gerencial, "Inativo" significa **aposentado**, não "cadastro inativo no sistema". Ver §3.13
> para o desenho corrigido; texto abaixo mantido como registro histórico.

**Contexto:** a v1 (§3.11) ficou simplificada demais (só gráfico + contagem) e se afastou da
visão tabular/consolidada esperada pela GERDAB; pior, fabricou um campo (`dataNascimento`)
inexistente no cadastro real só para calcular faixa etária. Esta correção: (1) reverte o dado
fictício; (2) substitui os gráficos de barra por tabelas consolidadas como visão principal; (3)
traz Ativos/Inativos para dentro da consolidação por operadora e como indicador próprio; (4)
mantém o teto só como indicador complementar (quantidade + percentual), sem inventar série.

**Arquivos:** `src/lib/mock-data.ts` (`dataNascimento` e `calcularIdade()` **removidos** de
`ServidorListItem`/`servidoresList` — revertido por completo, com comentário explicando a
reversão); `src/lib/visoes-gerenciais.ts` (reescrito: `getConsolidadoPorOperadora`,
`getResumoVinculos`, `getSituacaoTeto` — sem nenhuma função de faixa etária, já que não há dado
real para isso); `src/routes/admin.relatorios.gerencial.tsx` (reescrito).

- **Consolidado por operadora/seguradora** — tabela principal (não gráfico), colunas: Operadora/
  Seguradora, Nº titulares, Nº dependentes, Total de beneficiários, Ativos, Inativos, % da base
  — mais uma linha de Total. Todos os números são reais, direto de `servidoresList`
  (`dependentes` já existia como campo numérico por servidor; `status` já existia).
- **Ativos/Inativos** deixou de ser um detalhe dentro da célula de Situação — agora é (a) uma
  coluna própria dentro da tabela de operadoras e (b) um indicador de topo da página
  (`getResumoVinculos()`), usando o mesmo critério em uma única fonte (`status === 'ativo'` =
  Ativo; qualquer outro status = Inativo — mesma simplificação binária já usada em
  Beneficiários/Contratos, §3.9/§3.10, para não reproduzir a fragmentação do SISPRO).
- **Faixa etária**: **nenhum número calculado.** A seção existe na tela, mas só com uma
  explicação de que o cadastro real de servidores não tem data de nascimento hoje — registrado
  como pendência de dados (seção 5), não preenchido com dado inventado. Quando o campo existir
  de verdade, a mesma estrutura de tabela (Titulares, Dependentes, Total, % da base) pode ser
  aplicada sem redesenho.
- **Teto familiar**: indicador complementar (quantidade + percentual da base, mais a lista dos
  servidores no teto/acima) — fotografia do momento atual, nunca uma série. "Evolução de
  Servidores no Teto" ao longo de competências permanece pendência (seção 5) — não fabricada.
- Nenhum motor de cálculo paralelo: `dependentes` (campo já existente), `status` (já existente) e
  `regrasProSaude.tetoFamiliar`/`valorPlano` (já existentes) são a única fonte — `visoes-gerenciais.ts`
  só agrega, nunca recalcula essas regras de negócio.

**Testado manualmente no navegador:** confirmado que a tabela por operadora fecha
matematicamente (somas de titulares/dependentes/ativos/inativos por operadora batendo com os
indicadores de topo: 7 titulares, 3 ativos, 4 inativos, percentuais 28,6%/28,6%/28,6%/14,3%
somando 100,0%); confirmado que "Por faixa etária" mostra a explicação de pendência de dados, em
vez de qualquer número; confirmado que "Servidores no teto" mostra 1 de 7 (14,3%), Fernanda Lima
corretamente listada (R$ 5.120,00 ≥ R$ 4.000,00). `npx tsc --noEmit` e `npm run build` limpos (só
os 2 erros pré-existentes).

### 3.13 Correção — faixa etária real (dado cadastral, não fictício) e situação funcional × status operacional (revisada em §3.14)

> **A ideia de "situação funcional" (Ativo × Aposentado, derivada de `cargo`) foi corrigida na
> §3.14 seguinte** — fundir pensionista com aposentado/inativo estava errado; o campo correto já
> existe no requerimento de primeira inclusão ("Situação do beneficiário titular", 5 categorias).
> `SituacaoFuncional`/`getSituacaoFuncional()` descritos abaixo foram **removidos**. Texto
> mantido como registro histórico; a faixa etária (`dataNascimento`, `calcularIdade()`) descrita
> aqui continua válida e não foi alterada na §3.14.

**Contexto:** a §3.12 errou em dois pontos, corrigidos aqui por instrução explícita:

1. **Data de nascimento já é coletada** nos fluxos reais de cadastro/requerimento
   (`servidorAtual.dataNascimento`, `Dependente.dataNascimento`, ambos já existentes em
   `mock-data.ts`) — o problema nunca foi "esse dado não existe no domínio", e sim que
   `ServidorListItem` (a base ampla usada por `/admin/servidores` e por este módulo) não
   carregava esse campo. A correção certa era de **modelagem**, não "registrar como pendência e
   seguir sem o número".
2. **"Ativo/Inativo" estava com o significado errado.** Nesta visão gerencial, "Inativo"
   significa **servidor aposentado** — não "cadastro inativo no sistema" (`StatusKey`, que é o
   status operacional exibido em Beneficiários/Contratos: Ativo no Sistema, Suspenso, Requer
   Atenção, Pendente de Validação etc.). Usar `status` para Ativo/Inativo funcional nesta tela
   estava semanticamente incorreto.

**Arquivos:**
- `src/lib/mock-data.ts` — `dataNascimento` **de volta** em `ServidorListItem` e nos 7 registros
  de `servidoresList`, agora documentado como campo cadastral legítimo (mesma classe de
  `cpf`/`telefone`/`email`), não como dado fabricado só para um indicador. `calcularIdade()`
  reintroduzida (recomputada sob demanda, **idade nunca persistida**). Novo tipo
  `SituacaoFuncional` (`"ativo" | "aposentado"`) e função `getSituacaoFuncional()` — **derivada
  do campo `cargo` já existente** ("Pensionista Temporário"/"Pensionista Vitalício" identificam
  aposentado), não é um dado novo/fabricado, é leitura de um campo que já estava no cadastro.
- `src/lib/visoes-gerenciais.ts` — reescrito: `getConsolidadoPorOperadora` e
  `getResumoVinculos` passam a usar `getSituacaoFuncional()` (nunca mais `status`) para
  Ativos/Inativos; nova `getConsolidadoPorFaixaEtaria()` (+ `FAIXAS_ETARIAS` exportado) usando
  `calcularIdade(s.dataNascimento)` — dado real, cálculo real.
- `src/routes/admin.relatorios.gerencial.tsx` — reescrito: tabela de faixa etária adicionada;
  rótulos trocados para "Ativos (em atividade)" / "Aposentados/Inativos", com nota explícita na
  tela separando situação funcional de status de cadastro.

**Faixas etárias** (coerentes com as regras já existentes do Pró-Saúde para dependentes — ver
`Dependente.parentesco`, `form-options.ts`: "menor de 21", "maior de 21 e menor de 24"): 0 a 20,
21 a 23, 24 a 29, 30 a 39, 40 a 49, 50 a 59, 60 ou mais.

**Limitação de dados registrada, não escondida:** a coluna "Dependentes" da tabela de faixa
etária mostra "—", não zero — `servidoresList` guarda dependentes só como uma **contagem** por
titular (`dependentes: number`), sem registro individual de data de nascimento nesta base
(diferente do cenário do Módulo de Cadastro, onde `Dependente` tem `dataNascimento` próprio).
"Total" e "% da base" desta tabela contam só titulares. Quando `servidoresList` passar a ter
dependentes como registros individuais, a mesma estrutura de tabela absorve isso sem redesenho.

**Separação de conceitos (registrada explicitamente, conforme pedido):**
- **Situação funcional** (`getSituacaoFuncional`): Ativo (em atividade) × Aposentado/Inativo —
  usada nas Visões Gerenciais (tabela por operadora e indicador de topo).
- **Status operacional do cadastro** (`ServidorListItem.status`, `StatusKey`): Ativo no Sistema,
  Suspenso, Requer Atenção, Pendente de Validação etc. — conceito **separado**, continua sendo o
  que aparece em Beneficiários/Contratos (`/admin/servidores`); não é usado nas Visões
  Gerenciais.
- As duas dimensões podem coexistir sem contradição: um servidor pode estar "Ativo no Sistema"
  (cadastro em dia) e, ao mesmo tempo, "Aposentado" (situação funcional) — ex.: Roberto Santos e
  Patrícia Costa neste seed.

**Testado manualmente no navegador:** confirmado que a tabela por operadora agora fecha com
Ativos=5/Aposentados=2 (Roberto Santos e Patrícia Costa — os dois "Pensionista..." — corretamente
contados como aposentados; os demais 5 como ativos), consistente com os indicadores de topo;
confirmado que a tabela de faixa etária soma 7 titulares com percentuais corretos (21–23: 1;
24–29: 1; 30–39: 1; 40–49: 1; 60+: 3); confirmado que a nota separando situação funcional de
status operacional aparece na tela. `npx tsc --noEmit` e `npm run build` limpos (só os 2 erros
pré-existentes).

### 3.14 Correção — Situação do Beneficiário Titular (5 categorias reais, sem fundir pensionista com aposentado)

**Contexto:** a §3.13 introduziu uma "situação funcional" binária (Ativo × Aposentado) derivada
de `cargo` conter "Pensionista". Isso estava errado por instrução explícita: **pensionista não é
aposentado** — é um tipo de titular do benefício semanticamente distinto. O campo correto já
existe no requerimento de primeira inclusão: "Situação do beneficiário titular"
(`SITUACOES_TITULAR`, `form-options.ts`, já usado em `src/routes/primeiro-acesso.tsx`), com 5
categorias: Servidor efetivo ativo, Servidor inativo, Servidor comissionado, Titular de pensão
vitalícia, Titular de pensão temporária.

**Dois conceitos separados, explicitamente (conforme pedido):**
- **Status no Pró-Saúde**: Ativo / Inativo — é `ServidorListItem.status` (`StatusKey`), o status
  **operacional do cadastro** no sistema (cadastro em dia × vínculo encerrado por exclusão).
  Exibido em Beneficiários/Contratos e na ficha do servidor.
- **Situação do beneficiário titular**: as 5 categorias acima — é a classificação funcional real
  do titular, mesmo campo já coletado no requerimento de primeira inclusão. Usada nas Visões
  Gerenciais para qualquer indicador de "população funcional".
- As duas dimensões são **independentes** — exemplo real neste seed: Maria Oliveira tem
  `status: 'ativo'` (Status Pró-Saúde: Ativo) e `situacaoBeneficiarioTitular: 'Servidor
  inativo'` (Situação do titular: Servidor efetivo inativo) ao mesmo tempo, demonstrando
  exatamente o exemplo pedido ("Status Pró-Saúde: Ativo" + "Situação do titular: Servidor
  efetivo inativo" não são contraditórios).

**Arquivos:**
- `src/lib/mock-data.ts` — `SituacaoFuncional`/`getSituacaoFuncional()` **removidos** (fundiam
  pensionista com aposentado, sem regra validada). Novo campo `situacaoBeneficiarioTitular` em
  `ServidorListItem`, tipado a partir de `SITUACOES_TITULAR` (`form-options.ts`) — **reaproveita
  o campo/vocabulário já existente**, não cria um novo. Populado nos 7 registros de
  `servidoresList`: os 2 "Pensionista..." mapeados para suas categorias reais (Roberto Santos →
  "Titular de pensão temporária", Patrícia Costa → "Titular de pensão vitalícia"); os demais como
  "Servidor efetivo ativo", exceto Maria Oliveira, ajustada para "Servidor inativo" para
  demonstrar a independência das duas dimensões (ver exemplo acima) — nenhum dado novo
  fabricado, só uma categoria diferente do mesmo vocabulário já reaproveitado. Doc-comment do
  campo `status` atualizado explicando a separação.
- `src/lib/visoes-gerenciais.ts` — reescrito: `getConsolidadoPorOperadora` não calcula mais
  Ativos/Inativos (removidos da tabela por operadora, já que colapsar as 5 categorias por
  operadora exigiria uma regra de cruzamento não validada); nova
  `getConsolidadoPorSituacaoTitular()` — tabela própria com as 5 categorias, contagem real,
  nenhuma fundida.
- `src/routes/admin.relatorios.gerencial.tsx` — reescrito: nova tabela "Consolidado por situação
  do beneficiário titular" (5 linhas); indicadores de topo simplificados para Titulares e No
  teto (removidos os cards "Ativos"/"Aposentados" que usavam o binário errado).
- `src/routes/admin.servidores.$id.tsx` — badge de status da ficha do servidor trocado de
  "Ativo no Sistema" para **"Ativo"** (via `label` do `StatusBadge`, sem alterar
  `statusLabels` global, que continua servindo outros contextos do protótipo). "Inativo"
  permanece o rótulo já correto para vínculo encerrado por fluxo de exclusão — sem mudança.

**Testado manualmente no navegador:** confirmado que a tabela "Consolidado por situação do
beneficiário titular" mostra as 5 categorias (Servidor efetivo ativo: 4, Servidor inativo: 1,
Servidor comissionado: 0, Titular de pensão vitalícia: 1, Titular de pensão temporária: 1,
somando 7); confirmado que a ficha do servidor (`/admin/servidores/12345678`) mostra o badge
"Ativo" (não mais "Ativo no Sistema"). `npx tsc --noEmit` e `npm run build` limpos (só os 2
erros pré-existentes).

### 3.15 Correção — "Histórico de Pagamentos" renomeado para "Histórico de Comprovações"

**Contexto:** o sistema não tem confirmação de que o auxílio foi efetivamente pago em folha —
só evidência de comprovação apresentada e analisada. "Histórico de Pagamentos", "Pagas"/"Não
pagas"/"Total pago" e "Situação do pagamento" afirmavam, na prática, mais do que os dados
sustentam. Correção puramente semântica/de apresentação — **o motor de análise dos comprovantes
não foi alterado**.

**Arquivos:**
- `src/lib/fechamento-pagamento.ts` — `getHistoricoPagamentos`/`LinhaHistoricoPagamentos`/
  `FiltroHistoricoPagamentos` renomeados para `getHistoricoComprovacoes`/
  `LinhaHistoricoComprovacoes`/`FiltroHistoricoComprovacoes`; campos `pagas`/`naoPagas`/
  `totalPago` renomeados para `comprovadas`/`naoComprovadas`/`valorAprovado`. A fonte de dados
  (`getExtratoServidor`, `LinhaExtrato.houvePagamento`) não mudou — só o nome exposto por esta
  camada de apresentação.
- `src/routes/admin.relatorios.extrato.index.tsx` — título "Histórico de Comprovações";
  descrição e filtro "Situação da comprovação" (opções Comprovado/Não comprovado/Em análise, em
  vez de Pago/Não pago); tabela: Matrícula \| Servidor \| Competências \| Comprovadas \| Não
  comprovadas \| Em análise \| Valor aprovado \| Ação.
- `src/routes/admin.relatorios.extrato.$matricula.tsx` (drill-down individual, preservado sem
  mudança de lógica) — "Total pago no período" → "Valor aprovado no período"; coluna "Houve
  pagamento?" → "Comprovação aprovada?"; texto introdutório reescrito para não afirmar pagamento
  em folha; breadcrumb e link "Voltar" atualizados para "Histórico de Comprovações".
- `src/routes/admin.relatorios.index.tsx` — card da Visão Geral atualizado (nome e descrição).

**Estrutura final da tabela consolidada**: Matrícula \| Servidor \| Competências \| Comprovadas \|
Não comprovadas \| Em análise \| Valor aprovado \| Ação — exatamente a pedida. "Valor aprovado"
continua somando só competências com comprovação efetivamente aprovada pelo fluxo de análise
(`houvePagamento` — nome interno mantido por não alterar o motor de análise), nunca um valor
"aprovado mas não pago".

**Testado manualmente no navegador:** confirmado que `/admin/relatorios/extrato` mostra "Histórico
de Comprovações" com as colunas renomeadas (Comprovadas/Não comprovadas/Valor aprovado) e o
filtro "Situação da comprovação"; confirmado que o drill-down individual
(`/admin/relatorios/extrato/50001`) mostra "Valor aprovado no período" e "Comprovação aprovada?",
sem nenhuma menção a pagamento em folha; confirmado que o card na Visão Geral reflete o novo
nome. `npx tsc --noEmit` e `npm run build` limpos (só os 2 erros pré-existentes).

### 3.16 Correção final — padronização integral do vocabulário de Situação do Beneficiário Titular

**Contexto:** a §3.14 introduziu `situacaoBeneficiarioTitular` reaproveitando `SITUACOES_TITULAR`,
mas a própria constante (`form-options.ts`) tinha um valor divergente do resto do domínio —
`"Servidor inativo"`, e não `"Servidor efetivo inativo"` — o que fazia o vocabulário parecer uma
variação paralela em vez de exatamente as 5 categorias oficiais. Corrigido para que **todo** o
protótipo (requerimento de primeira inclusão, seeds de `servidoresList`, Visões Gerenciais) use
literalmente as mesmas 5 strings, sem nenhuma variação.

**Fonte única de verdade confirmada**: `SITUACOES_TITULAR` (`src/lib/form-options.ts`) — agora:
Servidor efetivo ativo, **Servidor efetivo inativo**, Servidor comissionado, Titular de pensão
vitalícia, Titular de pensão temporária. `src/routes/primeiro-acesso.tsx` já consumia esse array
via `.map()` para montar o `<select>` (nunca uma lista paralela hardcoded) — só a checagem
`isInativo` comparava contra a string antiga (`"Servidor inativo"`), corrigida para
`"Servidor efetivo inativo"`. `ServidorListItem.situacaoBeneficiarioTitular`
(`mock-data.ts`) já era tipado a partir do mesmo array (`(typeof SITUACOES_TITULAR)[number]`) —
nenhuma mudança de tipo necessária, só o valor do seed da Maria Oliveira, ajustado de
`"Servidor inativo"` para `"Servidor efetivo inativo"`.

**Arquivos:** `src/lib/form-options.ts` (valor da constante corrigido + comentário reforçando
que é fonte única de verdade); `src/routes/primeiro-acesso.tsx` (`isInativo` corrigido);
`src/lib/mock-data.ts` (seed da Maria Oliveira corrigido).

**Revisão de nomenclatura antiga/derivação incorreta — nada restante:**
- Busca por `"Servidor inativo"` no código-fonte não retorna mais nenhuma ocorrência (só
  `"Servidor efetivo inativo"`, a forma correta).
- `SituacaoFuncional`/`getSituacaoFuncional()` (o binário Ativo/Aposentado que fundia
  pensionista com aposentado) já não existem desde a §3.14 — confirmado, não foram
  reintroduzidos nesta correção.
- Visões Gerenciais, ficha administrativa do servidor e seeds usam exclusivamente
  `SITUACOES_TITULAR`/`situacaoBeneficiarioTitular` para situação do titular, e
  `ServidorListItem.status`/`StatusKey` exclusivamente para Status Pró-Saúde (Ativo/Inativo) —
  nenhum cruzamento indevido entre os dois encontrado.

**Testado manualmente no navegador:** confirmado que `/admin/relatorios/gerencial` mostra
"Servidor efetivo inativo" (não mais "Servidor inativo") na tabela de situação do titular;
confirmado que `/primeiro-acesso` (fluxo "Solicitação inicial de inclusão") mostra as mesmas 5
opções, com "Servidor efetivo inativo" no mesmo lugar — vocabulário idêntico nos dois pontos.
`npx tsc --noEmit` e `npm run build` limpos (só os 2 erros pré-existentes).

### 3.17 Exportação real (PDF/XLSX) — camada compartilhada + relatório-piloto (Consolidado por Operadora/Seguradora)

**Contexto:** pedido explícito do usuário — todo relatório administrativo efetivamente
implementado deve poder ser exportado em PDF e XLSX reais (não mock), refletindo os filtros
aplicados na tela (nunca só a página visual). Antes de propagar para os demais relatórios, o
usuário pediu um único relatório-piloto para validar tipografia/cabeçalho/tabela/rodapé/Excel:
**Visões Gerenciais → Consolidado por Operadora/Seguradora**. Os demais relatórios listados
abaixo **aguardam aprovação do template** antes de receber a mesma exportação.

**Identidade documental de referência**: `relatorio-de-seguradoras.pdf`/`.xlsx` (SISPRO),
fornecidos pelo usuário — usados só para a **forma** do documento (cabeçalho institucional,
título centralizado, tabela com cabeçalho destacado, paginação, estrutura do Excel), nunca para
copiar a interface visual do SISPRO nem suas colunas de negócio. As colunas exportadas são
sempre as do modelo de dados novo do Pró-Saúde (ex.: `Situação do Beneficiário Titular` com as 5
categorias reais, nunca o "Quantidade Ativos/Quantidade Inativos" do legado).

**Arquitetura (camada comum, reaproveitada por todos os relatórios):**
- `src/lib/relatorio-export.ts` — tipos (`RelatorioExportSpec<T>`, `ColunaExport<T>`,
  `LinhaTotalExport`), formatação de valor (`formatarValorExport`) e o único ponto que toca o
  DOM para disparar download (`baixarBlob`). Cada tela monta um `RelatorioExportSpec` a partir
  dos dados **que já calcula para a própria tabela** (mesmo array de linhas exibido, sem
  paginação) — nenhuma consulta/classificação/agregação nova só para exportar.
- `src/lib/relatorio-export-pdf.ts` — motor único de PDF (jsPDF + jspdf-autotable):
  cabeçalho institucional (`GOVERNO DO DISTRITO FEDERAL` / `SECRETARIA DE SEGURANÇA PÚBLICA` /
  `DEPARTAMENTO DE TRÂNSITO DO DISTRITO FEDERAL` + linha "PRÓ-SAÚDE — <origem>"), título
  centralizado, competência/filtros abaixo do título, tabela com cabeçalho repetido em toda
  página (`showHead: "everyPage"`), rodapé paginado (`Pró-Saúde` + `página/total`), paisagem
  automática quando há mais de 5 colunas (`decidirOrientacao`).
- `src/lib/relatorio-export-xlsx.ts` — motor único de XLSX (ExcelJS): mesmo cabeçalho
  institucional/título/filtros nas primeiras linhas (mescladas, centralizadas), linha de
  cabeçalho da tabela com preenchimento cinza, larguras de coluna por `ColunaExport.width`,
  formatos nativos de número/moeda/percentual (não texto), cabeçalho **congelado**
  (`sheet.views` com `state: "frozen"`) e **autofiltro** cobrindo cabeçalho + linhas de dados
  (nunca a linha de Total). Nenhuma coluna técnica/ID interno — só as colunas de `ColunaExport`.
- `src/components/ExportarRelatorio.tsx` — ação única de UI ("Exportar ▾" com PDF/Excel como
  itens do menu, nunca dois botões separados), com estado de carregamento
  ("Gerando PDF…"/"Gerando Excel…"). Os módulos pesados (jsPDF/autoTable/ExcelJS) são importados
  dinamicamente dentro dos handlers de clique (`import()`), para não inflar o bundle de cada
  tela que só usa o componente — confirmado no build: o chunk de `admin.relatorios.gerencial`
  caiu de ~2,77 MB para ~21 KB depois dessa mudança, com `relatorio-export-pdf`/
  `relatorio-export-xlsx` como chunks lazy próprios (664 KB / 2,08 MB, carregados só ao clicar).

**Bugs reais encontrados e corrigidos durante a validação do piloto** (via geração real de
arquivos, não só leitura de código):
- Nome de aba do Excel não pode conter `* ? : \ / [ ]` — o título "Consolidado por Operadora /
  Seguradora" quebrava a geração (erro do ExcelJS: caractere inválido no nome da aba). Corrigido
  com `nomeAbaValido()`, que sanitiza o título antes de usar como nome de aba.
- Autofiltro (`sheet.autoFilter`) cobria só a linha de cabeçalho (`A9:E9`), sem nenhuma linha de
  dado — o filtro aparecia no Excel mas não tinha o que filtrar. Corrigido para cobrir cabeçalho
  + todas as linhas de dados (nunca a linha de Total, que fica fora do filtro).

**Relatório-piloto implementado**: `admin.relatorios.gerencial.tsx`, tabela "Consolidado por
Operadora / Seguradora" — colunas exportadas: Operadora/Seguradora, Nº Titulares, Nº
Dependentes, Total de Beneficiários, % da Base (mais linha de Total) — exatamente as mesmas já
validadas na tela, sem `Quantidade Ativos/Quantidade Inativos` do SISPRO. Sem filtro nesta tela
hoje (`filtrosAplicados: []`); nome de arquivo `pro-saude_visao_operadoras_2026-09.{pdf,xlsx}`.

**Testado (geração real de arquivo, não só inspeção de código)**: PDF e XLSX gerados e
inspecionados byte a byte (`pdftotext`/leitura de PDF e `openpyxl` para o XLSX) — cabeçalho
institucional correto, título/filtros corretos, tabela com os 5 registros + Total, valores e
percentuais batendo com a tela; XLSX com aba nomeada corretamente, 6 linhas de mesclagem no
cabeçalho, cabeçalho da tabela com preenchimento cinza, formatos `#,##0`/`0.0%` nativos (não
texto), larguras de coluna aplicadas, cabeçalho congelado em `A10`, autofiltro em `A9:E13`
(cabeçalho + 4 linhas de dado, Total de fora). Testado também o clique real dos dois botões
("PDF"/"Excel (.xlsx)") na tela, sem erros de execução. `npx tsc --noEmit` e `npm run build`
limpos (só os 2 erros pré-existentes).

**Pendente de aprovação do usuário antes de propagar**: tipografia, cabeçalho, espaçamento,
tabela e rodapé do PDF; estrutura do XLSX. Só depois da aprovação o mesmo padrão (mesma
`RelatorioExportSpec`, mesmo `ExportarRelatorio`) deve ser aplicado a: Fechamento de Pagamento
(Adimplentes, Inadimplentes, Consolidado), Histórico de Comprovações, Documentação e Pendências,
Beneficiários/Contratos, e os demais blocos de Visões Gerenciais (Situação do Beneficiário
Titular, Faixa Etária). Ressarcimentos/Retroativos e o Comprovante de Rendimentos do Portal do
Servidor **não** recebem esta exportação administrativa (o primeiro por estar fora de escopo
nesta rodada; o segundo por ser documento individual do servidor, tratado separadamente — ver
§3.5).

### 3.18 Revisão de template (v2) + confirmação de fuso horário + propagação a todos os relatórios administrativos

**Contexto:** após aprovação funcional do piloto (§3.17), o usuário pediu uma última revisão de
template antes de propagar — 8 ajustes pontuais, sem alterar a arquitetura compartilhada — e só
então autorizou a propagação para os demais relatórios administrativos.

**Ajustes de template aplicados (v1 → v2 do PDF/XLSX, arquitetura inalterada):**
1. Hierarquia visual do PDF reorganizada para aproximar a organização documental do SISPRO
   (cabeçalho institucional → título → parâmetros → tabela) sem copiar o visual antigo:
   `desenharCabecalhoInstitucional()` agora desenha as 3 linhas institucionais em negrito (11pt),
   a linha "Pró-Saúde — <origem>" (9pt normal) e um filete cinza de separação antes do título.
2. **Bug real corrigido**: a linha de Total exibia `100` em vez de `100,0%` porque
   `formatarValorExport` era chamado sem o parâmetro `tipo` para os valores de `linhaTotal` (caía
   no branch numérico genérico). Corrigido passando `spec.colunas[i+1]?.tipo` explicitamente.
3. Novo bloco "Parâmetros do relatório" abaixo do título — `Competência: ...` quando aplicável,
   `Filtros: Todos` quando nenhum filtro está ativo (nunca uma lista vazia), ou a lista dos
   filtros realmente aplicados (`textoFiltros()`), e `Gerado em: <data/hora>`.
4. **Fuso horário confirmado explicitamente**: `formatarDataHoraGeracao()` passa
   `timeZone: "America/Sao_Paulo"` ao `toLocaleString`, garantindo horário de Brasília
   independentemente do timezone do servidor/navegador que gera o documento — verificado com
   `TZ=UTC node -e "..."` mostrando a conversão correta (08:00 UTC → 05:00 exibido) antes de
   autorizar a propagação, por pedido explícito do usuário.
5. Rodapé do PDF padronizado: `Pró-Saúde` à esquerda, `Página X de Y` à direita, em todas as
   páginas (`desenharRodape()`).
6. Cabeçalho da tabela confirmado repetindo em toda nova página (`showHead: "everyPage"`,
   já existente desde o piloto, sem alteração).
7. XLSX recebeu os mesmos metadados do PDF (título, competência/filtros, data/hora de geração)
   nas linhas iniciais mescladas, preservando autofiltro, congelamento de cabeçalho, larguras de
   coluna e tipos numéricos nativos já validados no piloto.
8. Nenhum logo/imagem inventado — o documento usa só texto/tabela; nenhum asset gráfico oficial
   do Pró-Saúde existe no projeto até o momento, então nenhuma imagem foi adicionada.

PDF aprovado como **template padrão de exportação** após esta revisão.

**Propagação — mesma arquitetura (`RelatorioExportSpec` + `ExportarRelatorio`), colunas e
filtros próprios de cada visão de origem (nenhuma tela forçada a ter a mesma tabela):**

| Relatório | Arquivo | Especificações de exportação | Filtros refletidos |
|---|---|---|---|
| Fechamento de Pagamento — Adimplentes | `admin.relatorios.pagamentos.tsx` | `specAdimplentes` — Matrícula, Nome, Situação do Vínculo, Competência de Referência, Valor Aprovado | Vínculo (Ativos/Inativos) |
| Fechamento de Pagamento — Inadimplentes | idem | `specInadimplentes` — Matrícula, Nome, Valor Relacionado à Competência, Situação, Motivo, Observação NURFI (nunca reduzido a 2 campos) | Vínculo |
| Fechamento de Pagamento — Requer Análise | idem | `specRequerAnalise` — Matrícula, Servidor, Competência, Pendência/Motivo, Tempo Aguardando | Vínculo |
| Histórico de Comprovações | `admin.relatorios.extrato.index.tsx` | `specExport` — Matrícula, Servidor, Competências, **Comprovadas**, **Não Comprovadas**, **Em Análise** (nunca "Pagas/Não pagas"), Valor Aprovado | Ano, Competência, Situação, Vínculo, Busca |
| Documentação e Pendências | `admin.relatorios.documentacao.tsx` | `specExport` — Beneficiário/Dependente, Documento, Status, Prazo/Vencimento, Origem, Última Solicitação, Solicitado Por, Qtd. Solicitações | Status |
| Beneficiários/Contratos | `admin.servidores.index.tsx` | `specExport` — Processo SEI, Servidor, Operadora/Associação, Dependentes, Valor Plano, Auxílio Previsto, Situação | Busca, Status, Associação, Operadora, Situação financeira, Só com pendência |
| Visões Gerenciais — Situação do Beneficiário Titular | `admin.relatorios.gerencial.tsx` | `specSituacaoTitular` — Situação do Beneficiário Titular, Nº Titulares, % da Base | — |
| Visões Gerenciais — Faixa Etária | idem | `specFaixaEtaria` — Faixa Etária, Titulares, % da Base (deliberadamente **sem** as colunas "Dependentes"/"Total" da UI, que hoje são placeholder `—` sem dado calculável real) | — |

Também nesta rodada, o botão mock **"Exportar lista (.xlsx)"** do menu de ações de
`admin.servidores.index.tsx` (`AcaoMenu`) foi **removido**, substituído pelo botão real de
exportação no cabeçalho da tela — evitando duas ações de exportação divergentes na mesma tela
(uma real, uma mock).

**Testado (regressão em navegador, uma tela por vez)**: clique real em "Exportar → PDF" e
"Exportar → Excel (.xlsx)" nas 8 especificações acima (incluindo o caso de 0 registros na aba
Inadimplentes de uma competência sem inadimplentes, confirmando que exportação de dataset vazio
não quebra), com um listener de `error`/`unhandledrejection` instalado na página confirmando
ausência de exceções em todos os casos. `npx tsc --noEmit` e `npm run build` limpos (só os 2
erros pré-existentes, não relacionados) após a propagação completa.

**Fora desta propagação, propositalmente**: Ressarcimentos/Retroativos (ainda sem tela/
levantamento específico — ver §4) e Comprovante de Rendimentos do Portal do Servidor (documento
individual do servidor, não um relatório administrativo — ver §3.5).

**Aguardando validação final do usuário antes de commit** — nenhum commit foi feito nesta rodada
de propagação.

### 3.19 Exportação real (PDF/XLSX) do Comprovante de Rendimentos — Portal do Servidor

**Contexto:** pedido explícito do usuário — o Comprovante de Rendimentos (§3.5) não é só tela de
consulta: o servidor precisa gerar um documento formal dos valores de auxílio recebidos, para uso
na declaração de Imposto de Renda. Reaproveita integralmente a camada compartilhada de exportação
já criada para os relatórios administrativos (§3.17/§3.18) — **nenhum segundo motor de PDF/XLSX
foi criado**. Esta exportação é exclusiva do Portal do Servidor e **não gera nenhum relatório
administrativo equivalente**.

**Pequena generalização da camada compartilhada (não duplicação):** `RelatorioExportSpec` ganhou
3 campos genéricos, reaproveitáveis por qualquer relatório futuro que precise deles, e já
consumidos pelos dois motores (`relatorio-export-pdf.ts`/`relatorio-export-xlsx.ts`):
- `rotuloCompetencia?: string` — rótulo customizável para o campo `competencia` (aqui,
  "Ano-calendário" em vez do "Competência" padrão dos relatórios mensais).
- `identificacao?: { label: string; valor: string }[]` — bloco de identificação exibido entre o
  título e os parâmetros (aqui, Nome/Matrícula/CPF do titular), inexistente nos relatórios
  administrativos agregados.
- `ocultarLinhaFiltrosSeVazia?: boolean` — omite a linha "Filtros: Todos" quando não há filtros
  reais e a spec não os usa (documento individual, onde "filtros" não é um conceito aplicável) —
  se houver filtros de fato aplicados, a linha aparece normalmente independente da flag.

**Arquivos:** `src/routes/servidor.comprovante-rendimentos.tsx` (spec de exportação + botão
`ExportarRelatorio`); `src/lib/fechamento-pagamento.ts` (renomeação de `valorPago` para
`valorRecebido` em `ComprovanteRendimentos`, sem alterar o cálculo).

**Conteúdo do documento exportado:** identificação institucional (mesmo cabeçalho dos demais
relatórios) → título "Comprovante de Rendimentos — Pró-Saúde" → Nome/Matrícula/CPF → linha
"Ano-calendário: <ano>" (sem linha de filtros, por não fazer sentido num documento individual) →
"Gerado em: <data/hora em America/Sao_Paulo>" → tabela Mês/Competência × Valor do Auxílio
Recebido → linha "Total recebido no ano" → rodapé "Pró-Saúde" / paginação, mesmo padrão dos
demais relatórios. Reage imediatamente à troca do seletor de Ano-calendário: `comprovante`/
`specExport` são recalculados a cada renderização a partir do estado `ano` (nenhum cache/memo
desatualizado), então a exportação sempre reflete o ano selecionado no momento do clique.

**Nomenclatura corrigida:** "Valor pago" (tela e exportação) virou **"Valor do Auxílio
Recebido"** — o campo `valorPago` de `ComprovanteRendimentos.linhas` foi renomeado para
`valorRecebido` (única outra referência era esta própria tela).

**Limitação de dados sinalizada, não resolvida (por pedido explícito do usuário — "não invente
essa equivalência"):** o valor exibido/exportado como "recebido" vem de
`detalhe.classificacao === "adimplente"` (comprovante **aprovado** pela GERDAB na competência) —
o protótipo **não tem** nenhum dado de confirmação de repasse efetivo em folha/conta, separado da
aprovação. É a mesma limitação já registrada para o Histórico de Comprovações (§3.15/§3.16:
"o sistema não confirma que o auxílio foi efetivamente pago em folha"). "Aprovado" é usado aqui
como melhor proxy disponível para "recebido" — não uma confirmação real de repasse. Uma nota
explicando essa limitação foi adicionada **só na tela** (nunca no documento exportado, para não
comprometer a leitura de um documento formal): "Os valores acima refletem comprovantes aprovados
pela GERDAB nesta competência. Este protótipo ainda não confirma o repasse efetivo em folha/conta
separadamente da aprovação." Resolver isso de verdade (ex.: um evento real de "repasse
processado", vindo de um sistema de folha) é trabalho futuro, fora desta rodada.

**Testado (geração real de arquivo, via script Node espelhando exatamente os motores atuais):**
PDF e XLSX gerados com um ano-calendário de 12 competências (incluindo um mês sem recebimento,
para confirmar `R$ 0,00`/`—` sem quebrar o total) e inspecionados byte a byte — PDF com
identificação/ano-calendário corretos e **sem** a linha "Filtros: Todos" (confirmando
`ocultarLinhaFiltrosSeVazia`); XLSX com nome de aba truncado corretamente (título tem mais de 31
caracteres), autofiltro cobrindo cabeçalho + 12 linhas de dado (excluindo a linha de Total),
cabeçalho congelado, formato de moeda nativo, e sem a linha de filtros nas células mescladas.
Testado também o clique real dos botões "PDF"/"Excel (.xlsx)" na tela (`/servidor/comprovante-
rendimentos`), sem erros de execução. Layout mobile conferido via captura de tela (375×812): o
botão "Exportar" quebra para uma nova linha do cartão sem sobrepor outros elementos. `npx tsc
--noEmit` e `npm run build` limpos (só os 2 erros pré-existentes).

**Aguardando validação visual do usuário antes de commit** — nenhum commit foi feito nesta
implementação.

### 3.20 Ressarcimento Retroativo e Evoluções do Pró-Saúde — ata 22/09/2026 (visão geral)

**Contexto:** a ata de 22/09/2026 fecha o que a seção 4 abaixo mantinha como Fora de Escopo
("Ressarcimentos/retroativos") e pede, além disso, uma série de evoluções transversais do Módulo
de Relatórios (matrícula, fechamento automático, histórico de relatórios, modelos por associação,
exportação de Servidores no Teto). Implementado em 11 fases (0 a 10), plano completo em
`/Users/User/.claude/plans/ol-como-fa-o-para-atomic-sun.md` (Plano v3). As seções 3.21 a 3.30
documentam cada fase; esta seção só resume o que muda na estrutura já registrada acima.

**O retroativo leve legado já documentado no Módulo de Pagamento (`Comprovante.isRetroativo`,
status `retroativo_*`, seção 3.12 de `MODULO_PAGAMENTO.md`) permanece intacto como está — nenhum
dado ou status legado foi apagado.** Ele deixou de ser o caminho de entrada para novas
competências passadas (ver 3.27) e passou a existir só como referência histórica simulada,
convivendo com o módulo novo sem se fundir com ele.

**Arquivos novos principais desta série de fases**, para referência cruzada rápida das seções
seguintes: `src/lib/base-institucional.ts`, `src/lib/dias-uteis.ts`, `src/lib/auditoria.ts`,
`src/lib/ressarcimento-retroativo.ts`, `src/lib/retroativo-fluxo.ts`, `src/lib/planilha-retroativa.ts`,
`src/lib/consolidacao-export.ts`, `src/lib/origem-comprovacao.ts`, `src/lib/massa-demonstracao.ts`,
`src/lib/fechamento-export.ts`; rotas `admin.retroativos`, `admin.relatorios.retroativos`,
`admin.relatorios.consolidacoes`, `admin.planilhas.$id`, `associacao.retroativo`,
`servidor.retroativo.novo`, `admin.relatorios.pagamentos_.historico`; componentes
`RetroativosNav`, `RessarcimentoRetroativoBloco`, `ComprovacaoPelaAssociacaoAviso`,
`SecaoExpansivel`.

### 3.21 Fase 0-1 — Fundações e motor do Ressarcimento Retroativo

**Regra funcional (decisão fechada):** o novo módulo cobre duas origens de solicitação —
`individual` (servidor titular, pelo Portal) e `associacao` (planilha retroativa enviada pela
associação, seção 3.25). Cada solicitação tem N competências, cada uma com estado próprio
(`em_analise | aprovado | negado` para origem individual; `habilitado | não habilitado` para
origem associação) — decisão **independente por competência**, nunca uma decisão só para a
solicitação inteira. Valor Pago (contracheque) e Valor Devido são sempre apurados/validados pela
GERDAB, nunca vindos do cadastro atual nem de `calcularReembolso` (fórmula do Fechamento
ordinário, seção 3.1 — as duas fórmulas nunca se misturam). Valor a Ressarcir só existe depois do
Valor Devido validado, nunca negativo.

**Limitação de protótipo (não é regra de negócio):** a "base institucional segura" que resolve
CPF→matrícula é simulada (`base-institucional.ts`) cruzando os dois mocks já existentes
(`servidoresList`, `beneficiariosPagamento`) — única exceção autorizada ao isolamento entre esses
dois datasets. "Dia útil" é seg-sex sem calendário oficial de feriados (`dias-uteis.ts`) — ver
pendência na seção 5.

**Pendência, não decisão fechada** (achado da auditoria de 27/09/2026 — a frase original desta
seção rotulava isso incorretamente como "decisão fechada"): o motor assume "um motivo por
solicitação" (não por competência) como suposição do protótipo, ainda **não validada** em
detalhe com a stakeholder — ver seção 5.

### 3.22 Fase 2-3 — Portal do Servidor e Análise da GERDAB por competência

O servidor informa motivo, justificativa, competências e documentos por competência
(`servidor.retroativo.novo.tsx`) — **nunca** Valor Pago, Valor Devido, Mês/Ano de Pagamento ou
matrícula (esses são de apuração exclusiva da GERDAB). A GERDAB (`admin.retroativos.tsx`, "Fila de
análise") registra Valor Pago, valida Valor Devido, marca contracheque conferido, e decide
Aprovado/Negado por competência (origem individual) ou Habilitado/Não habilitado (origem
associação, seção 3.26) — um único gate financeiro por origem, nunca os dois exigidos ao mesmo
tempo para o mesmo registro. `correcao_solicitada` não existe neste fluxo novo (não sustentado
pelos requisitos) — permanece como pendência, não implementado por suposição.

### 3.23 Fase 4 — Relatório Financeiro Retroativo (NURFI) + exportação

**Regra fechada:** colunas oficiais `Matrícula | Nome | Mês/Ano Pagamento | Valor Pago | Valor
Devido | Valor a ser Ressarcido | Observação`; uma linha por competência, nunca consolidando
meses; abas Ativos/Inativos separadas; PDF = XLSX = tela, via `RelatorioExportSpec`/
`ExportarRelatorio` (nenhuma engine nova). **Matrícula substitui CPF** neste relatório (decisão
fechada da ata) — CPF permanece no cadastro e nas telas internas. Regra de entrada: só registros
autorizados (aprovado, origem individual; habilitado, origem associação) compõem o relatório.
Titular sem matrícula localizada na base institucional simulada → **pendência cadastral**,
retido fora do relatório mas rastreável na fila (`getSituacaoConsolidacao().retidasPorCadastro`).
Pago = Devido → resolvido/rastreável, mas **excluído** da Consolidação/NURFI (Ressarcir = R$
0,00); Pago \< Devido → só a diferença compõe a Consolidação; Pago \> Devido → divergência, bloqueia
a autorização.

**UX** (revisão pós-implementação inicial): nomes de aba fixados como **Fila de análise |
Consolidação | Histórico** (`RetroativosNav`); "Selecionar todos" na Consolidação atua só sobre os
registros visíveis/filtrados no momento (nunca a base inteira); "Exportar prévia" (sem tirar da
fila) é distinto de "Gerar relatório" (com confirmação explícita listando o que sai da
Consolidação); "Restaurar dados de demonstração" é **rótulo exclusivo do protótipo**, nunca um
requisito de produção.

### 3.24 Fase 5 — Modelos por associação (ASSEFAZ/ASSETRAN)

Modelo de planilha (ordinária e retroativa) determinado pela associação autenticada, não
escolhido por ela: ASSEFAZ usa a coluna final "Nome do Plano"; ASSETRAN usa "Operadora do Plano"
(padrão já existente, inalterado). Os modelos reais fornecidos pela stakeholder foram usados só
como **referência de conteúdo**, nunca como estrutura literal a reproduzir (decisão explícita do
usuário) — a estrutura de colunas é a já definida no plano (seção "Regras funcionais" acima).

### 3.25 Fase 6 — Retroativo das Associações + vínculo Associação × Titular

Planilha retroativa da associação (upload → validação em 2 camadas → envio) consolida as linhas
por **Titular + Competência** num único registro financeiro (dependentes só em `composicao`,
nunca linha própria) — mesma unidade financeira já usada na planilha ordinária (seção 3.26).
**Validação defensiva acrescentada durante a fase:** cada titular informado precisa pertencer,
segundo a base institucional simulada, à associação que está enviando (`validarVinculoTitularAssociacao`)
— um titular vinculado a outra associação (ou sem associação cadastrada) é rejeitado linha a
linha, sem inferir ou corrigir o vínculo automaticamente.

**Regra de origem (correção durante a fase):** servidor vinculado a uma Associação responsável
não tem acesso ao envio individual de comprovante nem ao retroativo individual pelo Portal —
comprovação (ordinária e retroativa) é sempre pela Associação (`origem-comprovacao.ts`,
`ComprovacaoPelaAssociacaoAviso`). A validação de duplicidade titular/competência dentro do motor
(`ressarcimento-retroativo.ts`) permanece só como proteção defensiva, nunca como fluxo esperado de
negócio.

### 3.26 Fase 7 — Conferência individual das planilhas (ordinária e retroativa)

**Regra fechada (Opção B — habilitação explícita):** registros de uma planilha apta para análise
nascem **marcados/habilitados** (☑) — não é aprovação de pagamento, é só o ponto de partida da
conferência; a GERDAB desmarca exceções (justificativa obrigatória, histórico append-only,
reabilitação sem apagar a decisão anterior). Só registros habilitados compõem Fechamento,
Relatório Retroativo e exportações NURFI. **Validação de arquivo ≠ autorização financeira**: uma
planilha "apta para análise" nunca equivale, por si só, a estar 100% habilitada.

Revisão de UX pós-Fase 6: status simplificado para só **"Em análise"** (sem o estado intermediário
"apta para análise" na etiqueta visível); tela de conferência em página cheia (não mais modal —
`AnalisePlanilhaModal` removido, substituído por `admin.planilhas.$id.tsx`); seleção em lote
adicionada. Para a planilha **ordinária**, o modelo final ficou mais simples que a Opção B da
retroativa: seleção **por linha** (não por titular), uma única ação "Confirmar análise" (sem o
gate duplo aprovar-planilha/habilitar-titular), status interno inalterado, só o rótulo mudou para
"Análise concluída" (`AnaliseFinanceiraPlanilha`, `confirmarAnaliseFinanceira`).

### 3.27 Integração do retroativo leve legado ao novo módulo (e sua simplificação)

Levantamento prévio (read-only) confirmou que o retroativo leve (`Comprovante.isRetroativo`,
status `retroativo_*`) segue ativo em `getExtratoServidor`/Histórico de Comprovações/Fechamento, e
a decisão do usuário foi **integrar em etapas, sem excluir dados/status legados**: o módulo novo
vira a única porta de entrada visível para competências passadas (dropdown de
`servidor.pagamentos.enviar.tsx` não oferece mais competências fechadas livremente); Histórico de
Comprovações e Fechamento passam a também refletir o resultado do módulo novo
(`getResultadoRetroativoIndividual`, consultado antes da lógica legada em
`classificarTitularNaCompetencia`); as regras já existentes de Consolidação (Pago=Devido excluído,
Pago\<Devido só a diferença) foram preservadas, nunca reinventadas.

**Ajuste posterior, explícito do usuário:** por se tratar de um protótipo com dados simulados,
essa integração foi **simplificada** — removida a lógica de "reconciliação" entre os dois fluxos
(`getCompetenciasComRegistroLegado`, guard de duplicidade contra o legado) por ser mais elaborada
do que o protótipo precisa; revertida uma alteração de status de um comprovante legado
(`comp004`) que havia sido mudada só por causa de uma reorganização de abas — **dado mockado não
deve mudar por causa de navegação**. Documentado explicitamente no código que uma migração real de
registros legados para produção é decisão de produção, fora do escopo deste protótipo.

### 3.28 Fase 8 — Exportação de Servidores no Teto Familiar

Exportação PDF/XLSX (`ExportarRelatorio`) da lista já existente `getSituacaoTeto().servidoresNoTeto`
em Visões Gerenciais (`admin.relatorios.gerencial.tsx`) — mesmos dados da tela, sem cálculo novo
em `visoes-gerenciais.ts`. Único filtro da tela (busca por nome/matrícula) refletido também na
exportação. Massa simulada ampliada em 1 servidor (Ana Beatriz Ferreira) para demonstrar mais de
um servidor no teto.

### 3.29 Fase 9 — Matrícula no Relatório de Pagamento + Fechamento automático

**Duas mudanças na mesma tela já documentada na seção 3.1 (Fechamento de Pagamento) — leia esta
seção como atualização daquela:**

1. **Matrícula substitui CPF** na grade e nas 3 exportações do Fechamento de Pagamento (decisão
   da ata, mesma já aplicada ao Relatório Retroativo na seção 3.23). Origem individual já
   carregava matrícula própria; origem associação passou a resolvê-la via `getMatriculaPorCpf`
   (mesma base institucional simulada da seção 3.21). CPF permanece no detalhamento por
   integrante do grupo familiar (não é o identificador oficial do relatório).
2. **Fechamento automático substitui o botão manual "Fechar competência"** documentado na seção
   3.1 (`FechamentoPagamento`, `podeFecharCompetencia()` — ambos removidos). O ciclo permanece
   vigente até o fim do 2º dia útil do mês seguinte à competência; a partir do 3º dia útil,
   encerra sozinho (`getStatusFechamentoAutomatico`, reaproveitando `dias-uteis.ts` da seção
   3.21) — **nunca persistido**, sempre recomputado a partir da data de referência (real, ou
   simulada só para demonstração via o controle "Data simulada (protótipo)" na própria tela).
   "Requer análise" continua **não bloqueando** e **não sendo classificado** pelo fechamento —
   confirma, agora como regra automática, a mesma recomendação que já estava pendente de
   confirmação na seção 3.1/seção 5.
3. **Direcionamento efetivo ao ciclo seguinte, implementado no envio do servidor**
   (`servidor.pagamentos.enviar.tsx`): um envio ordinário da competência aberta, feito a partir do
   3º dia útil, é gravado (`Comprovante.competencia`) já no ciclo seguinte — com aviso explícito
   ao servidor antes da confirmação — em vez de só um indicador informativo. Continua sendo um
   envio **ordinário** (não vira "retroativo", sem justificativa nem aprovação especial). Um
   registro que já existia (em qualquer estado, inclusive "Requer análise") no momento da virada
   **nunca** é movido, reclassificado, aprovado, recusado ou excluído automaticamente — permanece
   como estava; o que fazer com ele depois da virada é pendência explícita, não resolvida (seção
   5).

### 3.30 Fase 10 — Histórico de Relatórios (Fechamento de Pagamento)

Snapshot **imutável** do relatório de Fechamento de Pagamento gerado para o NURFI
(`SnapshotFechamentoPagamento`, `gerarRelatorioFechamento`) — mesmo padrão já usado no Histórico
de Consolidações do Retroativo (seção 3.23): consulta posterior nunca recalcula com dados atuais.
Só **Adimplente**/**Inadimplente** são "aptos para envio ao NURFI" — a mesma distinção de sempre
entre os 3 estados de classificação (seção 3.1), nenhuma regra financeira nova; "Requer análise"
nunca compõe um relatório gerado, mas fica disponível para um relatório posterior da mesma
competência assim que resolvido. Um registro que já entrou em qualquer relatório de uma
competência não pode entrar de novo (evita duplicidade entre relatórios da mesma competência).
Geração habilitada só depois do encerramento automático (seção 3.29) — gerar o relatório nunca é
uma forma alternativa de fechar/reabrir a competência.

**Múltiplos relatórios por competência são uma possibilidade de contingência, não o fluxo
operacional principal** — o esperado é normalmente um único relatório por competência, contendo
todos os registros aptos naquele momento; um segundo relatório só existe para cobrir registros que
ficaram de fora do primeiro por estarem "Requer análise" e terem sido resolvidos depois.

Tela nova `/admin/relatorios/pagamentos/historico` (lista → detalhe read-only, abas
Adimplentes/Inadimplentes + filtro Vínculo → exportação PDF/XLSX pela mesma
`RelatorioExportSpec`), separada do Histórico do Retroativo (que continua em
`/admin/relatorios/consolidacoes`, sem alteração). Nota técnica de implementação: o arquivo de
rota precisou ser nomeado com a convenção "não aninhada" do TanStack Router
(`admin.relatorios.pagamentos_.historico.tsx`) para não ser engolido pelo layout da rota-pai
`admin.relatorios.pagamentos.tsx` (que não renderiza `<Outlet/>`) — sem efeito na URL pública.

**Superado por esta fase:** o storage `FechamentoPagamento`/`salvarFechamentoPagamento`/
`getFechamentoPagamento`/`invalidarFechamentoPagamento` (seção 3.1) foi removido — substituído
pelo par `getStatusFechamentoAutomatico` (estado, nunca persistido) + este novo snapshot
(conteúdo, persistido e imutável).

### 3.31 Relatório NUPLA e novo Dashboard GERDAB

O Relatório de Movimentações do Pró-Saúde (NUPLA, `/admin/relatorios/nupla`), o novo Dashboard
GERDAB, o tema escuro e o sino de notificações do Admin estão documentados em
`docs/DASHBOARD_GERDAB_NUPLA_TEMA_NOTIFICACOES.md`. A camada de exportação (`relatorio-export*.ts`)
ganhou os campos opcionais `gruposCabecalho`, `notas` e `nomeAba`, sem efeito sobre os relatórios
existentes. O Dashboard foi posteriormente evoluído (redesenho, expansões padronizadas, contadores e modais de notificação,
fila de solicitações documentais complementares); o estado atual está **somente** naquele documento (§2 e §4).

### 3.32 Relatório de Ressarcimento de Negociações

O relatório de ressarcimento das **negociações** de débitos de servidores (parcelas com quitação manual confirmada, emissões em
snapshot imutável, exportação PDF/Excel e histórico) é acessível pela Central de Relatórios
(`/admin/relatorios/negociacoes`, card "Ressarcimento de Negociações") e pela aba "Relatório de ressarcimento" do módulo
Negociações — **mesma implementação e mesma fonte de dados**. Está documentado em `docs/MODULO_NEGOCIACOES.md` (seção 6). O menu
Exportar do histórico usa o novo modo opcional `flutuante` do `ExportarRelatorio` (portal + posição fixa), sem efeito sobre as telas
existentes.

### 3.33 Relatório de Alterações (NURFI) — `/admin/relatorios/alteracoes`

> **Legenda de confiabilidade:** **[Confirmado]** = regra definida pelo responsável do produto/GERDAB ou extraída de norma;
> **[Hipótese]** = adotada no protótipo, **depende de validação com a GERDAB**; **[Demonstrativo]** = dado fictício;
> **[Limitação]** = restrição técnica do protótipo.

**Objetivo.** Comunicar ao NURFI as movimentações administrativas e financeiras de **titulares e de seus grupos familiares** (inclusão, reinclusão, alteração de valor, mudança e reajuste de plano, inclusão/exclusão/reinclusão de dependente). É **comunicação administrativa**: gerar o relatório **não altera** cadastro, valores, comprovantes, requerimentos nem pagamentos, não suspende nem exclui beneficiários e não cria documentos no SEI **[Confirmado]**. Nem toda movimentação muda o ressarcimento: uma reinclusão por comprovante, por exemplo, é comunicada mesmo sem alteração de valor **[Confirmado]**. O Relatório de Suspensões tem seção própria (§3.34). Negociações **não** fazem parte deste relatório.

**Perfis [Confirmado].** Analista e Gerência usam tudo; **Servidor** e **Associação** veem "Acesso restrito" e o cartão **não aparece** na Central. Regra única `ehPerfilGerdab` (`use-admin-role.ts`), usada pela guarda das rotas e pela Central (compara o identificador técnico `prosaude_role`, nunca o nome exibido). **[Limitação]** não há sessão real.

**Arquivos:** `src/lib/relatorio-alteracoes.ts` (modelo, auditoria, observação, pendências), `fontes-alteracoes.ts` (contrato das fontes, fontes **reais** e **demonstrativas isoladas**), `relatorio-alteracoes-sugestoes.ts` (identificação, valor sugerido e impacto financeiro), `relatorio-alteracoes-geracao.ts` (revisão, consolidação, emissão, exportação), `massa-demonstracao-alteracoes.ts` (ambiente demonstrativo e restauração), `emissoes-relatorio.ts` (motor genérico, **sem alteração**), `cadastro-servidores-busca.ts` + `SeletorServidorCadastral.tsx` (pesquisa de servidores, compartilhada com Suspensões), `FluxoEmissaoAlteracoes.tsx`, `admin.relatorios.alteracoes.tsx`. Chaves: `relatorioAlteracoes`, `relatorioEmissoes`, `ambienteDemoAlteracoes`.

#### Fluxo operacional
1. **Selecionar a competência de referência e a de pagamento** na tela principal. O pagamento **começa vazio** e nunca é presumido como "mês seguinte" (só é pré-selecionado quando todos os registros ativos da referência já têm o mesmo pagamento). **Buscar e preencher registros**, **Incluir alteração** e **Exportar relatório** exigem os dois parâmetros.
2. **Buscar e preencher registros:** consulta as fontes do ambiente ativo e **insere na tabela**, em **Identificada** (Conferir), as movimentações da competência de referência selecionada, com o pagamento selecionado. Mostra um **resumo compacto** ("N movimentações identificadas… X incluídas para conferência, Y já existentes") e o detalhamento por fonte fica **recolhido** em "Ver detalhes". Idempotente: nunca duplica, nunca recria sugestão descartada, nunca altera registro confirmado, descartado ou editado. O que as fontes apontam para outras competências **não é inserido** (apenas informado).
3. **Conferir:** diálogo com competências do relatório (somente leitura), servidor (pesquisa), movimentações, Valor NURFI e observação; descartar (com justificativa) e reabrir.
4. **Confirmar** (Pronto = confirmado e sem pendência impeditiva).
5. **Inclusão manual** ("Incluir alteração"): pesquisa o titular por nome ou matrícula; preenche dados do cadastro sem alterá-lo; nasce Identificada.
6. **Exportar relatório** (revisão → pré-visualização → confirmação → emissão concluída; PDF e Excel) e **Histórico**.

#### Registro, movimentações e dependentes
Um registro = titular (nome e **matrícula**), vínculo, origem de pagamento, competências de **referência** e de **pagamento**, **movimentações** (natureza + motivo), Valor NURFI (confirmado), valor **sugerido**, observação, origem, histórico append-only. Naturezas: Incluir, Reincluir, **Alterar valor**, **Mudança de plano**, **Reajuste de plano**, Inclusão/Exclusão/Reinclusão de dependente e "A conferir" (a GERDAB classifica). **"Alterar valor" só existe quando o ressarcimento final mudou**; sem mudança vale a natureza efetiva (reajuste, mudança de plano) **[Confirmado]**. Não existe tipo "alteração sem impacto financeiro".
O relatório é **por grupo familiar, uma linha por titular**: movimentações de dependentes ficam na linha do titular; **nunca há linha, matrícula ou Valor NURFI de dependente**, e o nome do dependente **não** é exigido para emitir (campo opcional por movimento; fora do cadastro fica "a validar" e não bloqueia).
A **competência de efeito** deixou de ser solicitada e de bloquear; valores já gravados são preservados (somente consulta).

#### Fontes (somente leitura) e identificação automática
`fontes-alteracoes.ts` define **um contrato de leitura**; o mesmo código de identificação roda sobre as **fontes reais** (leitura dos módulos, sem alterá-los) ou sobre as **demonstrativas** (fictícias, em memória). Resultado sempre "Identificada": **nenhuma sugestão é movimentação aprovada**.
| Fonte | O que sustenta a sugestão | Resultado |
|---|---|---|
| Comprovantes individuais | Decisão `valor_cadastral_atualizado` da GERDAB, comprovante aprovado; divergência justificada ou operadora divergente | Alterar valor / A conferir |
| Requerimentos de associação | Decisão `aprovado` na versão vigente | Incluir; inclusão de dependente; mudança de plano (A conferir, "Mudou de plano"); exclusão (A conferir, ou exclusão de dependente quando o requerimento o informa) |
| Planilhas das associações | Duas planilhas consecutivas aprovadas | Indícios, sempre **A conferir** |
| Ressarcimentos de meses anteriores | Competência aprovada, origem individual, motivo de dependente | Dependente incluído/reincluído |
| Histórico de Fechamento | Inadimplente → adimplente | A conferir (possível reinclusão) |
| Movimentações registradas | Natureza e motivo informados na origem | **Só na demonstração** (não existe fonte real) |
Dashboard/NUPLA e Negociações **não** são consultados.

#### Valor NURFI — sugerido × confirmado
O Valor NURFI é o **ressarcimento final do grupo familiar na competência de referência** (não a diferença, não a soma por movimentação) **[Confirmado]**. **Nenhuma fórmula é criada aqui**: o valor **sugerido** é o `valorRessarcir` que o **Fechamento de Pagamento** já apura para o titular (teto familiar e 90% já aplicados por `calcularReembolso`, inalterada). Só há sugestão quando: o titular corresponde, a competência é a de referência, o Fechamento o classifica como **adimplente** (validado), não é valor de retroativo (diferença) e não diverge do histórico gravado. Caso contrário o campo **fica pendente**, com o motivo: **valor não disponível**, **ainda não validado** ou **valores divergentes** (nunca valor cadastrado, mensalidade bruta ou estimativa).
- O valor sugerido aparece na tabela ("Sugerido") e na conferência, mas o registro **continua em Conferir**. **Salvar rascunho não o grava.** "Confirmar análise" aceita o sugerido; **alterá-lo exige justificativa** e fica na auditoria (a sugestão original permanece no registro).
- Nova busca **não** sobrescreve valores confirmados nem toca registros descartados; a sugestão é gravada só na criação do registro.
- **Impacto financeiro:** compara o resultado da competência com o do mês anterior no histórico de Fechamento. Movimentação de dependente ou mudança de plano que **mudou** o ressarcimento vira "Alterar valor" com o motivo; que **não mudou** (ex.: já no teto) permanece com sua natureza ("Incluiu dependente(s).", "Mudou de plano.", "Reajuste do plano.") e **não é descartada**. Sem histórico anterior nada é reclassificado.
- Valores diferentes para o mesmo titular na mesma combinação **bloqueiam** a emissão até a conferência (nenhum é escolhido automaticamente).

#### Observação NURFI
Gerada pelas movimentações e seus **motivos comprovados na fonte**; sempre editável. Padrão: "Alterar valor. Reajuste do plano.", "Reincluir. Apresentou comprovante de pagamento.", "Incluir. Apresentou nova proposta.". **Texto só com a natureza genérica ("Alterar valor.", "Incluir.", "Reincluir.") não basta**: o registro novo fica **pendente de complementação** ("Complemente a observação NURFI"). **Nenhum motivo é inventado.** Registros anteriores não são exigidos retroativamente.
**Consolidação por titular:** mesma combinação referência × pagamento × origem → **uma linha**; as observações são reunidas em ordem estável (incluir/reincluir, alterar valor, plano, dependentes), sem repetir frases e preservando todas as movimentações. Ex.: "Reincluir. Apresentou comprovante de pagamento. Alterar valor. Reajuste do plano."

#### Revisão, emissão e histórico (emissões independentes)
Fluxo: Revisão → Pré-visualização → Confirmação → Emissão concluída. **Pronto** = confirmado e sem pendência impeditiva (nome/matrícula, vínculo, origem, competências, natureza classificada, observação suficiente, Valor NURFI confirmado). Registros com **pagamento diferente** do relatório ficam fora, com aviso, e **nunca são corrigidos**; para emiti-los seleciona-se o outro pagamento e emite-se um relatório separado. Cada emissão tem **número sequencial por competência de referência** e **snapshot imutável**; reemissão de registro já emitido exige confirmação explícita de duplicidade; nada edita ou apaga emissões anteriores. O **Histórico** lista as emissões com Visualizar, PDF e Excel, sempre a partir do snapshot.

#### Exportação (PDF e Excel)
Mesmo motor de exportação do Relatório de Suspensões. Seções **Ativos/Inativos × Boletos/ASSEFAZ/ASSETRAN** (vazias não impressas); colunas **Matrícula, Nome, Valor (mês de pagamento), Observações NURFI, QT** (QT reinicia em cada seção); ordem alfabética; valores com duas casas e vírgula. Cabeçalho com número do relatório, responsável, **referência e pagamento**, data de emissão (preservada) e de exportação. PDF paisagem; Excel com uma aba por seção, matrícula como texto e valor numérico. **Validado:** tela, PDF e Excel correspondem linha a linha ao snapshot (uma linha por titular, sem dependentes, QT coerente com os titulares consolidados).

#### Ambiente demonstrativo × operacional
- **Operacional:** consulta as fontes reais (somente leitura); sem dado fictício; sem movimentação presumida; se nada for encontrado, informa. Pagamento nunca presumido.
- **Demonstrativo:** **Restaurar demonstração** (com confirmação que lista o que será apagado e o que não será tocado) limpa **só** registros e emissões demonstrativos, liga o ambiente (faixa discreta "Ambiente demonstrativo ativo", com "Sair"), seleciona **referência setembro/2026 e pagamento outubro/2026** (só aqui) e **deixa a tabela vazia**. **Buscar e preencher registros** então consulta as **fontes fictícias isoladas** (18 titulares fictícios F2001–F2018 e seus dependentes, valores de ressarcimento fictícios obtidos pela própria `calcularReembolso`) pelo **mesmo mecanismo** — nenhum registro é inserido direto. Registros e inclusões manuais nascem "Demonstrativo"; a pesquisa de servidores encontra os fictícios **somente** nesse ambiente. Nada é gravado em outros módulos; registros e emissões reais (qualquer linha real) nunca são tocados.
- **Cenários demonstrativos (set/2026):** reajuste de plano; mudança de plano (com e sem alteração do valor final); inclusão e exclusão de dependente (com e sem impacto); reinclusão por comprovante (com e sem reajuste); mudança de plano originada em dependente; múltiplas movimentações do mesmo titular (consolidadas); reajuste/inclusão acima do teto (sem impacto); motivo insuficiente; e três valores intencionalmente pendentes (não disponível, ainda não validado, divergente).

> **IMPORTANTE — o que é demonstrativo e o que é operacional.** Os **motivos** de reajuste, mudança de plano, nova proposta e reinclusão por comprovante, a **natureza** "exclusão de dependente" e a fonte "Movimentações registradas" **existem na massa demonstrativa**, mas **os módulos reais ainda não os registram**. No ambiente operacional essas movimentações chegam como "A conferir" ou com observação genérica e **dependem de complementação pela GERDAB**. Nada disto é integração operacional concluída.

#### Hipóteses e pontos a validar com a GERDAB
1. Fonte oficial do **motivo** da movimentação e da **natureza** de reinclusão/exclusão (hoje inexistente nos módulos reais).
2. Competência dos requerimentos (mês da decisão × início do benefício): hoje estimada e impeditiva até conferida.
3. Prefixo numérico dos títulos ("10 - …") sugerido como mês de pagamento; não validado.
4. Se o Valor NURFI deve usar sempre o Fechamento da competência de **referência**, e o tratamento de Fechamento ainda não fechado (hoje: pendente).
5. Representação do valor quando "não aplicável" ("N/A" × vazio).
6. O resultado do Fechamento por comprovante usa o valor extraído do documento, sem a decomposição de itens não reembolsáveis (ponto de origem, não alterado).

#### Limitações conhecidas
- Armazenamento local no navegador, sem backend nem sessão real **[Limitação]**; base completa de servidores e dependentes nominais depende de integração futura (a pesquisa cobre o Cadastro de servidores, o grupo do Módulo de Pagamento e, só na demonstração, as pessoas fictícias).
- O valor sugerido é gravado na criação do registro e não é refeito se o Fechamento mudar depois; o impacto exige o histórico do mês anterior.
- Fora de escopo: integração com SEI, qualquer regra financeira nova, IA sobre planilhas.

### 3.34 Relatório de Suspensões (NURFI) — `/admin/relatorios/suspensoes`

> **Legenda:** **[Confirmado]** = definido pelo responsável do produto; **[Hipótese]** = adotada no protótipo, **depende da GERDAB**; **[Demonstrativo]** = dado fictício; **[Limitação]** = restrição do protótipo.
>
> **Validação pendente com a GERDAB:** o que está implementado é a estrutura de geração, conferência e emissão. Os critérios operacionais finais (itens da lista "Pontos que dependem de validação" ao fim desta seção) **ainda dependem de validação com a GERDAB** e **não** são regras confirmadas.

**Objetivo.** Permitir à GERDAB conferir e comunicar ao NURFI três situações: **Suspender**, **Permanece suspenso** e **Excluir**. É comunicação administrativa: **a emissão não altera cadastro, elegibilidade, pagamentos nem a situação real de nenhum beneficiário** **[Confirmado]**. O sistema **sugere** registros a partir das fontes disponíveis, mas nada é confirmado sem a conferência do analista ou da Gerência.

**Perfis [Confirmado].** Analista GERDAB e Gerência GERDAB usam todas as funcionalidades. A rota é protegida pela guarda já usada em Negociações (`GuardaPerfilAdmin`, `localStorage.prosaude_role`): **Servidor** e **Associação** veem "Acesso restrito" (sem tabela nem botões), e o cartão do relatório **não aparece** para eles na Central de Relatórios. **[Limitação]** o protótipo não tem sessão real; o menu lateral do Admin continua o mesmo para todos os perfis (não há item de menu específico deste relatório) e as demais telas administrativas não ganharam guarda.

**Arquivos:** `src/lib/relatorio-suspensoes.ts` (modelo, auditoria, pendências, observações), `relatorio-suspensoes-sugestoes.ts` (fontes, geração e continuidade), `relatorio-suspensoes-geracao.ts` (revisão, consolidação, emissão, títulos e exportação), `fontes-suspensoes.ts` (contrato das fontes e **fontes demonstrativas fictícias isoladas**), `massa-demonstracao-suspensoes.ts` (ambiente demonstrativo e restauração), `src/components/FluxoEmissaoSuspensoes.tsx`, `src/routes/admin.relatorios.suspensoes.tsx`; reutiliza o motor genérico `emissoes-relatorio.ts` (`tipoRelatorio = "suspensoes"`, **sem alteração**) e o motor de exportação. Chaves de armazenamento: `relatorioSuspensoes`, `relatorioEmissoes`, `ambienteDemoSuspensoes` (liga o ambiente demonstrativo).

#### Fluxo operacional
1. **Selecionar a competência de referência** (e ver o pagamento: o cabeçalho lista a(s) competência(s) de pagamento **gravadas nos registros** — nunca presume "mês seguinte").
2. **Buscar e preencher registros** (botão principal): consulta as fontes e **insere direto na tabela "Situações da competência"**, em **Conferir**, os registros identificados para a competência selecionada. A tela mostra uma confirmação compacta ("Situações geradas: N registros incluídos…, sendo… suspensões, permanências de suspensão, exclusões e investigações") com "Ver detalhes" por fonte; a tabela recebe o foco e os registros novos ficam destacados.
3. **Conferir e ajustar** cada registro (diálogo): situação, pessoa afetada, motivo, competências, pendência, requerimento, observação NURFI; descartar o indevido; **incluir manualmente** outros (botão "Incluir suspensão").
4. **Confirmar** os corretos (ficam **Pronto**: confirmado e sem pendência impeditiva).
5. **Exportar relatório** (revisão → pré-visualização → confirmação → emissão concluída) e **Histórico** de emissões (Visualizar, PDF, Excel).

**Buscar e preencher × Restaurar demonstração.** "Buscar e preencher registros" **consulta as fontes e cria os registros** para conferência — é o único caminho que preenche a tabela. "Restaurar demonstração" **não insere registros**: limpa o que é demonstrativo e liga o **ambiente demonstrativo**, no qual a mesma geração consulta **fontes fictícias isoladas** (ver "Massa demonstrativa"). Não existe botão "Carregar dados de demonstração". O texto de apoio de cada botão aparece **somente como dica ao passar o mouse** (não há texto fixo na tela).

#### Registro e estados
Beneficiário titular (nome e matrícula), vínculo (Ativo/Inativo), origem de pagamento (Boletos/ASSEFAZ/ASSETRAN), **competência de referência** e **competência de pagamento** (separadas), situação (**Suspender / Permanece suspenso / Excluir**, ou **"A verificar"** quando é investigação), **pessoa afetada** (titular ou **um** dependente identificado), motivo (lista de referência + texto livre), observação NURFI, origem da informação, estado (**Conferir**, **Pronto**, **Descartada**) e **histórico de auditoria append-only** (responsável, data/hora, justificativa, campos anterior/novo). Alterar um registro **confirmado** exige justificativa. Registros antigos continuam válidos: todos os campos acrescentados depois são **opcionais** (sem migração).

**Valor [Confirmado].** Todo registro comunica **R$ 0,00** (não haverá ressarcimento para a situação e a competência indicadas): valor fixo, **não editável**, sem "Não aplicável". Valores gravados em registros antigos ficam preservados no registro e no histórico, mas **não são usados**; emissões já feitas mantêm os valores do seu snapshot.

**Observação NURFI [Confirmado].** Obrigatória para o registro ser Pronto: deve informar a situação, o motivo (quando há) e, para dependente, o nome do dependente; em exclusão, o alcance (grupo familiar × somente o dependente) e o requerimento. É sugerida automaticamente (ex.: "Suspender. Comprovante de pagamento referente a junho/2026 não apresentado.") e **permanece editável**; a sugestão só substitui o texto enquanto ele não foi editado.

#### Competências e pendências
- **Chave da pendência (`pendenciaRef`)** (opcional): tipo `comprovante_pagamento` (com a **competência do comprovante**) ou `documentacao_obrigatoria` (com o **documento**). Um comprovante de outra competência **não regulariza** o ausente; documento apresentado **não** equivale a aprovado pela GERDAB.
- **Competências afetadas:** comprovante ⇒ somente a sua competência; documentação ⇒ informadas pelo analista (início e fim). **A competência inicial nunca é presumida** (nem pelo vencimento do prazo): fica impeditiva até o analista conferi-la ("Conferi a competência inicial"); mudar as competências exige conferir de novo.
- **Referência × pagamento:** a competência de pagamento **não vem das fontes**. Em registros gerados automaticamente ela reaproveita a já **conferida** nos demais registros da competência ou é pré-preenchida como o mês seguinte e **marcada "a conferir"** (impeditiva até o analista confirmar "Conferi as competências"). Registros de uma mesma referência com pagamentos diferentes não entram juntos numa emissão (a revisão exige escolher o pagamento).
- **Lacuna registrada:** a relação entre a data de aprovação documental e a liberação financeira retroativa **não está definida** e não é presumida.

#### Titular, dependentes e exclusões
- Dependentes **não têm matrícula**: o registro é do titular; um registro afeta **uma** pessoa e **nunca** é estendido automaticamente ao grupo familiar. Na emissão, tudo do mesmo titular, competência e origem vira **uma linha** (matrícula e nome do titular), com as observações reunidas sem frases repetidas; o dependente é descrito na observação. Duas situações diferentes para o **próprio titular** na mesma linha bloqueiam a emissão até serem corrigidas.
- **Excluir** exige **requerimento de exclusão aprovado**, informado e **conferido** pelo analista: origem "requerimento de associação" (decisão persistida; a aprovação é **relida na fonte antes de confirmar** e, se mudou ou não pôde ser confirmada, o vínculo é atualizado e a confirmação é recusada até nova conferência) ou "conferência manual" (referência e aprovação declaradas pelo analista; **requerimentos individuais do Admin não são fonte**, pois a decisão não é persistida). O sistema não cria requerimentos nem aprovações.
- **Exclusão do titular** ⇒ abrange **todo o grupo familiar** (a observação diz isso); registros de dependentes do mesmo grupo **não geram linha própria** nem são descartados em silêncio: ficam citados na observação, em `movimentos` e em `registroIds`. **Exclusão de dependente** ⇒ exclusiva do dependente; o titular permanece (a observação diz isso).
- Quando a fonte não informa se a exclusão atinge titular ou dependente, o registro nasce com **"quem é afetado" a conferir** (impeditivo).

#### Geração automática — fontes (somente leitura)
| Fonte | O que gera | Limitação |
|---|---|---|
| **Comprovantes e Fechamento** (classificação existente por titular e competência) | Comprovante **ausente** ou **recusado** ⇒ **Suspender**, preso à competência do comprovante. **Dispensa registrada** ou **retroativo negado** ⇒ **investigação** | Cobre as competências fechadas e a comprovação individual (Boletos) do cenário de dados do protótipo; origem Associação não tem comprovante individual |
| **Pendências documentais** | Pendência **vencida** ⇒ **Suspender** por documentação (competências afetadas em branco para o analista); **sem prazo** ⇒ investigação; dentro do prazo ⇒ ignorada | Cobre apenas o **servidor de referência** do protótipo; o vencimento do prazo não define a competência inicial |
| **Requerimentos de exclusão** | Requerimento de **associação aprovado** ⇒ **Excluir** com o requerimento vinculado e "quem é afetado" a conferir | Só requerimentos de associação têm decisão persistida |
| **Planilhas das associações** | **Status Atenção** ou titular **ausente** em relação ao mês anterior ⇒ apenas **investigação** (sem classificação) | Planilha não prova inadimplência: **nunca** gera Suspender |
| **Histórico de suspensões (continuidade)** | **Permanece suspenso** (ver abaixo) | Só suspensões já **emitidas** com `pendenciaRef` servem de evidência |

**Fontes reais × demonstrativas.** A tabela acima descreve as fontes **reais**. No ambiente demonstrativo os mesmos leitores consultam as fontes fictícias isoladas (ver abaixo).

**Respeito à competência selecionada.** Fontes com competência própria (comprovantes, planilhas) só geram registros **daquela** competência; o que a fonte identifica para **outras** competências **não é inserido em silêncio** — aparece na confirmação com atalho para a competência. Fontes sem competência própria (pendências documentais, requerimentos) entram na competência selecionada.

**Investigação** = informação que **não permite concluir**: nasce **sem classificação** ("A verificar"), mostra o que foi encontrado, por que não conclui e o que verificar, e **não pode ser emitida** até o analista classificar e conferir. Nunca afirma inadimplência.

**Idempotência.** Cada sugestão tem uma **chave** (fonte + pessoa + competência + tipo) e uma **impressão** do estado da origem: a mesma chave com a mesma impressão **nunca é recriada** (nem se descartada, confirmada ou emitida) — executar de novo não duplica e **não sobrescreve** edições; uma sugestão **descartada** só reaparece se a informação de origem mudar de forma relevante; registro aberto cuja origem mudou é sinalizado ("reconfira"), sem ser alterado. Pendência cuja suspensão já foi emitida não é gerada de novo como "Suspender" (é tratada pela continuidade). Registros manuais equivalentes evitam duplicidade.

#### Permanece suspenso (continuidade por pendência específica)
Sugerido somente quando: (1) existe **suspensão efetivamente emitida** de competência anterior com a **mesma pendência** (`pendenciaRef`, mesmo titular e mesma pessoa afetada); e (2) a pendência **continua sem regularização**, verificada por tipo — **comprovante**: no Fechamento da **própria competência da pendência** (adimplente = regularizada; inadimplente = aberta; em análise = apresentado, **ainda não aprovado**); **documento**: aprovado pela GERDAB = regularizado; entregue e não aprovado ou aguardando envio = aberta. Só existe verificação documental para o servidor de referência. O novo registro **preserva a competência original da pendência e as competências afetadas**; a competência selecionada é só a do relatório; para documentação, a conferência da competência inicial do registro anterior é **informação histórica** e o novo registro **exige a sua própria conferência**. Quando há entrega ainda não aprovada, a observação diz isso (não afirma "não apresentou").
**Não é evidência:** suspensão anterior só sugerida, em Conferir, Pronto não emitida ou descartada; registro sem `pendenciaRef`; matrícula ou comprovante de outro mês. Com suspensão anterior não emitida e pendência aberta ou **sem como verificar a regularização** ⇒ **investigação**; regularizada ⇒ nada é sugerido.

#### Emissões, títulos, histórico e exportações
- **Emissões independentes** (motor genérico, sem alteração): número sequencial por tipo e competência de referência, snapshot imutável, sem justificativa; **reemissão** de registro já emitido exige **confirmação explícita de duplicidade** (registrada); só registros **Prontos** entram; investigações e Conferir ficam fora.
- **Seções:** vínculo × origem (Ativos/Inativos × Boleto/ASSEFAZ/ASSETRAN), seções vazias não são impressas. **Título de cada seção** (formato `v2`): "Relatório de Suspensões — Ativos — Boleto — Referente a junho/2026 — Pagamento outubro/2026 — Inadimplentes". **QT** numera os **titulares de 1 a N em cada seção** (dependentes consolidados na linha do titular não contam). Colunas: Matrícula, Nome, mês de pagamento (R$ 0,00), Observações NURFI, QT.
- **Versionamento do título:** emissões novas gravam `parametros.formatoTitulo = "v2"`; **emissões antigas (sem o campo) são reexportadas com o título e os valores originais** (inclusive prefixo numérico e "N/A"). Snapshots nunca são alterados; PDF e Excel (uma aba por seção) são sempre gerados **a partir do snapshot**, com número do relatório e datas de emissão e de exportação.

#### Competências do relatório e pesquisa de servidores
- **Competências são parâmetros do relatório.** A tela principal traz **Competência (referência)** e **Pagamento**; o pagamento começa vazio e **Buscar e preencher registros**, **Incluir suspensão** e **Exportar relatório** exigem que ele esteja selecionado. Registros gerados ou incluídos manualmente recebem exatamente essas duas competências. Na conferência elas aparecem **somente leitura**.
- **Sem mistura.** Cada emissão tem **uma** combinação referência × pagamento (cabeçalho, registros e snapshot próprios; numeração por competência de referência). Registros conferidos com outro pagamento ficam fora, com aviso (tela, diálogo e revisão da emissão) e bloqueio defensivo em `prepararSuspensoes`; **nunca são corrigidos automaticamente**. Para emiti-los, seleciona-se o outro pagamento e emite-se um relatório separado. Não houve alteração no motor de emissões (`emissoes-relatorio.ts`) nem nas emissões históricas.
- **Parâmetros no ambiente demonstrativo × operacional.** "Restaurar demonstração" preenche referência setembro/2026 e pagamento outubro/2026 (a tabela segue vazia até "Buscar e preencher registros"); no ambiente operacional o pagamento **nunca é presumido**: nem ao trocar a referência, nem ao recarregar (só é pré-selecionado quando todos os registros ativos da referência já têm o mesmo pagamento).
- **Competência da pendência ≠ competência do relatório.** `pendenciaRef.competencia` (ex.: comprovante de junho) é mantida à parte da referência/pagamento do relatório.
- **Pesquisa de servidores** (`cadastro-servidores-busca.ts`, `SeletorServidorCadastral`): campo com sugestões por nome ou matrícula sobre o cadastro existente (Cadastro de servidores, titular/grupo do Módulo de Pagamento e, só no ambiente demonstrativo, as pessoas fictícias). Somente leitura; copia nome, matrícula, CPF, vínculo, origem de pagamento (quando confiável) e dependentes **para o registro**. O afetado é o titular ou um dependente cadastrado (ou "não consta", a conferir). Nome/matrícula não são editáveis livremente: há **Trocar servidor**. Vínculo/origem vindos do cadastro só mudam por **ajuste excepcional** com justificativa (fica no histórico do registro; o cadastro não é tocado). Divergência entre a fonte da sugestão e o cadastro é **apresentada** ao analista, com "Usar o valor do cadastro" opcional. **Limitação — base de servidores:** a base completa de servidores (e dos dependentes nominais) depende de integração futura com a base institucional; no protótipo a pesquisa cobre apenas os cadastros mockados já existentes (Cadastro de servidores, titular/grupo do Módulo de Pagamento e, no ambiente demonstrativo, as pessoas fictícias). **Grupo familiar** como afetado não foi implementado: o modelo aprovado só prevê titular ou dependente individual.

#### Ambiente demonstrativo (massa) e restauração
**Fluxo:** (1) **Restaurar demonstração** (com confirmação) → (2) a tabela **fica vazia** ("Nenhuma situação registrada nesta competência. Clique em 'Buscar e preencher registros'…") → (3) selecionar a competência (Setembro/2026 vem selecionada) e **Buscar e preencher registros** → (4) a tabela é preenchida pelo **mesmo código real de S5/S6** → (5) conferir, editar, alterar, descartar, incluir manualmente → (6) emitir os **Prontos**.
- **Fontes fictícias isoladas** (`fontes-suspensoes.ts`, em memória, sem armazenamento): Fechamento/comprovantes (ausente, recusado, dispensado, regular), pendências documentais vencidas (com mais de uma pendência no mesmo titular), requerimentos de exclusão `DEMO-REQ-2026-000N` (aprovados e um pendente), planilhas das associações (titular ausente e linha com status Atenção) e um **histórico fictício de suspensões já emitidas** (evidência da continuidade; **nunca** se mistura com as emissões reais). **Nenhum dado de comprovantes, planilhas, requerimentos, cadastro, pagamentos ou emissões reais é criado ou alterado.**
- **Cenários gerados em Setembro/2026** (14 registros): Suspender (comprovante ausente e recusado — Boleto; documentação — ASSEFAZ e Boleto, este com duas pendências independentes); Permanece suspenso (comprovante de junho — Boleto; documentação — ASSETRAN com documento entregue e não aprovado; documentação — ASSEFAZ aguardando envio); Excluir por requerimento aprovado (ASSEFAZ e ASSETRAN, com "quem é afetado" a conferir); investigações (comprovante dispensado, titular ausente de planilha, linha Atenção, continuidade sem como verificar a regularização). Uma pendência já regularizada (aprovada) **não gera** nova sugestão.
- Enquanto o ambiente está ativo (faixa "Ambiente demonstrativo ativo"), registros gerados e inclusões manuais nascem **"Demonstrativo"**, e as emissões feitas com eles também; "Sair do ambiente demonstrativo" volta a consultar as fontes reais (sem apagar nada).
- **Restaurar demonstração** pede confirmação que **delimita o alcance**: apaga **só** os registros demonstrativos da fila (com os descartes, conferências e controles de geração que carregam — informa quantos tiveram intervenção do analista, quantos foram descartados e quantas inclusões manuais foram feitas no ambiente) e as **emissões compostas apenas por registros demonstrativos** (lista quais); **não toca** registros reais/manuais, emissões com qualquer linha real (e os registros que elas contêm) nem dados de outros módulos. Depois liga o ambiente e deixa a tabela vazia, permitindo repetir a geração.

#### Pontos que dependem de integração ou validação com a GERDAB (nada disto é automático/confirmado hoje)
1. Critérios finais do que **gera "Suspender"**: ausência de comprovante, de documentação ou de informação em planilha — em especial **que dado de planilha configura irregularidade** (hoje só investigação).
2. **Competência inicial** das pendências documentais e relação entre aprovação documental e liberação financeira retroativa.
3. **Competência de pagamento** efetivamente usada pelo NURFI em cada relatório (hoje informada/conferida pelo analista).
4. Definição de **regularização** por tipo de pendência para toda a base (hoje: Fechamento no cenário do protótipo e documentos só do servidor de referência) e fonte oficial de aprovação de documentos.
5. **Requerimentos de exclusão individuais** (decisão não persistida) e de **titular × dependente** (o requerimento de associação não informa).
6. Motivos válidos de "Excluir" e se a data de exclusão deve constar na observação; obrigatoriedade do motivo.
7. Representação do dependente no documento (hoje: linha do titular + observação) e prefixo numérico dos títulos antigos (não usado nas emissões novas).
8. Integração com fontes reais de comprovantes, planilhas e requerimentos além do cenário de dados do protótipo; sessão e permissões reais por perfil.

**Central de Relatórios (`/admin/relatorios`) — reorganizada.** Cabeçalho do módulo ("Módulo de Relatórios"); **destaque do Fechamento de Pagamento** com os
quatro indicadores dinâmicos (adimplentes, inadimplentes, requerem análise, valor a pagar) e a competência de referência; abaixo, a seção **"Todos os relatórios"**
com contador "X de 10", **pesquisa global** ("Pesquisar relatórios…", tecla `/` para focar), **filtros por categoria com contadores** (Todos, Financeiro, Documentação,
Cadastro, Gerencial, `aria-pressed`) e cartões compactos em duas colunas (uma no celular): ícone, título, descrição de até 3 linhas e seta. A pesquisa é em tempo
real, ignora acentos e maiúsculas e considera nome, descrição, categoria e palavras-chave; em "Todos" os cartões ficam agrupados por categoria (título, divisória e
quantidade); sem resultado, "Nenhum relatório encontrado". Os 10 relatórios: **Financeiro (6)** — Fechamento de Pagamento (repetido do destaque, mesma rota),
Ressarcimento de meses anteriores, Ressarcimento de Negociações, Relatório de Alterações (NURFI), Relatório de Suspensões (NURFI), Movimentações do Pró-Saúde — NUPLA;
**Documentação (2)** — Histórico de Comprovações, Documentação e Pendências; **Cadastro (1)** — Beneficiários / Contratos; **Gerencial (1)** — Visões Gerenciais.
Durante uma pesquisa o destaque é ocultado. Rotas, indicadores e conteúdo dos relatórios não foram alterados. Para os perfis **Servidor** e **Associação** os cartões dos Relatórios de **Suspensões** e de **Alterações** **não aparecem** (as rotas também são protegidas; ver §3.33 e §3.34). Regra única `ehPerfilGerdab`.

### 3.35 Fase 1 — reunião de 24/11/2026: aprovados pela Gerência e planilhas das associações

- **Fechamento de Pagamento** (`/admin/relatorios/pagamentos`): nova classificação `aprovado_gerencia` ("Aprovado pelo gerente", aprovação por exceção da Gerência). Fica fora de Adimplentes/Inadimplentes, do "Valor a pagar" e do relatório oficial ao NURFI; tem card, aba e exportação próprios (gerente, matrícula, data/hora, justificativa, situação anterior). Visível e exportável para Analista e Gerência. A aprovação comum da Gerência continua em Adimplentes.
- **Ressarcimento de meses anteriores** (`/admin/relatorios/retroativos`): seção "Aprovado pelo gerente (relatório separado)" com exportação própria; essas competências não entram na Consolidação nem no relatório normal.
- **Planilha da associação** (`/admin/planilhas/$id`): coluna "Situação do titular (cadastro)" e filtro Todos/Ativos/Inativos; linhas "Com atenção" passam a ser selecionáveis pela GERDAB (só "Não elegível" bloqueia o envio da associação e nunca é selecionável).
- **Relatório de Suspensões:** "Aprovado pelo gerente" é tratado como regularizado (não gera sugestão de suspensão). **Relatório de Alterações:** a pendência "não validado" passa a nomear a situação "aprovado pelo gerente — relatório separado".
- Detalhes, regras substituídas e roteiro de teste: `docs/MODULO_PAGAMENTO.md`, seção 15.

### 3.36 Fase 3 — HU01: envio de relatórios por e-mail

Implementa a HU01 "Envio de Relatórios por E-mail" (versão atualizada pela usuária). Os perfis estão **alinhados** com a HU: Analista e Gerência enviam e mantêm modelos; só a Gerência mantém os domínios autorizados (RF006, item 9). Envio **simulado** (selo "Simulação"); endereços e domínios fictícios.

- **Núcleo** `src/lib/email-relatorios.ts`: tipos de relatório (oficiais: Fechamento, Ressarcimento de meses anteriores, Alterações, Suspensões e Aprovados pela Gerência — pagamento e ressarcimento; demais, e "Outros relatórios"), configuração (remetente fixo `gerdab.prosaude@detran.df.gov.br`, domínios `detran.df.gov.br`/`df.gov.br`, limite de 10 MB), modelos com versão e histórico append-only, histórico de envios não editável com reenvio. O anexo é o **mesmo arquivo da exportação** (`buildRelatorioPdfBlob`/`buildRelatorioXlsxBlob`), com o tamanho real conferido contra o limite.
- **Regras:** domínio fora da lista bloqueia e indica o endereço (RN004); anexo acima do limite bloqueia e sugere um formato só ou refinar filtros (5.2); relatório sem registros é permitido (5.4); um destinatário com "falha" no endereço simula recusa do serviço → registro "falhou" e "Tentar novamente"/reenvio fica "reenviado" (5.3); relatórios oficiais enviam a versão registrada, sem recálculo (RN002).
- **Painel** `EnviarRelatorioEmail` (layout da tela de referência "Email"): modelo salvo com troca, engrenagem para os modelos, remetente fixo, destinatários e cópia em chips (sugestões do modelo e de contatos já usados), formato (PDF, Excel ou ambos), assunto e mensagem do modelo, resumo do relatório e da versão oficial. `HistoricoEnviosEmail`: data/hora, usuário, perfil, destinatários, formato, versão ou filtros, situação; "Reenviar" usa o conteúdo congelado do envio.
- **Onde aparece:** menu `ExportarRelatorio` (opções "Enviar por e-mail" e "Histórico de envios"), **só para Analista e Gerência nas telas `/admin`**. Na Área da Associação o menu fica só com a exportação (HU01, 9.4); no Portal do Servidor o único envio é o "Enviar para meu e-mail". Botão `BotaoEnviarEmail` nas exportações próprias: emissões de Alterações e Suspensões (conclusão, visualização e histórico, com a versão emitida), NUPLA (principal, bimestre e histórico) e Fechamento do Dashboard. Ao final da emissão: Fechamento (**um único e-mail com os dois anexos — Adimplentes e Inadimplentes — do snapshot recém-gerado**; o histórico registra os títulos de todos os anexos e o reenvio repete o e-mail completo), Consolidação do ressarcimento (Ativos/Inativos), Alterações, Suspensões e Aprovados pela Gerência.
- **Emissão oficial de "Aprovado pelo gerente"** (`lib/aprovados-gerencia-emissao.ts`, `components/EmissoesAprovadosGerencia.tsx`): snapshot imutável com numeração própria — por competência no Fechamento e por ciclo no ressarcimento —, sem duplicidade de registros, emissões anteriores com exportação e envio a partir do snapshot. Analista e Gerência emitem.
- **Configurações › E-mails** (`/admin/configuracoes`, menu lateral, Analista e Gerência; layout da tela de referência): Criar novo, busca, sanfona com "Editar", abas "Corpo de texto" e "Histórico" (realizado por, perfil, data/hora, versão anterior). Um modelo padrão por tipo; modelo usado em envio pode ser desativado, nunca excluído. Campos variáveis: `{titulo}`, `{competencia}`, `{periodo}`, `{setor}`, `{quantidade}`, `{versao}`, `{data_geracao}`, `{usuario}`. Modelos de exemplo com selo "Dados demonstrativos".
- **Parâmetros (Gerência):** seção "E-mail institucional" — remetente (só exibido), domínios autorizados (incluir/remover) e limite do anexo, com justificativa e registro no histórico de alterações.
- **Portal do Servidor:** "Enviar para meu e-mail" no Comprovante de Rendimentos, ao lado do download PDF/Excel — destino só o e-mail cadastrado, mascarado (Carlos: `c***@email-demo.gov.br`, fictício); sem e-mail, desabilitado com orientação para Meus Dados (`EnviarParaMeuEmail`).
- **Como testar:** Fechamento (Analista) › Exportar › Enviar por e-mail (trocar modelo; `nurfi@detran.df.gov.br` envia; `x@gmail.com` bloqueia; `teste.falha@detran.df.gov.br` falha e reenvio); Gerar relatório para o NURFI e enviar a versão registrada; aba "Aprovado pelo gerente" de 2026-10 › Emitir relatório › Enviar; Configurações › E-mails; Parâmetros (Gerência); Comprovante de Rendimentos (Servidor); telas da Associação sem opção de e-mail.

### 3.37 Fase 4 — HU02: notificações por e-mail de pendências comprobatórias

Implementa a HU02 "Notificações por E-mail de Pendências Comprobatórias" (arquivo de 01/12/2026), com os ajustes de tela pedidos pela usuária em 02/12/2026. O envio é **simulado** e os e-mails são fictícios.

**Fonte única das pendências** — `src/lib/notificacoes-pendencias.ts` (RF001, RN006). Reúne o que o sistema já identifica, sem criar pendência nova:

| Pendência | Fonte | Destinatário | Prazo |
|---|---|---|---|
| Comprovante mensal não enviado | `getCompetenciasPendentes` | Servidor (titular) | 2º dia útil do mês seguinte |
| Competência incompleta | `getBeneficiariosFaltantes` (integrante ativo) | Servidor | 2º dia útil do mês seguinte |
| Correção solicitada no comprovante | `getSolicitacoesComplementares` (aguardando envio) | Servidor | sem prazo |
| Documento complementar (comprovante e requerimentos) | `getSolicitacoesComplementares` | Servidor ou associação | sem prazo |
| Documento periódico (matrícula, IRPF, laudo) | `getPendenciasDocumentaisDoServidor` | Servidor ou associação | o da pendência, com a consequência mapeada |
| Complementação de ressarcimento de meses anteriores | `getSolicitacoesComplementares` | Servidor ou associação, pela origem | sem prazo |
| Planilha mensal com correção | `getSolicitacoesComplementares` | Associação | sem prazo |
| Planilha mensal não enviada | competências fechadas sem planilha | Associação | 2º dia útil do mês seguinte |
| **Conferência pendente após a leitura da IA** | comprovantes `aguardando_conferencia` | Servidor | 2º dia útil do mês seguinte à competência |

**Regras das pendências:**
- **Conferência pendente** (definição da usuária, 02/12/2026; ainda não está no arquivo da HU02):
  - prazo da competência, o mesmo do indicador de prazo do relatório mensal;
  - régua normal: abertura quando a leitura termina, lembrete antes do prazo, vencimento e pós-prazo;
  - encerra na confirmação da conferência;
  - a substituição do comprovante encerra a pendência e abre outra quando a nova leitura terminar.
- **Comprovação coletiva (RN004):** o integrante vinculado à associação (Pedro, ASSETRAN) não é cobrado individualmente; a competência é cobrada da associação pela planilha.
- **Encerramento (RN003):** a pendência atendida, ou de beneficiário inativo, deixa de ser listada e sai dos e-mails seguintes. Um novo pedido gera outro identificador, e a régua recomeça.
- **Um e-mail por destinatário por dia (RN002)**, com cada item trazendo:
  - beneficiário, ação, prazo e situação (a vencer, vence hoje ou vencida);
  - a consequência, quando houver;
  - o link para o Portal do Servidor ou a Área da Associação.
- **Remetente fixo** (RN008).
- **Falha de entrega:** nova tentativa no ciclo seguinte, até 3 tentativas (valor demonstrativo); depois, "Falha de notificação".
- **Destinatário sem e-mail:** "Sem e-mail para notificação". Na demonstração, a ASSEFAZ não tem e-mail; a ASSETRAN tem um representante fictício.
- **Histórico de avisos por pendência (RN007):** data/hora, tipo (abertura, lembrete, vencimento, pós-prazo, **lote** ou **manual**), situação, marca de simulação e acesso ao e-mail. Lote e manual não contam para a régua automática.

**Onde aparece (após o ajuste de 02/12/2026)**
- **Ficha do servidor** (`/admin/servidores/$matricula`, aba Documentação):
  - cada pendência cobrável mostra "Última notificação: dd/mm · N avisos" e um "Histórico" expansível;
  - o botão "Enviar cobrança por e-mail" abre o painel "Email" com o modelo "Cobrança de pendências" e as pendências abertas do destinatário. Ao enviar, cada pendência registra "Manual";
  - se houver pendências a cargo da associação, um segundo botão envia à associação;
  - sem e-mail ou com falha: aviso discreto.
  - **Carlos Eduardo Ramos** (cenário do Módulo de Pagamento) entrou no cadastro de servidores com a matrícula fictícia 50001. A ficha dele é própria do cenário, com as abas Dados e Documentação: conferência pendente, comprovantes não enviados, competência incompleta, correção, documento complementar e ressarcimento.
  - A ficha do João (cadastro de referência) não mudou, exceto a cobrança na aba Documentação.
  - **Efeito:** os totais do Dashboard baseados no cadastro passam a contar 1 titular e 2 dependentes a mais.
- **Comprovantes › Planilhas – Associações:**
  - a planilha com correção solicitada mostra "Última notificação" e a ação "Cobrar por e-mail";
  - a planilha não enviada aparece como linha "Não enviada", com a mesma ação. Sem e-mail, a ação fica desabilitada.
  - A Área da Associação não muda.
- **Documentação e Pendências:** a tela voltou ao estado anterior à Fase 4, com duas adições: a seleção das linhas "Aguardando envio" cobráveis e o botão "Cobrar selecionados por e-mail". Ele abre a confirmação com a quantidade de destinatários e de pendências, "Pré-visualizar", "Cancelar" e "Enviar", e registra "Lote".
- **Filas de Comprovantes e Ressarcimentos:** indicador discreto de última notificação.
- **Parâmetros (só Gerência):** cartões em sanfona com abas "Parâmetros" / "Histórico". A justificativa é pedida uma vez, no diálogo do "Salvar", e os históricos ficam gravados.
  - **Régua de lembretes:** valores demonstrativos — lembrete 3 dias antes; após o prazo, a cada 3 dias até 3; sem prazo, a cada 7 dias até 4.
  - **Simulação da régua** (selo "Simulação"):
    - data, "Processar", "Avançar um dia" e "Desfazer simulações";
    - resumo dos e-mails com link para a ficha do servidor ou para Planilhas.
  - A régua **roda só pela simulação**. O protótipo não processa sozinho; o envio automático diário fica como regra da HU02.
- **Configurações › E-mails** (Analista e Gerência), no layout da referência:
  - abas "E-mails", "E-mails enviados" e "Histórico de alterações" (seção 3.38);
  - "Criar novo" insere "Nome do novo modelo" no topo, renomeável pelo "Editar";
  - "Buscar" / "Procurar";
  - modelos em sanfona com "Corpo de texto" (Remetente | Destinatários, Assunto, Corpo com "Inserir campo"; Tipos de relatório em lista suspensa; chaves "Modelo padrão do tipo" e "Ativo"; "Excluir" só para modelo nunca usado) e "Histórico do email" (linha do tempo, "Realizado por", "Ver versão anterior");
  - o modelo **"Cobrança de pendências"** traz o texto da cobrança: cabeçalho antes de `{lista_pendencias}`, rodapé depois. Campos: `{destinatario}`, `{data}`, `{quantidade}`.
- **Painel "Email"** (`PainelEmail`), comum aos relatórios e à cobrança:
  - "Edite e envie o email", "Voltar", "Modelo salvo" com troca e engrenagem;
  - Remetente, Destinatário em chips com "Cc", Assunto e corpo;
  - nos relatórios, também "Formato" e "Detalhes do relatório";
  - "Cancelar" e "Enviar".
- **Componentes visuais compartilhados** em `src/components/ui-gerdab/`: `CampoContornado`, `CartaoSanfona`, `AbasLargas`, `HistoricoLinhaTempo` e `Ajuda`.

**Interpretações a confirmar com a GERDAB:**
- abertura de "Comprovante mensal não enviado", "Competência incompleta" e "Planilha não enviada" no 1º dia do mês seguinte à competência;
- o prazo da planilha não enviada é o mesmo encerramento da competência;
- a pendência que nunca foi avisada recebe a abertura no primeiro processamento;
- a regra de domínios da HU01 não se aplica à cobrança.

**Alinhamento com as HUs:** a HU02 foi atualizada (conferência pendente, cobrança manual na ficha do servidor e em Planilhas – Associações, lote na tabela de Documentação e Pendências, texto editável por Analista e Gerência) e está **alinhada** ao protótipo.

**Ajuste relacionado:** em `acompanhamento-documental.ts`, a complementação de ressarcimento de associação indica "Associação (X)" como próxima ação, como já dizia o comentário do arquivo.

**Como testar:**
1. Ficha `/admin/servidores/50001` › "Enviar cobrança por e-mail" › Enviar: a pendência passa a mostrar "Manual" no histórico.
2. Planilhas › "Cobrar por e-mail" na ASSETRAN.
3. Documentação › selecionar › "Cobrar selecionados por e-mail".
4. Parâmetros › Simulação da régua: 12/11/2026, depois "Avançar um dia" até 11/12 (conferência: 12/11 abertura, 29/11 lembrete, 02/12 vencimento, 05, 08 e 11/12 pós-prazo); depois "Desfazer simulações".

### 3.38 Correções de Configurações, histórico de envios e modais; Fase 5 cancelada

Rodada de correções após a validação da Fase 4 (02/12/2026). A HU01 (histórico geral de e-mails enviados e histórico de alterações dos modelos em Configurações) e a HU02 foram atualizadas e estão **alinhadas**.

- **Tipos de relatório** (Configurações › E-mails):
  - a lista abre num popover em portal (`components/ui-gerdab/Popover.tsx`) e não é mais cortada pelo cartão em sanfona;
  - fecha ao clicar fora ou com Esc;
  - o campo mostra os tipos escolhidos (até dois nomes) ou "N selecionados".
- **Histórico dentro do modelo:** um seletor no quadro "Histórico do email" separa duas visões.
  - **Corpo de texto:** "Assunto modificado" e "Corpo de texto modificado". "Ver versão anterior" mostra a comparação Antes / Depois (`ComparacaoVersoes`).
  - **Alterações:** modelo criado, nome, destinatários, tipos de relatório, modelo padrão, desativado e reativado.
  - Os eventos antigos ("Alterado: …") são lidos pelo mesmo mapeamento (`acoesDoEvento`).
- **Aba "Histórico de alterações"** (Analista e Gerência):
  - todas as ações sobre os modelos, uma linha por ação: data/hora, usuário, perfil, modelo e ação;
  - inclui os modelos excluídos: ao excluir, a cópia completa do modelo e o evento "Modelo excluído" ficam em `prosaude_email_modelos_excluidos` (append-only);
  - filtros: período, usuário, modelo e busca;
  - a linha abre o detalhe, com Antes / Depois quando houver.
- **Aba "E-mails enviados"** (Analista e Gerência):
  - leitura unificada, sem cópia (`lib/historico-emails.ts`), dos envios de relatório (inclusive o Comprovante de Rendimentos) e das cobranças (manual, lote, simulação e reenvio);
  - colunas: data/hora, origem, tipo, destinatários, assunto, usuário/perfil ou "Simulação", situação;
  - filtros: período, origem, tipo, usuário, situação e busca por destinatário ou assunto;
  - o detalhe mostra o e-mail como foi enviado (remetente, destinatários, Cc, assunto, corpo, anexos, formato e versão oficial) e "Reenviar":
    - relatório: conteúdo congelado, como no histórico individual;
    - cobrança: assunto, corpo e endereços do e-mail original; o novo e-mail fica "Reenviado", e as pendências ainda abertas registram "Manual";
    - simulação: sem reenvio.
  - Ordem das abas: "E-mails" | "E-mails enviados" | "Histórico de alterações".
- **Painel "Email" que fechava ao clicar** (aberto pelo Histórico de Alterações e de Suspensões):
  - a causa era um Dialog do Radix tratando o painel, que é outra camada, como clique fora;
  - o painel e as demais camadas que abrem sobre outras passaram a usar `CamadaModal` (`components/ui-gerdab/CamadaModal.tsx`, sobre o Dialog do Radix): painel "Email", histórico de envios, prévia da cobrança, lote, confirmação de Parâmetros e detalhes de Configurações;
  - só a camada de cima responde; fecha por "Voltar", "Cancelar", depois de enviar ou com Esc; clique fora não fecha; ao fechar, volta para a camada de baixo.
- **Fundo das modais:** uma classe única, `.camada-modal-fundo` em `styles.css`, igual à das modais do Dashboard (escurecido e desfocado), sem animação quando `prefers-reduced-motion`. Ela vale para:
  - `CamadaModal`;
  - o `DialogOverlay` do shadcn;
  - as modais do Dashboard;
  - as demais modais da GERDAB, do Portal do Servidor e da Área da Associação, inclusive as de Negociações e NUPLA.
  - Com uma modal aberta sobre outra, a de baixo também fica desfocada.
- **Fase 5 (despachos com SEI): cancelada.** O despacho depende do SEI e saiu do escopo desta demanda. A aba "Despachos" foi removida de Configurações.

### 3.39 Painel "Email": seção "Anexos"

Mudança pontual no painel "Email" (04/12/2026), usada em todos os envios de relatório. A HU01 foi atualizada pela usuária (4.2.3 "Anexos", 4.3.1, 4.5.1, 5.2.1, RF002, RF003 e critério de aceite 5) e está **alinhada**. Referência visual: seção "Anexos" da tela "Ofício às Financeiras", com as cores, fontes e raios do protótipo (ícone no tom claro da primária, sem o amarelo da referência).

- **Componente** `components/AnexosEmail.tsx`, entre "Destinatário" e "Assunto" (`PainelEmail`, prop `anexos`):
  - um cartão por arquivo: caixa de seleção (incluir ou retirar), ícone, nome do arquivo em negrito, resumo "N registros · PDF · 120 KB" e os botões "Baixar" e "Visualizar";
  - **Baixar:** o mesmo arquivo do envio, gerado pela camada compartilhada (`buildRelatorioPdfBlob`/`buildRelatorioXlsxBlob`) a partir da mesma spec — filtros da tela ou versão oficial congelada;
  - **Visualizar:** camada `CamadaModal` por cima do painel, com fundo desfocado. PDF: o documento. Excel: as 20 primeiras linhas de cada aba, com "Mostrando X de N linhas";
  - **somente leitura** (`AnexosDoEnvio`): sem caixa de seleção, para o histórico.
- **Regras** (`lib/anexos-email.ts`, `lib/email-relatorios.ts`):
  - o seletor "Formato" saiu. Cada relatório aparece em PDF e em Excel; vem marcado só o formato principal do tipo (`TIPOS_RELATORIO_EMAIL.formatoPrincipal`);
  - sem anexo marcado, "Enviar" fica desabilitado, com "Selecione ao menos um anexo";
  - o limite de Parâmetros › E-mail institucional considera a **soma** dos anexos marcados (mesma mensagem de limite excedido);
  - nome do arquivo legível: "{título} – {competência}.pdf"; na versão oficial, com o número e a referência (ex.: "Fechamento de Pagamento – Relatório nº 1 – Adimplentes – Julho 2026.xlsx").
- **Anexos por envio:** relatórios comuns (menu Exportar, Dashboard, NUPLA): PDF e Excel com os filtros da tela. Oficiais (Alterações, Suspensões, Aprovado pelo gerente, ressarcimento de meses anteriores, histórico do Fechamento): arquivos da versão emitida. Fechamento ao final da emissão: Adimplentes e Inadimplentes, cada um em PDF e Excel, com os dois em Excel marcados. Comprovante de Rendimentos (Servidor): um anexo, o PDF do ano, com "Baixar" e "Visualizar" na confirmação. Cobrança de pendências (ficha, Planilhas, lote e reenvio): sem a seção.
- **"Detalhes do relatório":** só filtros aplicados e versão oficial (número, data/hora e responsável). Registros e tamanho estão no resumo de cada anexo.
- **Histórico e reenvio:**
  - o registro do envio guarda `anexos` (nome, formato, registros e tamanho). Registros anteriores derivam a lista do antigo `formato` (`anexosDoRegistro`);
  - o histórico de envios de cada relatório e o detalhe de Configurações › E-mails enviados mostram a seção "Anexos" só de leitura, com "Baixar" e "Visualizar" do conteúdo congelado;
  - no reenvio, o painel lista só os anexos do envio original, já marcados: pode desmarcar, não acrescentar.
- **Como testar:** Documentação e Pendências › Exportar › Enviar por e-mail (Excel marcado, PDF desmarcado; visualizar os dois; enviar só o Excel e conferir em Configurações › E-mails enviados); Fechamento › Gerar relatório para o NURFI › Enviar por e-mail (quatro anexos); desmarcar tudo; reduzir o limite em Parâmetros; Comprovante de Rendimentos (Servidor); cobrança na ficha do servidor, sem anexos.

---

## 4. Fora de escopo (decisão explícita, registrada desde já)

- ~~Ressarcimentos/retroativos — motor de cálculo, casos especiais e tela administrativa
  dedicada.~~ **Implementado** na ata de 22/09/2026 (ver seções 3.20 a 3.30) — motor
  (`ressarcimento-retroativo.ts`), fila de análise, relatório NURFI retroativo, planilhas de
  associação e a integração com o retroativo leve legado (que permanece intacto, agora só como
  referência histórica). O que continua fora desta rodada: negociação/parcelamento com
  operadoras (o módulo de Negociações agora existe — ver `docs/MODULO_NEGOCIACOES.md`; o retroativo continua sem parcelamento), integração automática com contracheque real, e o texto institucional definitivo do
  relatório retroativo (ver seção 5).
- Integração real com SEI (links diretos, blocos de assinatura, abertura de processo),
  integração com GOV.BR (assinatura) e integração com WhatsApp — todas citadas na ata como
  dependentes de definição institucional/técnica ainda não fechada.
- Dashboard via ferramenta de BI externa (Grafana etc.) — quando implementado, o painel
  operacional será nativo do protótipo.
- **Central de Notificações consolidada no Dashboard da GERDAB** — **parcialmente superado:** hoje existem o sino do Admin, contadores
  de não lidas no menu e nos indicadores do Dashboard e a modal "Atualizações do dashboard" (ver
  `DASHBOARD_GERDAB_NUPLA_TEMA_NOTIFICACOES.md`, §4). Segue como evolução futura uma central com priorização, destinatários
  individuais e página "Ver todas". Texto original (registrado ao final da Fase 11,
  27/09/2026) — não faz parte desta entrega uma central única, na página inicial/Dashboard da
  GERDAB, que reúna alertas de atividades que demandem acompanhamento ou atuação da unidade
  (requerimentos pendentes, solicitações de complementação, planilhas recebidas das associações,
  registros em "Requer análise", e outras ocorrências relevantes). Fica registrado como
  **evolução futura**, com levantamento próprio ainda a fazer para definir regras de geração,
  destinatários, priorização, leitura/não leitura, direcionamento à funcionalidade de origem e
  tratamento das notificações — nada disso deve ser inventado ou antecipado sem esse
  levantamento. **Isto não tira de escopo os alertas contextuais já existentes dentro das
  funcionalidades atuais** (ex.: card "Retroativos pendentes" no Dashboard — seção 5.4 de
  `MODULO_PAGAMENTO.md`; sino de notificações do Servidor — seção 3.13 de `MODULO_PAGAMENTO.md`;
  indicadores de pendência nas telas do Ressarcimento Retroativo) — só a centralização desses
  eventos numa Central própria é que fica fora desta entrega.
- "Relatório por sexo" — a própria ata marca como baixa prioridade, fora do MVP.
- Relatórios do sistema legado marcados "Descontinuar" na ata (débito em folha, incoerências de
  migração, comparação/correção de dependentes do legado, valor médio por seguradora).
- Atualização cadastral periódica com bloqueio de ações — periodicidade e regras ainda "a
  definir" segundo a própria ata; entrará como uma etapa mais leve (confirmação simples, sem
  bloqueio automático completo).
- ~~Exportação real de arquivo (Excel/PDF) do relatório para o NURFI — mock em toda a Parte 2.~~
  **Implementado** para o Relatório Financeiro Retroativo (seção 3.23) e para o Fechamento de
  Pagamento/seu Histórico (seções 3.29-3.30) — PDF/XLSX reais via `RelatorioExportSpec`/
  `ExportarRelatorio`, nenhum mock. Outros relatórios do módulo (Extrato/Histórico de
  Comprovações, Documentação e Pendências) continuam sem exportação — ver seção 5.

## 5. Pendências

- **Faixa etária dos dependentes** (Visões Gerenciais, §3.13) — resolvida para titulares
  (`dataNascimento` real, cálculo real); dependentes continuam só como contagem por titular em
  `servidoresList`, sem data de nascimento individual — a coluna "Dependentes" da tabela de
  faixa etária mostra "—", não um número calculado. Resolver quando `servidoresList` passar a
  registrar dependentes como itens individuais (como já acontece no cenário do Módulo de
  Cadastro, `Dependente.dataNascimento`).
- **Agregação macro de Situação do Beneficiário Titular por operadora** (Visões Gerenciais,
  §3.14) — hoje as duas tabelas (por operadora e por situação do titular) são independentes; se
  a GERDAB precisar cruzar as duas dimensões (ex.: quantos "Servidor efetivo ativo" tem cada
  operadora), isso é uma extensão futura, não fabricada nesta rodada por não haver pedido
  explícito nem regra validada de como apresentar esse cruzamento.
- **`servidorAtual` (ficha do Módulo de Cadastro) não expõe "Situação do beneficiário titular"
  como campo próprio** — só `ServidorListItem`/`servidoresList` (base usada pelo Módulo de
  Relatórios) ganhou esse campo. `servidorAtual` é um objeto de formato diferente, usado só na
  ficha administrativa individual; unificar os dois cadastros não fazia parte deste pedido.
- **Evolução de Servidores no Teto ao longo de competências** (Visões Gerenciais, §3.12/§3.14) — não
  implementada porque exigiria um histórico mês a mês de `valorPlano` que não existe; só a
  fotografia atual (quantidade + percentual) foi entregue. Criar esse histórico é um passo
  futuro, não fabricado nesta rodada.
- **"Valor médio por operadora"** (Visões Gerenciais) — calculável a partir do agregado já
  existente (`valorPlano` por titular), mas omitido da tela por decisão da stakeholder (baixa
  relevância atual); ativar se essa avaliação mudar.
- **Exportação (PDF/.xlsx) de todos os relatórios do módulo** — pedido explícito do usuário
  (§3.10): todo relatório construído neste módulo deve poder ser exportado como PDF ou .xlsx.
  **Resolvido para o Fechamento de Pagamento** (tela e Histórico, seções 3.29-3.30) **e o
  Relatório Financeiro Retroativo** (tela e Histórico, seção 3.23). Ainda mock/não implementada
  para Extrato/Histórico de Comprovações, Documentação e Pendências, Beneficiários/Contratos.
  Quando a exportação real for priorizada para esses últimos, a de Beneficiários/Contratos deve
  incluir telefone/e-mail mesmo não sendo coluna da tabela em tela.
- **Notificação em massa** na Documentação e Pendências (§3.4) — mencionada na arquitetura do
  plano, não implementada ainda; não há função pronta a reaproveitar, criar uma nova ficaria
  para quando for explicitamente priorizado.
- **Critérios técnicos de classificação Adimplente/Inadimplente/Requer análise**
  (`fechamento-pagamento.ts`) — mapeamento tecnicamente coerente com os dados existentes, mas
  ainda não validado como regra de negócio pela stakeholder; só a estrutura de 3 grupos na UI
  está aprovada.
- ~~Se "Requer análise" deve bloquear o fechamento da competência~~ — **resolvido na ata de
  22/09/2026** (seção 3.29): o fechamento passou a ser automático (por data, não mais por botão) e
  "Requer análise" explicitamente **não bloqueia nem é classificado** por ele. Continua em aberto,
  isso sim, **o que fazer** com um registro em "Requer análise" depois que a competência já
  encerrou — decisão explicitamente não tomada, sinalizada no código
  (`getStatusFechamentoAutomatico`, `fechamento-pagamento.ts`) como pendência para a stakeholder.
  - Critério de classificação em si (`statusRequerAnalise`/`statusAdimplente`/
    `statusInadimplente`) continua ajustável só em `fechamento-pagamento.ts`, sem mudar a tela.
- **Vocabulário fechado de "Situação"** na aba Inadimplentes — hoje só "Suspender" é produzido
  automaticamente; confirmar com a GERDAB se há outros valores usados na prática.
- **Significado da coluna "QT"** — tratada como sequencial de exibição, não indicador (ver 3.1).
- **"Competência de pagamento"** distinta de "competência de referência" — hoje exibe o mesmo
  valor; confirmar se a distinção existe na prática antes de criar um campo novo.
- **Formato/colunas exatas do relatório entregue ao NURFI** além dos campos já implementados
  (Matrícula, Nome, Valor, Situação, Motivo, Observação) — não definido, nem inventado.
- **Finalidade exata do "Relatório IRPF"** do SISPRO — a futura consolidação em "Documentação e
  Pendências" é interpretação atual, não substituição definitivamente validada.
- Identificador de conferência (CPF vs. matrícula) resolvido só para a ASSETRAN nesta rodada —
  ver ressalva na seção 2.1.
- Periodicidade da confirmação cadastral (etapa ainda não implementada).
- Expandir `beneficiariosPagamento` para múltiplos servidores/grupos familiares — necessário
  para o Fechamento de Pagamento (e as Visões Gerenciais, quando implementadas) refletirem a
  escala real da GERDAB; hoje o cenário tem só 1 servidor titular (ver 3.1).
- **Modelo `.xlsx` definitivo da planilha de associações + validação automática por OCR na
  conferência** (seção 2.3) — planejado para uma rodada futura; até lá, a lista de campos
  exibida na tela (5 campos essenciais) é só uma simplificação da comunicação ao usuário, e a
  validação da conferência continua sendo simulada (`dadosSimulados` fixo), não real.

**Pendências da ata 22/09/2026 (Ressarcimento Retroativo e Evoluções, seções 3.20-3.30), ainda sem
decisão definitiva:**

- **Motivo por solicitação ou por competência** (seção 3.21) — o motor assume um motivo por
  solicitação (todas as competências dela compartilham); não confirmado se competências de motivos
  diferentes podem coexistir numa mesma solicitação.
- **Lista final de motivos padronizados e redação institucional da Observação** (seção 3.23) —
  catálogo (`comprovante_pagamento`, `inclusao_dependente`, etc.) e textos de
  `OBSERVACAO_POR_MOTIVO` são provisórios, pendentes de validação institucional.
- **"Solicitar Correção" no fluxo retroativo novo** — deliberadamente fora do escopo (seção 3.22)
  até existir um requisito validado; hoje só decisão binária Aprovado/Negado por competência.
- **Conteúdo definitivo dos modelos retroativos ASSEFAZ/ASSETRAN** (seção 3.24) — os arquivos reais
  da stakeholder foram usados só como referência de conteúdo; a estrutura de colunas do protótipo
  ainda não foi confrontada com um modelo real definitivo.
- **Texto institucional definitivo do Relatório Retroativo** (seção 3.23) — mesma natureza da
  pendência de Observação acima, específica deste relatório.
- **Negociação/parcelamento com operadoras** (retroativo) — aguarda decisão de gestão, fora desta
  rodada (seção 3.20/4).
- **Calendário oficial de feriados para produção** (`dias-uteis.ts`, seções 3.21/3.29) — "dia
  útil" no protótipo é só seg-sex; produção precisa do calendário institucional real (2º/3º dia
  útil do Fechamento automático e do ciclo do Retroativo dependem diretamente disso).
- **Direcionamento efetivo de um envio tardio ao ciclo seguinte, só para o Fechamento ordinário**
  (seção 3.29) — implementado no envio do servidor (`servidor.pagamentos.enviar.tsx`); o que fazer
  com um registro que **já existia** (em qualquer estado) no momento da virada do ciclo continua
  sem regra definida — nunca é movido/reclassificado automaticamente, mas o tratamento posterior
  segue pendente, a levantar com a stakeholder.
- **Estratégia de migração/integração real dos registros do retroativo leve legado** (seção 3.27)
  — o protótipo manteve os dois fluxos coexistindo por serem poucos registros mockados; uma
  migração de dados reais de produção (ou descontinuação efetiva do legado) é decisão de produção,
  não resolvida aqui.
- **Expandir `beneficiariosPagamento` para múltiplos servidores/grupos familiares** — pendência já
  registrada acima (ver bullet sobre isso mais acima nesta seção) — também afeta diretamente o
  volume de demonstração do Ressarcimento Retroativo e do Histórico do Fechamento (seções
  3.29-3.30), que hoje mostram poucos registros pelo mesmo motivo.

### 5.x Dívida técnica — avisos de hidratação (SSR × localStorage) — Etapa 1 de estabilização

O protótipo renderiza no servidor (sem `localStorage`) e hidrata no navegador (com os dados do `localStorage`/massas demonstrativas). Telas que **leem o
`localStorage` durante a renderização** geram, em carga completa (F5/primeiro acesso), o aviso "Hydration failed" no console; o React refaz a árvore no
cliente e a tela fica correta — **não há perda de dados nem de função**, e nenhuma regra de negócio é afetada. Situação (validada em 22/10/2026):

| Rota | Divergência observada | Situação |
|---|---|---|
| `/admin/relatorios` (Central) | indicadores do Fechamento (2 × 0) | **Corrigido**: resumo calculado após montar (placeholder "—" no HTML inicial) |
| `/admin/relatorios/pagamentos` | contagem (3 × 1) | **Pendente** |
| `/admin/retroativos` | filtro "Com atualização (1)" × "Com atualização" | **Pendente** |
| `/admin/comprovantes` | cartão a mais na lista | **Pendente** |
| `/admin/requerimentos` | lista × cartão de lista vazia | **Pendente** |

Já corrigidos por divergência de **perfil** (`prosaude_role`): `AdminLayout` (menu "Parâmetros" e nome do usuário), `/admin/parametros` e o texto "Perfil ativo"
de `/admin/comprovantes`, via `useAdminRole` (`src/lib/use-admin-role.ts`). Direção recomendada para as pendentes (fora desta etapa): ler o armazenamento
só após montar (estado + efeito) ou com `useSyncExternalStore` e *snapshot* de servidor, **sem** alterar persistência, massas demonstrativas ou históricos.

## 6. Backlog de refinamento (rodada posterior)

Ajustes visuais/funcionais menores identificados durante a implementação, mas conscientemente
adiados para uma rodada de refinamento — a estrutura funcional atual foi validada pelo usuário
como adequada; estes são polimentos, não bloqueadores.

- **Aviso técnico sobre a massa reduzida de dados** (`admin.relatorios.pagamentos.tsx`, banner
  "O cenário de dados do Módulo de Pagamento hoje cobre 1 grupo familiar...") — retirar da
  interface final voltada ao usuário. A informação continua registrada apenas na documentação
  (seção 3.1 acima e seção 5, "Expandir `beneficiariosPagamento`...") — o código/UI não deve
  expor esse tipo de nota técnica ao usuário final.
- **Campos ainda não definidos, apresentados como "(a validar)"** (ex.: coluna "Competência de
  pagamento" na aba Adimplentes, "QT (a validar)" na aba Inadimplentes) — devem ser **ocultados**
  da interface final enquanto não confirmados com a stakeholder, em vez de exibidos com um rótulo
  "(a validar)" visível ao usuário. Ajustar quando essas colunas forem confirmadas ou descartadas
  (seção 5, pendências correspondentes).
