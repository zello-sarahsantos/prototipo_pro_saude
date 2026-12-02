# Documentação Técnica — Módulo de Pagamento (Pró-Saúde)

> **Última atualização:** 2026-08-03 (via sessão de desenvolvimento assistido — Etapa A: multi-arquivo/consolidação, seção 3.17; Etapa B: elegibilidade por assistência + documento complementar, seção 3.18; simulação de perfil empresarial via `localStorage` + detecção automática de tipo pelo nome do arquivo, seção 6, regras 31b/31c)
> **Branch de trabalho:** `feature-modulo-pagamentos`
> **Status de commit:** ver seção 13 (Histórico das Decisões) e `git log` — há trabalho commitado e trabalho ainda não commitado (ver `git status` no momento da leitura deste documento para o estado exato).

Este documento descreve o estado **exato** do Módulo de Pagamento do protótipo Pró-Saúde, incluindo decisões de arquitetura, regras de negócio, fluxos, modelo de dados e pendências. Foi escrito para permitir que qualquer desenvolvedor (humano ou IA) continue o desenvolvimento sem precisar reconstruir o contexto a partir do zero.

---

## 1. Visão Geral do Projeto

### 1.1 Objetivo do protótipo
O `prototipo_pro_saude` é um protótipo navegável (React + TanStack Router + TanStack Start, sem backend real) do sistema **Pró-Saúde** do DETRAN/GERDAB. Ele simula o fluxo de gestão do auxílio-saúde de servidores públicos: cadastro do titular e dependentes, requerimentos (inclusão, mudança de plano, exclusão, alteração de valor), e — o escopo deste documento — o **Módulo de Pagamento**, que trata do envio, conferência e aprovação de comprovantes mensais de pagamento do plano de saúde.

Todo o "backend" é simulado com dados mock em `src/lib/mock-data.ts` e persistência em `localStorage` (ver seção 8). Não há chamadas de rede, autenticação real ou OCR real — tudo é determinístico e mockado por convenção de nome de arquivo (ver seção 3.2).

### 1.2 Perfis existentes
O protótipo simula 4 perfis, cada um com seu próprio layout e conjunto de rotas:

| Perfil | Layout | Como é selecionado |
|---|---|---|
| **Servidor** | `ServidorLayout.tsx` | Rota `/login` → opção "Servidor" |
| **Analista** | `AdminLayout.tsx` (compartilhado com Gerência) | Rota `/login` → opção "Analista" → grava `localStorage.prosaude_role = "analista"` |
| **Gerência** | `AdminLayout.tsx` (compartilhado com Analista) | Rota `/login` → opção "Gerência" → grava `localStorage.prosaude_role = "gerencia"` (também é o valor **default** se a chave não existir — ver `getAdminRole()` em `AdminLayout.tsx`) |
| **Associação** | Layout próprio (`associacao.*`) | Rota `/login` → opção "Associação", ou link direto "Sou uma Associação Externa" |

**Regra de permissão consolidada (atualizada — Etapa 1, ver seção 13, decisão 30):** Analista e Gerência têm **exatamente as mesmas ações** sobre comprovantes/retroativos — não há mais ações exclusivas de nenhum dos dois papéis nesse fluxo (a antiga 2ª alçada obrigatória da Gerência foi removida). A única diferença entre os dois perfis é o item "Parâmetros" no menu, exclusivo da Gerência e sem relação com o Módulo de Pagamento (ver seção 5.1).

### 1.3 Escopo atual do Módulo de Pagamento
O Módulo de Pagamento cobre integralmente:
- Envio de comprovante pelo Servidor (documento individual e fatura técnica multi-beneficiário).
- Leitura simulada por IA/OCR com 3 etapas visuais, incluindo falha de legibilidade e extração parcial.
- Conferência de campos extraídos pelo Servidor, com nível de confiança e preenchimento manual.
- Resumo por documento + Resumo consolidado da competência (contando todos os beneficiários da família, inclusive os sem comprovante).
- Conclusão explícita da competência pelo Servidor (registro, não reenvio).
- Alertas de competências sem envio e de competências incompletas.
- Fila de conferência do Analista com aprovação, aprovação com ressalva, solicitação de correção e recusa.
- ~~Fluxo retroativo completo com dupla alçada (Analista → Gerência), incluindo devolução e recusa específica de retroativo.~~ **Correção de contradição documental (auditoria de 27/09/2026):** este bullet ficou desatualizado — a dupla alçada foi removida (Etapa 1 do alinhamento de stakeholder, decisão 30, seção 13) antes mesmo da ata de 22/09/2026. O fluxo retroativo (completo, com recusa específica) continua no escopo do módulo; o que não existe mais é a hierarquia Analista → Gerência: qualquer um dos dois decide sozinho, sem devolução.
- Histórico e notificações do Servidor refletindo cada decisão do Analista/Gerência.
- Persistência total em `localStorage`, testada e validada após F5 em todos os fluxos.

O cenário de dados de referência é fixo e **não deve ser alterado** sem necessidade explícita: **Carlos Eduardo Ramos** (titular), **Marina Ramos** (cônjuge) e **Pedro Ramos** (filho), todos da operadora **Assefaz**. Este grupo é **independente** do `servidorAtual`/`dependentes` usados no Módulo de Cadastro (que usa o cenário "João da Silva"/"Ana da Silva") — os dois cenários **nunca devem ser misturados**.

---

## 2. Arquitetura Atual

### 2.1 Componentes criados (Módulo de Pagamento)

| Componente | Arquivo |
|---|---|
| `BeneficiarioSelector` | `src/components/BeneficiarioSelector.tsx` |
| `ComprovanteUploadBox` | `src/components/ComprovanteUploadBox.tsx` |
| `CamposExtraidosForm` | `src/components/CamposExtraidosForm.tsx` |
| `ResumoPagamento` | `src/components/ResumoPagamento.tsx` |
| `ComprovanteStatusBadge` | `src/components/ComprovanteStatusBadge.tsx` |
| `NotificationBell` | `src/components/NotificationBell.tsx` |
| `ServidorComprovanteDetail` | `src/components/ServidorComprovanteDetail.tsx` |
| `DivergenciaAprovacaoModal` | `src/components/DivergenciaAprovacaoModal.tsx` |
| `DocPreview` | `src/components/DocPreview.tsx` |
| `LendoComprovante` | `src/components/LendoComprovante.tsx` |
| `ConferenciaBeneficiarios` | `src/components/ConferenciaBeneficiarios.tsx` |
| `ConsolidadoCompetencia` | `src/components/ConsolidadoCompetencia.tsx` |
| `ArquivosAnexadosUpload` | `src/components/ArquivosAnexadosUpload.tsx` (adicionado na rodada de multi-arquivo — ver seção 3.17) |

Detalhamento completo de cada um na seção 10. **Nota:** `ComprovanteUploadBox` (single-file) continua existindo e em uso, mas hoje só é usado pelo fluxo pós-submissão de substituição/correção (`ServidorComprovanteDetail`) — o wizard de envio inicial usa `ArquivosAnexadosUpload` (multi-arquivo) desde a rodada descrita na seção 3.17.

### 2.2 Rotas criadas

| Rota | Arquivo | Perfil |
|---|---|---|
| `/servidor/pagamentos` | `src/routes/servidor.pagamentos.index.tsx` | Servidor |
| `/servidor/pagamentos/enviar` | `src/routes/servidor.pagamentos.enviar.tsx` | Servidor |
| `/admin/comprovantes` | `src/routes/admin.comprovantes.tsx` | Analista/Gerência |

Nenhuma rota nova para Associação (fora do escopo desta entrega, por decisão explícita do usuário).

### 2.3 Arquivos modificados (fora dos componentes/rotas novos)

| Arquivo | Natureza da mudança |
|---|---|
| `src/components/ServidorLayout.tsx` | Adiciona sino de notificações no header; adiciona item "Pagamentos" no menu inferior (com badge de contagem); adiciona botão "Sair" à tela Meus Dados (removido do header) |
| `src/components/AdminLayout.tsx` | Adiciona item "Comprovantes" ao menu, visível a Analista e Gerência (não exclusivo) |
| `src/routes/admin.dashboard.tsx` | Adiciona card "Retroativos pendentes" |
| `src/routes/servidor.meus-dados.tsx` | Adiciona botão "Sair" |
| `src/lib/mock-data.ts` | Ver seção 7 (Modelo de Dados) |
| `src/lib/prosaude-storage.ts` | Ver seção 8 (Persistência) |

### 2.4 Helpers e utilitários adicionados

| Arquivo | Função |
|---|---|
| `src/lib/ocr-mock.ts` | Simula extração OCR/IA a partir do nome do arquivo |
| `src/lib/comprovante-status.ts` | Helpers puros para status por beneficiário, divergência e campos |
| `src/lib/competencias-pendentes.ts` | Cálculo de pendências de competência (sem envio / incompleta) |
| `src/lib/notificacoes-pagamento.ts` | Deriva notificações do sino a partir do estado persistido |
| `src/lib/reenvio-comprovante.ts` | Mecânica compartilhada de substituição/reenvio pós-submissão |
| `src/lib/validation-pagamento.ts` | `temPeloMenosNPalavras` — validação de justificativas (Etapa 5, seção 3.22) |
| `src/lib/prazo-competencia.ts` | `estaDentroDoPrazoRelatorio` — indicador de prazo do relatório mensal (Etapa 7, seção 3.24) |

### 2.5 Estrutura de armazenamento (localStorage)
Ver seção 8 completa.

### 2.6 Dados mock utilizados
- `beneficiariosPagamento` (3 registros fixos — Carlos/Marina/Pedro) em `mock-data.ts`.
- `comprovantes` (5 registros seed cobrindo aprovado, em_analise, ilegível, retroativo aguardando analista, e divergência de valor) em `mock-data.ts` — cada um com `arquivos: ArquivoAnexado[]` (ver seção 3.17 e 7).
- `competenciaAtual = "2026-07"`, `competenciaRetroativa = "2026-05"` (legado, mantido por compatibilidade com o seed), `competenciasFechadas = ["2026-04", "2026-05", "2026-06"]`.
- `analistaReferencia = "Sarah Santos"`, `gerenteReferencia = "Francisco"`.
- `tipoPlanoPagamento = "individual_familiar"` e `tiposDocumentoPorPlano` — config do cenário de referência (ver seção 3.17).

---

## 3. Fluxos Implementados

### 3.1 Envio de comprovante (visão geral da máquina de estados)
Arquivo: `src/routes/servidor.pagamentos.enviar.tsx`.

```
selecao → upload → lendo → [ilegivel → upload (retry)]
                         → conferencia_beneficiarios → confirmar_documento
                                                      → (persiste) → resumo_competencia
```

O tipo `Step` (union) é:
```ts
type Step =
  | "selecao"
  | "upload"
  | "lendo"
  | "ilegivel"
  | "conferencia_beneficiarios"
  | "confirmar_documento"
  | "resumo_competencia";
```

**Importante:** não existe mais um passo `"revisao"` simplificado. Antes havia um passo separado para documentos de 1 único beneficiário (formulário simples, sem nível de confiança visível). Isso foi **removido** por decisão explícita — hoje **todo** envio (1 ou N beneficiários) passa por `"conferencia_beneficiarios"` (componente `ConferenciaBeneficiarios`), que sempre mostra todos os campos com badge de confiança e permite edição manual.

O `Stepper` visual (4 rótulos: "Beneficiários", "Documento", "Revisão", "Resumo") mapeia os 7 estados internos em 4 posições via `stepIndex()`.

### 3.2 Leitura por IA/OCR
Componente: `LendoComprovante.tsx`. Estado controlado pelo pai (`enviar.tsx`) via `etapaLeitura: 0|1|2`, `leituraConcluida: boolean`, `leituraFalhouLegibilidade: boolean`.

Sequência visual (checklist de 3 itens, cada um com ✓/✕/spinner/•):
1. "Enviando arquivo"
2. "Verificando legibilidade"
3. "Extraindo campos com IA"

Implementação em `iniciarProcessamento(file)` (`enviar.tsx`): uma cadeia de `setTimeout` aninhados (350ms → 500ms → 500ms → 600ms → 500ms, total ~2450ms) que avança `etapaLeitura` sequencialmente. Se `arquivoEhIlegivel(file.name)` for true na etapa 1, interrompe com `leituraFalhouLegibilidade = true` e depois de 700ms navega para o passo `"ilegivel"`. Caso contrário, chega à etapa 2, roda `gerarCamposExtraidos()` para cada beneficiário selecionado, marca `leituraConcluida = true` e após 500ms navega para `"conferencia_beneficiarios"`.

**Convenção mock determinística** (arquivo `ocr-mock.ts`) — o "resultado" da IA é decidido pelo **nome do arquivo** (não há OCR real):
- Nome contém `"ilegivel"` → `arquivoEhIlegivel()` retorna `true` → interrompe o fluxo.
- Nome contém `"divergente"` (mas não `"pagador"`) → `arquivoEhDivergente()` retorna `true` → campo `valor` extraído vem **R$ 100 acima** do `valorCadastrado` do beneficiário, com confiança `media`.
- Nome contém `"pagador_divergente"` ou `"pagador-divergente"` → `arquivoTemPagadorDivergente()` retorna `true` → campo `pagador` extraído **não é o titular** (ver regra na seção 6).
- Nome contém `"incompleto"` → `arquivoEhIncompleto(nomeArquivo, beneficiario)` retorna `true` para o(s) beneficiário(s) afetado(s):
  - `"incompleto"` sozinho → afeta **todos** os beneficiários do documento.
  - `"incompleto_<primeironome>"` ou `"incompleto-<primeironome>"` (ex: `"incompleto_pedro"`) → afeta **somente** aquele beneficiário — usado para simular fatura técnica com 1 única pendência isolada.
  - Quando incompleto, os campos `nome`, `valor` e `pagador` vêm com `valor: ""` e `confianca: "nenhuma"`.
- Campo `banco` **sempre** vem com `confianca: "nenhuma"` (comportamento incondicional, não é um cenário de teste — é assim por padrão do mock). **Efeito colateral conhecido:** por causa disso, a auto-confirmação "todos os campos em alta confiança" quase nunca dispara sozinha (ver seção 3.6 e seção 12 — Pendências).

`gerarCamposExtraidos()` retorna sempre 7 campos: `nome`, `operadora`, `competencia`, `valor`, `dataPagamento`, `banco`, `pagador`. **Não inclui `cpf`** (limitação conhecida — ver seção 12), enquanto os comprovantes seed em `mock-data.ts` incluem `cpf` em `camposExtraidos`. Essa assimetria é uma inconsistência conhecida e não bloqueante.

### 3.3 Documento ilegível
Se `arquivoEhIlegivel` for true durante a leitura, o passo `"ilegivel"` é exibido: ícone `XCircle`, mensagem explicativa, botão "Reenviar documento" (`reenviar()`) que limpa o arquivo e volta ao passo `"upload"`.

Também existe uma segunda ocorrência desse mesmo padrão de "ilegível" **depois** do comprovante já ter sido persistido, tratada por `ServidorComprovanteDetail.tsx` (ver seção 3.15).

### 3.4 Documento incompleto
Quando um ou mais beneficiários vêm com campos vazios (`valor.trim() === ""`), o componente `ConferenciaBeneficiarios` marca aquele card como "Não identificado" e oferece duas ações: **"Preencher manualmente"** (o próprio `CamposExtraidosForm` já é editável, então "preencher manualmente" hoje é apenas confirmar depois de editar o campo) e **"Reenviar comprovante"** (substitui o arquivo inteiro, reprocessando **todos** os beneficiários do documento — ver regra na seção 3.7).

O botão final "Confirmar e continuar" só habilita quando **todos** os beneficiários estão sem campo vazio E confirmados (`confirmados: Set<string>`).

### 3.5 Revisão dos campos
Unificada com o fluxo de fatura técnica (ver 3.1). `CamposExtraidosForm` é sempre renderizado editável (exceto quando usado em modo leitura pelo Analista/Servidor pós-submissão, via prop `readOnly`). Mostra, por campo: label, ícone de confiança (`ConfiancaIcon`: verde=alta, amarelo=média, vermelho=nenhuma), badge "Não identificado" (campo vazio), badge "Divergente" (para `valor` vs `valorCadastrado`, ou `pagador` vs `nomeTitular`), badge "Preenchido manualmente" (quando `origem === 'manual'`, setado automaticamente ao editar).

### 3.6 Preenchimento manual
Editar qualquer campo em `CamposExtraidosForm` (função `editarCampo`) sempre seta `origem: 'manual'`, independentemente da confiança original. Isso é assim **mesmo que o valor editado seja igual ao original** — não há verificação de "mudou de fato", é comportamento intencional preexistente.

Em `ConferenciaBeneficiarios`, a auto-confirmação (`todaAltaConfianca`) exige que **todos** os campos do beneficiário estejam com `confianca === 'alta'` — como `banco` nunca é alta, **na prática nenhum beneficiário é auto-confirmado hoje**; o Servidor sempre precisa clicar "Confirmar" manualmente em cada card. Isso foi um efeito colateral aceito ao endurecer a regra de auto-confirmação (antes só considerava o campo `valor`).

### 3.7 Fatura técnica
`tipoDocumento === 'fatura_tecnica'` é apenas uma sugestão de UI no seletor de tipo de documento — **não força** seleção múltipla de beneficiários (regra herdada do handoff original). Quando `beneficiariosSelecionados.length > 1`, o comprovante final grava `gruposExtraidos: { beneficiarioId, campos }[]` (um conjunto de campos por beneficiário) em vez de usar só `camposExtraidos` (usado quando há exatamente 1 beneficiário).

**Regra de reenvio em fatura técnica (decisão explícita do usuário):**
- **"Preencher manualmente"** corrige apenas os dados daquele beneficiário específico (edição inline no formulário).
- **"Reenviar comprovante"** substitui a **fatura técnica inteira** — novo arquivo, novo OCR rodado para **todos** os beneficiários do documento (função `onSubstituirArquivo` → chama `iniciarProcessamento(novoArquivo)` de novo).
- **Não existe** reenvio individual de "apenas a parte de um beneficiário" dentro do mesmo comprovante multi-beneficiário. Se o servidor quiser mandar um documento separado só para 1 pessoa (ex: Pedro), isso é tratado como um **documento complementar independente** (novo `Comprovante`, `beneficiarioIds: ['ben-filho']`), **não** um "arquivo por beneficiário" dentro do registro existente. Por decisão explícita, **não foi criado** um campo `arquivoPorBeneficiario` — essa é uma simplificação intencional do protótipo.

### 3.8 Documentos complementares
Regra geral (já existia desde a Etapa 1, reafirmada nas etapas seguintes): **múltiplos documentos por beneficiário na mesma competência são permitidos e nunca se sobrescrevem**. `BeneficiarioSelector` detecta isso e mostra o aviso "Já existe comprovante enviado nesta competência — este será um documento complementar." (função `jaTemDocumento`, que compara `beneficiarioIds.includes(id) && competencia === competencia`).

O caminho para criar um documento complementar é sempre o mesmo wizard de envio (`/servidor/pagamentos/enviar`), seja disparado organicamente (usuário volta e envia de novo) ou via os botões "Anexar comprovante do dependente" / "Anexar comprovante" do Resumo da Competência ou do alerta de "Competência incompleta".

### 3.9 Resumo da competência
Componente: `ConsolidadoCompetencia.tsx`. Exibido como o último passo (`"resumo_competencia"`) do wizard de envio, **depois** do documento atual já ter sido persistido (ver 3.10). Ele **só lê dados persistidos** via `getComprovantesUnificados()` filtrado por competência — nunca combina "documento em memória" com "documentos salvos" (decisão explícita para simplificar e evitar duplicidade — ver seção 13).

Exibe:
- Contadores "Documentos" (total de comprovantes da competência) e "Pendências" (quantidade de **beneficiários únicos**, não documentos, com alguma pendência — ver regra de deduplicação na seção 6).
- Para cada beneficiário **sem comprovante e não dispensado**: alerta vermelho com "{nome} ainda não tem comprovante" + botões **"Anexar comprovante do dependente"** e **"Continuar sem este beneficiário"** (este último abre uma confirmação inline antes de gravar a dispensa).
- Lista consolidada de **todos** os beneficiários (`beneficiariosPagamento`, sempre os 3), mesmo os sem comprovante ou dispensados:
  - Com documento: soma de todos os valores extraídos dele nesta competência (`formatCurrency(l.total)`), mais um aviso italic "Pendência neste documento" se aplicável.
  - Dispensado: texto italic "Sem comprovante — não incluída nesta competência" **e continua com botão "Anexar comprovante"** (a dispensa não remove a visibilidade, só o alerta ativo — ver regra 6.9).
  - Sem comprovante e não dispensado: sem linha de valor (já coberto pelo alerta acima).
- "Total do grupo familiar" (soma de todos os totais).
- Nota fixa sobre o teto de R$ 4.000,00 (não há validação de teto implementada, é só texto informativo).
- Se já existir uma conclusão registrada para a competência: linha "Competência concluída em {data}".
- Botão final **"Concluir envio da competência"** — desabilitado enquanto houver algum beneficiário sem comprovante e não dispensado (`pendenciaAtiva`).

### 3.10 Conclusão da competência
Ação do botão "Concluir envio da competência" → `handleConcluir()` em `enviar.tsx` → chama `saveConclusaoCompetencia(competencia)` (grava em `localStorage`) e navega para `/servidor/pagamentos`. **Esta ação nunca cria ou altera um `Comprovante`** — é puramente um registro de "o servidor revisou e fechou conscientemente esta tela".

**Regra crítica de invalidação:** sempre que `addComprovantePagamento()` é chamado (um novo documento é persistido, seja pela rota de envio, seja pelo "Anexar comprovante do dependente"), a função automaticamente chama `invalidarConclusaoCompetencia(comprovante.competencia)` — apagando qualquer conclusão anterior daquela competência. Isso força o servidor a "concluir de novo" toda vez que o conjunto de documentos muda depois de uma conclusão já registrada. Implementado dentro de `prosaude-storage.ts`, não na UI — portanto vale para **qualquer** caminho de código que chame `addComprovantePagamento`.

### 3.11 Competências pendentes (dois tipos distintos)
Módulo: `src/lib/competencias-pendentes.ts`. Dois conceitos **deliberadamente separados**:

1. **"Competência sem envio"** (`getCompetenciasPendentes()`): competência em `competenciasFechadas` para a qual **nenhum** comprovante (de nenhum beneficiário) existe. ~~Exibido em `servidor.pagamentos.index.tsx` como banner vermelho "Competências pendentes (N)"... botão "Enviar retroativo" (link para `/servidor/pagamentos/enviar?competencia=X`).~~ **Atualizado — ata 22/09/2026 (`MODULO_RELATORIOS.md`, seção 3.27):** a função continua exatamente a mesma, mas o consumo mudou — o resultado agora alimenta `RessarcimentoRetroativoBloco` (`competenciasIdentificadas`, em `servidor.pagamentos.index.tsx`), que lista essas competências dentro do bloco do Ressarcimento Retroativo e leva para `/servidor/retroativo/novo`, não mais para um botão "Enviar retroativo" apontando ao envio de comprovante comum. Isso fecha a porta que ainda existia para abrir `/servidor/pagamentos/enviar` numa competência fechada sem já ter um registro legado.
2. **"Competência incompleta"** (`getBeneficiariosFaltantes(competencia)`): a competência **já tem** pelo menos 1 comprovante, mas nem todos os beneficiários ativos e não dispensados estão cobertos por um documento legível. Aplicado hoje **apenas à `competenciaAtual`** (decisão de escopo — não foi estendido a competências fechadas/retroativas, ver seção 12). Exibido como banner âmbar "Competência {mês} incompleta" em `servidor.pagamentos.index.tsx`, com 2 motivos possíveis por beneficiário:
   - `"sem_comprovante"`: nenhum documento dele nesta competência → botão "Anexar comprovante" (link com `search: { competencia, beneficiario }`).
   - `"documento_ilegivel"`: todos os documentos dele nesta competência estão ilegíveis ou com campo vazio → botão "Substituir documento" (abre `ServidorComprovanteDetail` diretamente, reaproveitando o fluxo de substituição já existente).

Um beneficiário **dispensado** (`getBeneficiariosDispensadosIds`) nunca aparece em `getBeneficiariosFaltantes` — a dispensa suprime tanto o alerta de "sem envio" (indiretamente, pois dispensa só existe por competência que já tem outros documentos) quanto o de "incompleta".

### 3.12 Retroativos
Ver detalhamento completo na seção 4 (Analista/Gerência — hoje com ações idênticas) — aqui documentamos só o lado do Servidor.

`isRetroativo = competencia !== competenciaAtual` (comparação genérica, não mais um valor único fixo `competenciaRetroativa` — generalizado na etapa das "competências sem comprovante" para suportar `competenciasFechadas` como lista). Ao selecionar uma competência fechada em `"selecao"`, o campo "Justificativa do atraso" torna-se obrigatório (`podeAvancarSelecao` exige `justificativaAtraso.trim().length > 0`). No momento da persistência (`confirmarDocumento()`), `status` inicial é `"retroativo_aguardando_aprovacao"` em vez de `"em_analise"`.

**(Atualizado — Etapa 1 do alinhamento de stakeholder, ver seção 13, decisão 30)** O retroativo **não exige mais 2ª alçada obrigatória**. Estados possíveis do ciclo de vida retroativo (todos em `StatusComprovante`):
```
retroativo_aguardando_aprovacao → retroativo_aprovado          (Analista OU Gerência — mesma ação, sem hierarquia)
                                 ↘ retroativo_recusado (terminal — Analista OU Gerência)
                                 ↘ correcao_solicitada (Analista OU Gerência)
```
`retroativo_aguardando_analista`, `retroativo_aguardando_gerencia` e `retroativo_devolvido` continuam no union `StatusComprovante` **apenas como legado** — nenhum código novo os produz; existem só para exibir corretamente registros antigos já persistidos em `localStorage` de sessões de teste anteriores (ver seção 7).

**Atualização — ata 22/09/2026 (ver `MODULO_RELATORIOS.md`, seções 3.20-3.30):** este fluxo
("retroativo leve") **deixou de ser o caminho de entrada para competências passadas**. O dropdown
de competência em `servidor.pagamentos.enviar.tsx` não oferece mais escolha livre de competências
fechadas (`isRetroativo = competencia !== competenciaAtual` continua existindo no código, mas só
se torna verdadeiro pelo caminho do alerta de um registro legado já existente, nunca por uma nova
escolha do servidor). A porta de entrada única para novas competências passadas é o
Ressarcimento Retroativo (`servidor.retroativo.novo.tsx`). Nada nesta seção 3.12 foi alterado —
tudo descrito aqui continua valendo tal como está, só como **referência histórica**: os registros
`retroativo_*` que já existiam continuam sendo lidos normalmente pelo Histórico de Comprovações e
pelo Fechamento de Pagamento, só não recebem mais nenhum envio novo.

### 3.13 Notificações
Módulo: `src/lib/notificacoes-pagamento.ts`, consumido por `NotificationBell.tsx` (badge de contagem + dropdown). Duas fontes combinadas (nesta ordem: pendências primeiro, depois status):
1. **Notificações por competência pendente** ("sem envio"): uma por competência em `getCompetenciasPendentes()`, mensagem "Você não enviou comprovante da competência de {mês} — prazo encerrado."
2. **Notificações por status mais recente por beneficiário**: para cada beneficiário, pega o **último** comprovante relevante (competência atual OU qualquer retroativo, `relevantes = comprovantes.filter(c => c.competencia === competenciaAtual || c.isRetroativo)`) e, se o status dele tiver uma mensagem mapeada em `statusNotificaveis`, gera 1 notificação.

Status mapeados para notificação: `ilegivel`, `correcao_solicitada`, `aprovado`, `aprovado_com_ressalva`, `recusado`, `retroativo_aguardando_aprovacao`, `retroativo_aprovado`, `retroativo_recusado`. **Não gera notificação** para `em_analise`, `processando`, `revisao` (obsoleto), `retroativo_aguardando_analista`/`retroativo_aguardando_gerencia`/`retroativo_devolvido` (legado — ver 3.12) — nenhuma mensagem mapeada para esses.

> **Lado administrativo (GERDAB):** a chegada de comprovantes (novo e corrigido/reenviado, em `em_analise` ou
> `retroativo_aguardando_aprovacao`) gera notificações do **Admin** — sino, contador do item "Comprovantes" do menu e do
> indicador Comprovantes do Dashboard (o reenvio também aparece em "Prazos e alertas documentais"). Esse modelo é separado
> deste (do Servidor), tem leitura persistida por perfil e está em `docs/DASHBOARD_GERDAB_NUPLA_TEMA_NOTIFICACOES.md`, §4.
> O Dashboard também lista "correção solicitada" e "documento complementar solicitado" como solicitações aguardando envio do
> Servidor (somente leitura; o tratamento continua em `/admin/comprovantes`).

**Limitação conhecida (sino do Servidor):** notificações não são "lidas/marcadas" — são recalculadas do zero a cada render (`useEffect` em `NotificationBell`), não há persistência de "já vi essa notificação".

### 3.14 Persistência
Ver seção 8 (completa).

### 3.15 Correção e reenvio (pós-submissão)
Diferente do fluxo de envio inicial (seção 3.1-3.7), esta seção trata de comprovantes **já persistidos** que precisam ser corrigidos. Componente: `ServidorComprovanteDetail.tsx`, aberto a partir de qualquer card em `servidor.pagamentos.index.tsx` (tanto "Situação da competência" quanto "Histórico de envios"), ou diretamente pelo botão "Substituir documento" do alerta de competência incompleta.

Mecânica compartilhada em `src/lib/reenvio-comprovante.ts`:
- `processarNovoArquivo(comprovante, beneficiario, arquivo)`: roda o mock de OCR (`arquivoEhIlegivel` + `gerarCamposExtraidos`) para o novo arquivo.
- `confirmarReenvio({ comprovante, beneficiarioId, novoArquivo, novoStatus, campos, autor })`: grava a versão anterior em `versoesAnteriores` (arquivo, data, status antigos), atualiza o **mesmo** `Comprovante` (nunca cria um novo registro), registra uma entrada em `aprovacoes` com `etapa: "servidor"` e `acao` = `"documento_substituido"` (se `novoStatus === "ilegivel"`) ou `"reenviado"` (se `novoStatus === "em_analise"`).

Duas ações do Servidor, por status:
- **Status `ilegivel`** → botão "Substituir documento": upload de novo arquivo, reprocessa, se ainda ilegível mostra "O novo documento também está ilegível" com "Tentar novamente"; se legível, mostra `CamposExtraidosForm` editável e "Confirmar reenvio" → `confirmar(beneficiarioId, "em_analise")`.
- **Status `correcao_solicitada`** → mostra o motivo informado pelo Analista (última entrada em `aprovacoes` com `acao === 'correcao_solicitada'`) + botão "Corrigir e reenviar" (mesma mecânica do "Substituir documento" acima).
- **Status `recusado`** ou **`retroativo_recusado`** → **somente leitura, terminal**. Nenhum botão de ação — decisão explícita: "Recusar é sempre terminal; apenas Solicitar Correção permite reenvio" (ver seção 13).
- Demais status (`em_analise`, `retroativo_aguardando_aprovacao`, `aprovado`, `aprovado_com_ressalva`, `retroativo_aprovado`, e os legados `retroativo_aguardando_analista`/`retroativo_aguardando_gerencia`/`retroativo_devolvido` — ver 3.12) → somente leitura, cada um com seu próprio texto explicativo e, quando aplicável, `HistoricoAlcadas` (lista cronológica de todas as `aprovacoes` daquele beneficiário).

### 3.16 Histórico
`servidor.pagamentos.index.tsx`, seção "Histórico de envios": lista **todos** os comprovantes da competência atual E de qualquer outra competência (`comprovantes` = todos, sem filtro de competência nessa lista especificamente — note que a seção "Situação da competência atual" É filtrada por competência, mas "Histórico de envios" mostra tudo), em ordem reversa (mais recente primeiro, via `.slice().reverse()`), cada item clicável abrindo `ServidorComprovanteDetail`.

### 3.17 Multi-arquivo por envio, consolidação de campos e navegação do Resumo

**Contexto da mudança:** o modelo original (Etapas 1-3) permitia exatamente **1 arquivo por envio**. O usuário identificou que, na prática, a informação de um pagamento frequentemente chega em **mais de um arquivo complementar** (ex: fatura técnica + comprovante de pagamento; boleto + comprovante PIX) e pediu que o protótipo consolidasse os dados desses arquivos em vez de tratá-los como envios totalmente independentes. Esta seção documenta a evolução do modelo para suportar isso.

**Upload multi-arquivo (`ArquivosAnexadosUpload.tsx`, usado no passo `"upload"` de `enviar.tsx`):**
- O Servidor pode anexar 1 ou mais arquivos ao mesmo envio (botão "Adicionar outro arquivo" após o primeiro).
- Cada arquivo anexado tem seu próprio grupo de marcadores (toggle buttons, visualmente parecidos com checkboxes) indicando quais **tipos documentais** (`TipoDocumentoArquivo`) aquele arquivo específico contém — um mesmo arquivo pode ter mais de um tipo marcado (ex: um único PDF que já é ao mesmo tempo "Fatura Técnica" e "Comprovante de Pagamento").
- Os tipos disponíveis para marcação são filtrados por `tiposDocumentoPorPlano[getTipoPlanoPagamento()]` (ver seção 6, regra de plano empresarial x individual/familiar — `getTipoPlanoPagamento()` lê de `localStorage`, permitindo simular o perfil empresarial sem editar código) — por padrão (`individual_familiar`), os tipos oferecidos são Boleto, Recibo, Demonstrativo de Pagamento e Comprovante de Pagamento (Fatura Técnica só aparece no perfil empresarial).
- Cada arquivo anexado já chega com os tipos **pré-marcados automaticamente** quando o nome do arquivo contém a palavra-chave correspondente (`detectarTiposPeloNomeArquivo`, seção 6, regra 31c) — ex: `fatura_tecnica_julho.pdf` já chega com "Fatura Técnica" marcado, sem precisar clicar.
- Avançar para o processamento exige pelo menos 1 arquivo com pelo menos 1 tipo marcado em cada arquivo anexado (`podeAvancarUpload` em `enviar.tsx`).
- Estado em `enviar.tsx`: `arquivosSelecionados: { file: File; tipos: TipoDocumentoArquivo[] }[]` (substituiu o antigo `arquivo: File | null`).

**Geração de campos por tipo documental (`ocr-mock.ts`):**
- Mapa interno `camposPorTipoDocumento: Record<TipoDocumentoArquivo, CampoExtraido["chave"][]>` define quais campos cada tipo documental tipicamente contém: `fatura_tecnica` → nome/operadora/competência/tipoAssistencia; `demonstrativo` → nome/operadora/competência/valor/tipoAssistencia; `boleto` → nome/valor/dataPagamento/banco/competência; `recibo` → nome/valor/dataPagamento/pagador; `comprovante_pagamento` → valor/dataPagamento/banco/pagador.
- `gerarCamposExtraidos(beneficiario, competencia, nomeArquivo, tipos)` agora recebe também os `tipos` marcados para aquele arquivo específico e só retorna os campos pertencentes à união desses tipos — os demais campos simplesmente não aparecem no resultado daquele arquivo (ficam para outro arquivo do mesmo envio completar).
- Todo campo retornado carrega `arquivoOrigem: nomeArquivo` (novo campo em `CampoExtraido`), permitindo rastrear de qual arquivo ele veio mesmo depois da consolidação.

**Consolidação entre arquivos (`mesclarCamposDeArquivos`, em `ocr-mock.ts`):**
- Recebe `{ nome: string; campos: CampoExtraido[] }[]` (1 entrada por arquivo anexado, na ordem de upload) e retorna **1 único conjunto de campos consolidado** por beneficiário.
- Regra de mesclagem: para cada uma das 8 chaves possíveis (`nome`, `operadora`, `competencia`, `valor`, `dataPagamento`, `banco`, `pagador`, `tipoAssistencia`), usa o **primeiro arquivo (na ordem em que foi anexado)** que produziu um valor não vazio para aquela chave. Se **nenhum** arquivo do envio contiver aquele campo, ele permanece vazio/`confianca: "nenhuma"` — mesmo comportamento visual já existente de "Não identificado", reaproveitado sem nenhuma mudança na UI de conferência.
- Esta é a implementação literal da regra de negócio pedida: "não importa se a informação veio de um ou de vários documentos — se o conjunto conseguir preencher todos os campos, o envio segue normalmente".
- `iniciarProcessamento()` em `enviar.tsx` roda `gerarCamposExtraidos` para cada arquivo × cada beneficiário selecionado, e então `mesclarCamposDeArquivos` por beneficiário para montar `gruposExtraidos`.

**Rastreabilidade da origem na conferência (`CamposExtraidosForm.tsx`):**
- Cada campo agora exibe, abaixo do input, uma linha `Origem: {arquivoOrigem}` quando esse dado está presente — visível tanto na conferência do Servidor quanto na visão somente-leitura do Analista/Gerência (mesmo componente compartilhado, sem duplicação de lógica).
- O campo `tipoAssistencia` (novo — ver seção 6, regra de assistência odontológica) é renderizado como `<select>` (não texto livre), com as opções vindas de `tipoAssistenciaLabels`.

**Bloco "Documentos analisados" (`ConferenciaBeneficiarios.tsx`):**
- No topo da tela de conferência, um card lista todos os arquivos do envio + os tipos marcados para cada um — permite ao Servidor confirmar visualmente que anexou/marcou tudo corretamente antes de revisar os campos consolidados.
- **Simplificação decidida nesta rodada:** a antiga ação "Reenviar comprovante" (que abria um upload inline substituindo o único arquivo) foi removida. Em seu lugar, o botão "Anexar mais um arquivo" (exibido quando algum campo está "Não identificado") simplesmente chama `onVoltar()`, que volta ao passo `"upload"` já com os arquivos atuais preservados — o Servidor pode então adicionar mais um arquivo complementar ou remover/reetiquetar um dos existentes, sem duplicar a lógica de upload em dois lugares.

**Resumo da Competência como painel de navegação (`ConsolidadoCompetencia.tsx`):**
- Nova seção "Envios desta competência", listando **todos** os `Comprovante`s da competência (não só os pendentes), cada um como uma linha expansível mostrando: nome(s) de arquivo(s), tipos marcados por arquivo, beneficiário(s) contemplado(s) e status geral (via `ComprovanteStatusBadge`).
- **Decisão explícita de simplificação (pedido do usuário — "evite uma arquitetura excessivamente complexa"):** editar um envio a partir do Resumo **não** reabre o wizard de envio nem usa parâmetros de rota de edição. Em vez disso:
  - Se o envio ainda está em um status que o Servidor pode alterar (`em_analise` ou `retroativo_aguardando_analista` — nunca depois de decidido pelo Analista/Gerência), expandir a linha mostra o `CamposExtraidosForm` editável de cada beneficiário do envio, com um botão "Salvar alterações" que chama `updateComprovantePagamento(id, { camposExtraidos | gruposExtraidos })` **diretamente** — sem navegação, sem novo estado de rota, sem duplicar a máquina de estados do wizard.
  - Se o envio está `ilegivel` ou `correcao_solicitada`, a correção correta não é "editar campos" — é **substituir o arquivo**, que já tinha um fluxo dedicado e testado (`ServidorComprovanteDetail`, seção 3.15). Por isso, para esses dois status, clicar na linha ou no botão "Corrigir agora" de uma pendência abre o mesmo modal `ServidorComprovanteDetail` já existente (com `focusBeneficiarioId` quando aplicável), em vez do formulário inline. A função `corrigirEnvio(comprovante, beneficiarioId?)` decide qual dos dois caminhos usar, checando `statusExigeSubstituicao.includes(comprovante.status)`.
  - Para qualquer outro status (`aprovado`, `recusado`, `retroativo_aprovado`, etc.), expandir a linha mostra os campos em modo somente leitura com a mensagem "Este envio já foi decidido e não pode mais ser editado pelo Servidor."
- "Pendência neste documento" (texto antes estático) agora é um botão "Corrigir agora" que aciona exatamente essa mesma lógica de roteamento (`corrigirEnvio`), usando o `comprovanteIdPendente` calculado por beneficiário no `useMemo` principal do componente.
- Clicar em uma linha de envio (fora do contexto de uma pendência específica) também rola a tela até aquele envio (`scrollIntoView`) quando expandido via `expandirEnvio`.

**Impacto em `Comprovante` (modelo de dados) — ver seção 7 para a interface completa:**
- `arquivo: string` + `tipoDocumento: (...)` (campos únicos) foram **removidos** e substituídos por `arquivos: ArquivoAnexado[]` (`{ nome: string; tipos: TipoDocumentoArquivo[] }[]`).
- Todo lugar que antes lia `comprovante.arquivo` para exibição (histórico do Servidor, fila do Analista/Gerência, `ServidorComprovanteDetail`, `DocPreview`) foi migrado para `comprovante.arquivos.map(a => a.nome).join(", ")`, e `DocPreview` agora é renderizado **uma vez por arquivo** (loop), não uma vez por comprovante.
- O fluxo pós-submissão de substituição (`reenvio-comprovante.ts`, usado por `ServidorComprovanteDetail` para "ilegível → substituir" e "correção solicitada → corrigir e reenviar") continua tratando a substituição como **1 arquivo novo que colapsa tudo** — o novo `arquivos` gravado é `[{ nome: novoArquivo, tipos: <união de todos os tipos que o envio tinha antes> }]`. Ou seja, essa tela específica **não ganhou** suporte a multi-arquivo — decisão deliberada para não duplicar a complexidade em dois lugares (o upload multi-arquivo "de verdade" só existe no wizard de envio inicial).

### 3.18 Elegibilidade por tipo de assistência e documento complementar solicitado pela GERDAB

**Contexto:** continuação direta da rodada de multi-arquivo (mesma sessão, "Etapa B"), implementando as 3 regras de negócio que ainda estavam pendentes na seção 6: restrição de tipo de plano (na prática, já veio pronta junto da Etapa A — ver seção 3.17), elegibilidade por tipo de assistência, e documento complementar solicitado pela GERDAB.

**Elegibilidade por tipo de assistência (`getElegibilidade`, em `comprovante-status.ts`) — snippet histórico, ver seção 3.26 para a versão atual:**
```ts
export function getElegibilidade(
  comprovante: Comprovante,
  beneficiarioId: string,
): { elegivel: boolean; tipoAssistencia?: string } {
  const campos = getCamposDoBeneficiario(comprovante, beneficiarioId);
  const campo = campos.find((c) => c.chave === "tipoAssistencia");
  return { elegivel: campo?.valor !== "odontologico", tipoAssistencia: campo?.valor };
}
```
**Superada pela Etapa 4 (seção 3.21) e, em seguida, pela avaliação por item da seção 3.26** — assinatura e retorno mudaram (`beneficiarioId` → `beneficiario: BeneficiarioPagamento`; `{ elegivel, tipoAssistencia? }` → `{ elegivel, decomposicao }`), mas a ideia central descrita abaixo (função pura, ausência do botão em vez de `disabled`, banner compartilhado pelos 3 perfis) permanece válida.
- Mesmo molde de `getDivergencia` (função pura, recebe comprovante + beneficiário, sem side-effects).
- Em `admin.comprovantes.tsx`, dentro do `.map()` por beneficiário: `const { elegivel } = getElegibilidade(cur, beneficiarioId);`. Os botões "Aprovar" e "Aprovar com ressalva" são envolvidos em `{elegivel && (...)}` — quando não elegível, eles simplesmente **não existem no DOM** (não é um `disabled`, é ausência total do elemento). Um banner vermelho fixo ("Não elegível — Odontológico. O Pró-Saúde não cobre assistência odontológica como reembolsável...") é renderizado logo abaixo do `CamposExtraidosForm` de cada beneficiário não elegível, tanto para o Analista quanto para a Gerência.
- **Testado manualmente:** arquivo com `odontologico` no nome, marcado como "Demonstrativo de Pagamento" (tipo que produz `tipoAssistencia`), bloqueia corretamente os dois botões de aprovação tanto na visão do Analista quanto da Gerência (troca de `localStorage.prosaude_role`), mantendo "Solicitar correção"/"Recusar"/"Solicitar documento complementar" disponíveis.

**Documento complementar solicitado pela GERDAB:**
- Novo campo `Comprovante.solicitacaoComplementar?: { motivo: string; solicitadoPor: string; data: string }` (mock-data.ts) e novo valor `'documento_complementar_solicitado'` no union `AcaoComprovante['acao']`.
- Novo botão "Solicitar documento complementar" em `admin.comprovantes.tsx`, disponível junto das demais ações sempre que `acoesDisponiveis` for true e **não houver já** uma solicitação ativa (`!cur.solicitacaoComplementar`) — visível tanto quando elegível quanto não elegível (é independente da regra de elegibilidade). Abre o mesmo mecanismo de sub-formulário (`subForm.tipo === "complementar"`) com textarea obrigatória para o motivo.
- Ao confirmar, `confirmarSubForm` grava `solicitacaoComplementar` via `updateComprovantePagamento` **e** registra uma entrada em `aprovacoes` (`acao: 'documento_complementar_solicitado'`) — visível no "Histórico de ações" do modal, igual a qualquer outra decisão. **Não altera `status`** — o comprovante continua no fluxo normal de aprovação em paralelo.
- `ServidorComprovanteDetail.tsx`: quando `comprovante.solicitacaoComplementar` existe, renderiza um bloco destacado (motivo + autor + data) com botão "Anexar documento complementar" → `Link` para `/servidor/pagamentos/enviar` com `search: { competencia, beneficiario }` — abre o wizard como um **envio novo e independente** (não edita o comprovante original).
- `addComprovantePagamento` (`prosaude-storage.ts`) chama a nova função privada `limparSolicitacaoComplementar(beneficiarioId, competencia)` sempre que um novo comprovante é persistido — ela varre `getComprovantesUnificados()` por comprovantes do mesmo beneficiário/competência com `solicitacaoComplementar` ativo e limpa o campo via `updateComprovantePagamento(id, { solicitacaoComplementar: undefined })`. Mesmo padrão já usado para `removerDispensaBeneficiario`.
- `notificacoes-pagamento.ts`: nova lista `notificacoesComplementar`, fora do mapa `statusNotificaveis` (já que esta ação não é indexada por `status`) — 1 notificação por par (comprovante com solicitação ativa, beneficiário), mensagem `"GERDAB solicitou documento complementar para {nome}."`.
- **Testado manualmente, incluindo F5:** solicitação criada pelo Analista aparece no sino do Servidor e no `ServidorComprovanteDetail`; ao anexar o documento complementar, a solicitação é removida automaticamente do comprovante original e a notificação desaparece; persistência confirmada após reload real da página (não apenas navegação).

### 3.19 Seleção de beneficiários por grupo (operadora + modalidade de plano + associação)

**Contexto:** Etapa 2 do alinhamento de stakeholder (ver seção 13, decisão 31). Antes, qualquer combinação de beneficiários podia ser selecionada livremente no mesmo envio, e a modalidade de plano (empresarial x individual/familiar) era um valor único e global do sistema, simulável só por um toggle em `localStorage`. O stakeholder pediu que a seleção "seja completamente orientada pelas características dos beneficiários" — agrupando automaticamente por operadora e modalidade, e excluindo quem tem comprovação coletiva via associação, sem bloquear o restante da família.

**Modelo de dados (`mock-data.ts`):** `BeneficiarioPagamento` ganhou dois campos:
- `modalidadePlano: 'empresarial' | 'individual_familiar'` — pertence ao beneficiário (na prática, ao grupo familiar todo, já que hoje todo o cenário de referência usa o mesmo valor), não mais uma constante global do sistema.
- `associacao?: string` — quando presente, indica que aquele beneficiário específico tem comprovação coletiva feita pela associação. **Independente** de `servidorAtual.associacao` (Módulo de Cadastro, usado em `/servidor/pagamentos` e `/servidor/requerimento/novo` para o caso em que o **titular inteiro** está em associação) — aqui o vínculo é por beneficiário individual, permitindo famílias mistas (ex: titular em operadora normal, 1 dependente em associação).

**Algoritmo de agrupamento (`agruparBeneficiariosElegiveis`, em `comprovante-status.ts`):**
```ts
export function agruparBeneficiariosElegiveis(beneficiarios: BeneficiarioPagamento[]) {
  const elegiveis = beneficiarios.filter((b) => !b.associacao);
  const vinculadosAssociacao = beneficiarios.filter((b) => b.associacao);
  // agrupa elegiveis por `${operadora}|${modalidadePlano}`
  return { grupos, vinculadosAssociacao };
}
```
Função pura, sem side-effects — mesmo padrão de `getDivergencia`/`getElegibilidade`.

**`BeneficiarioSelector.tsx` (reescrito):**
- Cada grupo (mesma operadora + mesma modalidade) é renderizado como uma seção própria, com cabeçalho mostrando operadora e modalidade e um atalho "Selecionar todos deste grupo" (só aparece quando o grupo tem mais de 1 beneficiário).
- Ao selecionar qualquer beneficiário de um grupo, os checkboxes de **todos os outros grupos** ficam desabilitados (`disabled`, opacidade reduzida) com a nota "Plano diferente — envie em uma solicitação separada." A trava é liberada automaticamente assim que o grupo ativo é totalmente desmarcado.
- Beneficiários vinculados a associação aparecem em uma seção própria, **somente leitura** (sem checkbox): "{nome} — vinculado à {associação}. Comprovação coletiva, não é necessário envio individual."
- **Testado manualmente** com o cenário de referência editado temporariamente (depois revertido) para demonstrar os 3 padrões citados pelo stakeholder — todos funcionaram conforme esperado:
  1. Titular em operadora normal + dependente em associação (**cenário "de fábrica"**: Carlos+Marina formam 1 grupo selecionável, Pedro aparece só na seção de comprovação coletiva).
  2. Titular em associação + dependentes em operadoras normais (Carlos movido para a seção de comprovação coletiva; Marina+Pedro continuam formando 1 grupo normalmente selecionável).
  3. Dependentes em operadoras diferentes entre si (Marina com operadora diferente de Carlos → 2 grupos distintos; selecionar um desabilita o outro com a nota de bloqueio).

**Exclusão de checklists de pendência:** beneficiários vinculados a associação nunca aparecem como "pendentes"/"sem comprovante" em nenhuma tela — ajustado em 3 pontos:
- `getBeneficiariosFaltantes()` (`competencias-pendentes.ts`) ignora beneficiários com `associacao` antes de checar dispensa/documento.
- `ConsolidadoCompetencia.tsx` (Resumo da Competência) filtra `associacao` antes de montar `linhas` — não geram card de pendência nem entram no contador.
- `servidor.pagamentos.index.tsx` (seção "Situação da competência"): em vez do badge "Sem comprovante", mostra um chip estático "Comprovação coletiva" com o nome da associação, sem link clicável (nunca há um comprovante individual para abrir).

**Tipos de documento por modalidade do grupo (não mais um toggle global):**
- `servidor.pagamentos.enviar.tsx`: `tiposPermitidos` agora é `tiposDocumentoPorPlano[beneficiariosEscolhidos[0]?.modalidadePlano ?? tipoPlanoPagamentoPadrao]` — deriva da modalidade do **grupo selecionado**, não mais de um valor lido de `localStorage`. Como `BeneficiarioSelector` já garante que todos os selecionados pertencem ao mesmo grupo (mesma modalidade), usar o primeiro beneficiário escolhido é seguro.
- **Removidos** (resolviam a pendência 13 da seção 12, agora parcialmente obsoleta): `getTipoPlanoPagamento()`, `setTipoPlanoPagamento()` e a chave `prosaude_tipo_plano_pagamento` (`prosaude-storage.ts`). `tipoPlanoPagamentoPadrao` (`mock-data.ts`) continua existindo, mas só como fallback para quando nenhum beneficiário está selecionado ainda (nunca deveria ser atingido na prática, já que o wizard exige seleção antes de avançar).
- **Consequência para teste manual:** simular o perfil empresarial deixou de ser um toggle de `localStorage` — agora exige editar `modalidadePlano` de um beneficiário em `mock-data.ts` para `'empresarial'` (mesma convenção de edição temporária usada para demonstrar os padrões de agrupamento acima).

### 3.20 Documentos obrigatórios por modalidade + cobertura por beneficiário (Etapa 3)

**Contexto:** Etapa 3 do alinhamento de stakeholder (ver seção 13, decisão 32). Antes de implementar, os fluxogramas revisados foram validados com o usuário — feedback importante incorporado: (1) a UI deve responder diretamente "quais documentos preciso enviar", não expor o conceito interno de "modalidade"; (2) o checklist precisa mostrar o motivo de uma pendência, não só um X; (3) a cobertura de beneficiários pertence ao **tipo documental dentro do arquivo**, não ao arquivo inteiro — um único PDF pode ser Boleto **e** Comprovante ao mesmo tempo, cada um cobrindo beneficiários diferentes.

**Regra de obrigatoriedade** (calculada a partir da `modalidadePlano` do grupo selecionado na Etapa 2 — `getCoberturaDocumental`, `comprovante-status.ts`):
- **Empresarial:** Fatura Técnica **e** Comprovante de Pagamento.
- **Individual/familiar:** (Boleto **e** Comprovante de Pagamento) **ou** Recibo **ou** Demonstrativo.

**Modelo de dados (`mock-data.ts`) — mudança de arquitetura pedida explicitamente pelo usuário:**
```ts
export interface DocumentoDetectado {
  tipo: TipoDocumentoArquivo;
  beneficiarioIds?: string[]; // ausente = cobre todos os beneficiários do envio
}

export interface ArquivoAnexado {
  nome: string;
  documentos: DocumentoDetectado[]; // substituiu `tipos: TipoDocumentoArquivo[]`
}
```
A cobertura passou de uma propriedade do **arquivo** (`ArquivoAnexado.beneficiarioIds`, como cheguei a propor antes da revisão) para uma propriedade de cada **documento/tipo dentro do arquivo** (`DocumentoDetectado.beneficiarioIds`). Motivo explícito do usuário: um mesmo PDF pode ser Boleto **e** Comprovante simultaneamente, e cada tipo pode cobrir um subconjunto diferente de beneficiários (ex: o Boleto só do Carlos, o Comprovante da família toda) — modelar por arquivo inteiro perderia essa distinção. Esse formato também já deixa a extração de campos por tipo (Etapa 4) apoiada na estrutura certa, sem precisar remodelar depois.

**Regra de cobertura — igual para todos os 5 tipos documentais** (`beneficiariosCobertosPeloDocumento`, `comprovante-status.ts`): `beneficiarioIds` ausente cobre todos os beneficiários do envio; presente (mesmo vazio `[]`) usa exatamente essa lista. Nenhum tipo é obrigatoriamente individual — Recibo e Demonstrativo têm a mesma regra de Boleto/Fatura Técnica/Comprovante (correção de rota registrada na decisão 32).

**UX do passo de upload — revisada uma 2ª vez após review do usuário (ver seção 13, decisão 32):**
1. **Bloco de orientação antes da área de anexos**, calculado a partir da `modalidadePlano` do grupo, sem expor o termo "modalidade" ao servidor:
   - Empresarial: "Para este grupo, é necessário enviar:" + lista (Fatura Técnica; Comprovante de Pagamento).
   - Individual/familiar: "Para este grupo, envie uma destas combinações:" + lista (Boleto + Comprovante de Pagamento; ou Recibo; ou Demonstrativo de Pagamento).
2. **Cobertura por beneficiário começa desmarcada, nunca pré-selecionada**, quando o envio tem mais de 1 beneficiário — `coberturaInicial()` grava `beneficiarioIds: []` (não `undefined`) em todo documento novo nesse caso, forçando declaração explícita. Com só 1 beneficiário no envio, permanece `undefined` (cobertura implícita, pergunta nem aparece — sem ambiguidade possível). Os chips viraram checkboxes reais (`☑`/`☐` + nome completo, mesmo padrão visual dos botões de tipo documental), com ação "Selecionar todos"/"Limpar seleção" por documento.
3. **Feedback textual enquanto nada estiver marcado:** "Selecione quem está contemplado neste documento." — some assim que o servidor marca ao menos 1 beneficiário para aquele tipo.
4. **Nova trava de avanço** (`todosDocumentosComCoberturaDefinida`, `comprovante-status.ts`): com mais de 1 beneficiário no grupo, bloqueia "Enviar para processamento" se **qualquer** documento anexado ainda tiver cobertura vazia — mesmo que a checklist já esteja satisfeita por outros documentos (evita avançar com um tipo "esquecido" sem declaração). `podeAvancarUpload` (`servidor.pagamentos.enviar.tsx`) agora exige `todosContemplados(...) && todosDocumentosComCoberturaDefinida(...)`.
5. **Painel "Cobertura por beneficiário" padronizado**, mesma estrutura visual nos dois estados (ícone + texto, mesma hierarquia tipográfica): completo mostra `✓` verde + tipos unidos por `" + "` (ex: "Boleto + Comprovante de Pagamento"); pendência mostra `✕` vermelho + frase com inicial maiúscula ("Falta Comprovante de Pagamento", "Faltam Fatura Técnica e Comprovante de Pagamento" quando são 2 exigidos por AND, ou "Falta uma combinação válida de documentos" quando não há nenhum indício de qual dos 3 caminhos individual/familiar seguir).

**Geração de campos respeita a cobertura por tipo (`iniciarProcessamento()`, `servidor.pagamentos.enviar.tsx`):** antes, todo beneficiário do envio recebia campos de **todos** os arquivos anexados, independente de quem cada um realmente cobria — um Boleto só do Carlos ainda "vazava" dados fabricados para a Marina. Agora, para cada beneficiário, só entram campos dos documentos (tipo dentro de um arquivo) que efetivamente o cobrem (`beneficiariosCobertosPeloDocumento`, mesma função usada pelo checklist) — **testado manualmente**: Boleto coberto só por Carlos + Comprovante coberto por ambos + Recibo coberto só por Marina resultou em Carlos com campos vindos de Boleto+Comprovante, e Marina com campos vindos de Recibo+Comprovante, sem nenhum campo de Marina rastreado até o Boleto.

**Padrões testados manualmente no navegador, incluindo o boleto duplo pedido pelo usuário:**
- 1 beneficiário no envio: nenhuma pergunta de cobertura aparece; cobertura implícita cobre o único beneficiário para qualquer tipo, incluindo Recibo/Demonstrativo.
- Grupo de 2 beneficiários, upload de Boleto: ambos os checkboxes começam desmarcados; "Enviar para processamento" bloqueado; marcar só Carlos → checklist mostra "Falta Comprovante de Pagamento" para Carlos e a mensagem genérica para Marina (que segue sem nenhum tipo); marcar Marina também → os dois passam a mostrar "Falta Comprovante de Pagamento". Repetido com Comprovante de Pagamento: mesmo comportamento, checkboxes começam desmarcados; ao completar os dois, "✓ Boleto + Comprovante de Pagamento" aparece para ambos e o botão libera.
- Desmarcar 1 beneficiário de um documento já declarado → checklist imediatamente volta a apontar a pendência específica dele, sem afetar o outro (o cenário "boletos separados" dos fluxogramas revisados).

**Arquivos tocados, além dos 3 do plano original** (o rename `tipos` → `documentos` em `ArquivoAnexado` se propagou para todo consumidor do tipo, não só os 3 previstos): `mock-data.ts`, `comprovante-status.ts` (`getCoberturaDocumental`, `todosContemplados`, `todosDocumentosComCoberturaDefinida`, `beneficiariosCobertosPeloDocumento`), `ArquivosAnexadosUpload.tsx`, `servidor.pagamentos.enviar.tsx`, `ResumoPagamento.tsx`, `ConferenciaBeneficiarios.tsx`, `ConsolidadoCompetencia.tsx`, `reenvio-comprovante.ts` (o fluxo de substituição de arquivo agora reconstrói `documentos` a partir da união de tipos herdados, mantendo a decisão já documentada de não suportar multi-arquivo nessa tela).

### 3.21 Taxonomia de campos por tipo documental + situações não reembolsáveis (Etapa 4)

**Contexto:** Etapa 4 do alinhamento de stakeholder (ver seção 13, decisão 33). Duas mudanças independentes pedidas: (1) `CampoExtraido` deixa de ter uma lista única de campos possíveis para todo documento — cada tipo documental (Boleto, Recibo, Demonstrativo, Fatura Técnica, Comprovante de Pagamento) passa a extrair uma combinação própria e literal, definida pelo stakeholder; (2) Banco e Tipo de Assistência deixam de ser campos do formulário — a IA passa a **detectar automaticamente** situações não reembolsáveis (odontológico, multa, taxa administrativa, juros) e exibi-las como alerta, não como campo editável.

**Nova taxonomia** (`camposPorTipoDocumento`, `ocr-mock.ts`) — lista literal do stakeholder:
- **Comprovante de Pagamento** (fonte principal): `pagador`, `valor`, `dataPagamento`, `vencimento`, `operadora`.
- **Boleto**: `nome`, `operadora`, `competencia`, `vencimento`, `valor`.
- **Recibo / Demonstrativo**: `nome`, `competencia`, `vencimento`, `valor` — **sem** `operadora` (simplificação assumida, decidida pelo stakeholder na revisão do plano): um envio só-recibo/só-demonstrativo não terá operadora extraída, fica "não identificado". Isso também significa que a checagem de operadora divergente do cadastro (Etapa 6) simplesmente não se aplica a esse caso.
- **Fatura Técnica**: `nome`, `operadora`, `competencia`, `vencimento` (sem `valor` — os valores individualizados por beneficiário já são cobertos pela arquitetura existente de `gruposExtraidos`; Empresarial sempre exige Fatura Técnica **e** Comprovante juntos, então o valor vem do Comprovante).
- `CampoExtraido['chave']` perdeu `banco` e `tipoAssistencia`; ganhou `vencimento`. `dataPagamento` e `pagador` ficaram **exclusivos** do Comprovante de Pagamento — é o único documento que realmente comprova quando e por quem o pagamento foi feito; Boleto/Recibo/Demonstrativo trazem `vencimento` (data impressa no documento) no lugar disso.

**(Superada na Fase 1 — ver seção 15.4: comprovante em nome de terceiro passou a ser bloqueado.)** **Regra do Pagador — confirmada, sem mudança de comportamento:** a única comparação de "quem pagou" continua sendo `pagador` (agora exclusivo de Comprovante de Pagamento) contra o titular do grupo familiar. O campo `nome` de um Boleto nunca é comparado com o titular — é só informativo. Como `nome` e `pagador` já eram chaves distintas antes da Etapa 4, nenhuma mudança de código foi necessária além de confirmar que a nova taxonomia não introduziu uma comparação nova por engano.

**Nova validação cruzada Boleto × Comprovante** (`getDivergenciaBoletoComprovante`, `comprovante-status.ts`): quando um beneficiário tem Boleto **e** Comprovante de Pagamento cobrindo-o (mesmo que em arquivos diferentes), compara o `valor` bruto de cada um **recomputado sob demanda** a partir dos arquivos persistidos — `gerarCamposExtraidos` é determinístico, então não é preciso guardar um campo novo; a consolidação (`mesclarCamposDeArquivos`) já descarta o valor do arquivo que "perde", então comparar os 2 lados exige reprocessar cada arquivo isoladamente por tipo. Se diferentes, badge "Valor diverge do boleto anexado" em `CamposExtraidosForm`, mesmo padrão visual do badge "Divergente" já existente. **Testado manualmente:** Boleto normal + Comprovante com nome "divergente" (valor +100) → badge aparece corretamente junto ao campo Valor, tanto na conferência do Servidor quanto na tela do Analista/Gerência.

**Situações não reembolsáveis generalizadas** (`detectarSituacaoNaoReembolsavel`, `ocr-mock.ts`, substitui o antigo `arquivoEhOdontologico`):
```ts
type SituacaoNaoReembolsavel = 'odontologico' | 'multa' | 'taxa_administrativa' | 'juros';
```
- Não é mais um `CampoExtraido` (não é campo de formulário) — é uma propriedade **calculada** por `getSituacaoNaoReembolsavel(comprovante, beneficiarioId)` (`comprovante-status.ts`), que varre os arquivos que cobrem aquele beneficiário (mesma função `beneficiariosCobertosPeloDocumento` do checklist da Etapa 3) e testa o nome de cada um contra as 4 palavras-chave. `getElegibilidade` passou a devolver `{ elegivel, situacao? }` em vez de `{ elegivel, tipoAssistencia? }`. **Superado pela seção 3.26** (ajuste pontual pós-Etapa 7): `getSituacaoNaoReembolsavel` foi removida (a detecção passou a ser por `getItensFinanceiros`/`getDecomposicaoValor`, item a item, não mais 1 situação por documento inteiro); `getElegibilidade` passou a devolver `{ elegivel, decomposicao }`.
- **Banner único, implementado 1 vez em `CamposExtraidosForm.tsx`** (novo prop `situacaoNaoReembolsavel`, **substituída na seção 3.26 por `decomposicaoValor`**), em vez do banner que existia só em `admin.comprovantes.tsx` — agora aparece igualmente para Servidor (`ConferenciaBeneficiarios.tsx`, `ServidorComprovanteDetail.tsx`), Analista/Gerência (`admin.comprovantes.tsx`) e na edição inline do Resumo (`ConsolidadoCompetencia.tsx`). O banner antigo, mais detalhado e só-admin, foi removido de `admin.comprovantes.tsx` para não duplicar a mensagem.
- Bloqueio de "Aprovar"/"Aprovar com ressalva" continua exatamente igual ao já implementado para odontológico (ausência do botão no DOM, não um `disabled`) — só que agora cobre as 4 situações **por item, não pelo documento inteiro quando há mensalidade reembolsável no mesmo arquivo (seção 3.26)**.
- **`ConferenciaBeneficiarios.tsx` (servidor, antes de persistir) monta um "pseudo-Comprovante"** (`{ arquivos, beneficiarioIds, competencia }`, ganhou a prop `competencia`) para poder chamar `getElegibilidade`/`getDivergenciaBoletoComprovante` mesmo sem um `Comprovante` real ainda existir — as duas funções aceitam `Pick<Comprovante, ...>` propositalmente para isso.
- Documentado explicitamente (já valia para odontológico, agora vale para as 4 situações): no protótipo a detecção continua por nome de arquivo; no sistema real seria por conteúdo do documento (OCR/IA real).

**Seed (`mock-data.ts`)** atualizado: os 5 comprovantes de exemplo trocaram `banco` por `vencimento` e os 2 baseados em Recibo/Demonstrativo perderam o campo `operadora`, para refletir a nova taxonomia desde o primeiro carregamento do protótipo.

**Testado manualmente no navegador:** taxonomia por tipo (Recibo mostrando só Nome/CPF/Competência/Valor/Vencimento, sem Operadora/Banco); banner "Não elegível — Taxa administrativa"/"Não elegível — Multa" visível tanto na conferência do Servidor (antes do envio) quanto na fila do Analista/Gerência (depois); badge "Valor diverge do boleto anexado" nos dois contextos; ausência de "Aprovar"/"Aprovar com ressalva" no comprovante não elegível.

---

### 3.22 Justificativas obrigatórias — retroativo e divergência de valor (Etapa 5)

**Contexto:** Etapa 5 do alinhamento de stakeholder (ver seção 13, decisão 34). Duas justificativas que já eram exigidas do Servidor, mas só como "não vazias", passam a exigir um mínimo de conteúdo real — e a divergência de valor ganha uma justificativa nova, escrita pelo próprio Servidor no momento do envio (distinta da justificativa que o Analista/Gerência já escrevia ao aprovar com ressalva).

**Helper novo** (`src/lib/validation-pagamento.ts`):
```ts
function temPeloMenosNPalavras(texto: string, n = 3): boolean {
  return texto.trim().split(/\s+/).filter(Boolean).length >= n;
}
```

**Retroativo:** `podeAvancarSelecao` (`servidor.pagamentos.enviar.tsx`) passou a chamar `temPeloMenosNPalavras(justificativaAtraso)` em vez de só checar `.length > 0`. A textarea mostra "Escreva pelo menos 3 palavras." em vermelho enquanto o texto digitado não atinge o mínimo (só depois de já haver algum texto — não antes de o Servidor começar a digitar).

**Divergência de valor:** em `ConferenciaBeneficiarios.tsx`, quando `valorDivergeDoCadastro(campos, beneficiario.valorCadastrado)` (helper puro extraído de `getDivergencia`, `comprovante-status.ts`) indica divergência, uma textarea "Justificativa da divergência de valor" aparece logo abaixo do formulário de campos daquele beneficiário — mesma mensagem de erro/mesmo padrão visual da justificativa de retroativo. O botão "Confirmar" daquele beneficiário fica desabilitado até a justificativa atingir 3 palavras, além da checagem de campos não identificados já existente. A auto-confirmação por alta confiança (efeito que confirma sozinho beneficiários com todos os campos em confiança "alta") também passou a **pular** quem tem valor divergente — não faria sentido confirmar automaticamente um caso que exige justificativa manual.

**Persistência:** o campo já existente e até então morto `Comprovante.justificativaDivergencia?: string` foi generalizado para `justificativasDivergencia?: { beneficiarioId: string; texto: string }[]` — suporta múltiplos beneficiários divergentes no mesmo envio (fatura técnica). O estado das justificativas é levantado para `enviar.tsx` (`Record<beneficiarioId, string>`) e convertido para o array só na hora de `confirmarDocumento()` persistir, filtrando entradas vazias. Resolve a pendência 10 antiga (seção 12) sobre esse campo não utilizado.

**Visibilidade para GERDAB:** sem criar nenhum sistema de notificação novo — a justificativa do Servidor aparece em `admin.comprovantes.tsx`, dentro do card de cada beneficiário, logo abaixo do formulário de campos (mesmo bloco onde já aparecia a solicitação de documento complementar), destacada em um card com borda de alerta e rótulo "Justificativa da divergência (servidor)". Fica visível assim que o Analista/Gerência abre o comprovante — **antes** de clicar "Aprovar" e ver o `DivergenciaAprovacaoModal` (que continua existindo; **atualizado num ajuste posterior** para mostrar essa mesma justificativa dentro do próprio modal, junto de um painel valor cadastrado/encontrado/diferença e de 3 decisões explícitas — ver seção 3.25 — em vez do "aprovar com ressalva" genérico original).

**Testado manualmente no navegador:** retroativo com justificativa de 2 palavras bloqueado ("Escreva pelo menos 3 palavras."), com 3 liberado; envio de Recibo com nome de arquivo `divergente` gerando badge "Divergente" no campo Valor + textarea de justificativa obrigatória; "Confirmar" bloqueado com 2 palavras, liberado com 3; após confirmar e enviar, `localStorage` contém `justificativasDivergencia: [{ beneficiarioId, texto }]`; no lado do Analista/Gerência (perfil Gerência), a justificativa do Servidor aparece destacada no card do beneficiário antes de qualquer clique em "Aprovar".

---

### 3.23 Operadora divergente do cadastro → oferta de requerimento de mudança de plano (Etapa 6)

**Contexto:** Etapa 6 do alinhamento de stakeholder (ver seção 13, decisão 35). Diferente da divergência de **valor** (Etapa 5, bloqueante até justificativa), a divergência de **operadora** é resolvida com uma escolha explícita do Servidor entre 2 caminhos, sem exigir texto livre.

**Detecção** (`operadoraDivergeDoCadastro`, `comprovante-status.ts`, mesmo padrão de `valorDivergeDoCadastro`): compara o campo `operadora` já consolidado em `grupo.campos` com `beneficiario.operadora`. Só considera divergência quando o campo foi de fato extraído — Recibo/Demonstrativo nunca extraem `operadora` (taxonomia da Etapa 4), então nunca acionam este alerta para esses tipos documentais, mesma consequência já assumida e documentada na Etapa 4.

**Aviso em `ConferenciaBeneficiarios.tsx`:** quando divergente, aparece por beneficiário (mesmo bloco de alertas onde já aparecia a justificativa de valor) o texto *"A operadora identificada ({X}) é diferente do seu cadastro ({Y})."*, com 2 ações:
- **"Abrir requerimento de mudança de plano"** — `Link` para `/servidor/requerimento/novo-plano`, aberto **em nova aba** (`target="_blank"`). Decisão explícita: o wizard de requerimento é um fluxo próprio e extenso (6 passos, estado independente), e o wizard de pagamento ainda não persistiu nada até a confirmação final — navegar na mesma aba perderia todo o progresso do envio em andamento. Abrir em nova aba preserva os dois fluxos.
- **"Continuar mesmo assim"** — marca aquele beneficiário como confirmado apesar da divergência; o botão vira "Continuar mesmo assim ✓" (mesmo padrão visual de estado confirmado usado em outros lugares do protótipo).

O botão "Confirmar" daquele beneficiário fica desabilitado até "Continuar mesmo assim" ser clicado — abrir o requerimento sozinho não desbloqueia (é uma ação informativa/paralela, não uma resolução). A auto-confirmação por alta confiança também passou a pular beneficiários com operadora divergente, pela mesma razão já aplicada à divergência de valor (Etapa 5): a decisão precisa ser explícita do Servidor.

**Persistência:** `Comprovante.operadoraDivergenteCadastro?: boolean` — `true` quando **qualquer** beneficiário do envio teve "Continuar mesmo assim" confirmado (`enviar.tsx`: `Object.values(operadoraDivergenteConfirmada).some(Boolean)`). É um flag no nível do Comprovante, não por beneficiário — suficiente para o gatilho da Etapa 7 (ver abaixo), sem precisar modelar qual beneficiário especificamente divergiu.

**Badge para Analista/Gerência:** "Operadora divergente do cadastro" aparece em `admin.comprovantes.tsx` tanto no card da lista (abas ~~Comprovantes/Retroativos/Histórico~~ **Comprovantes/Planilhas - Associações/Histórico — ata 22/09/2026, ver seção 3.12**) quanto no cabeçalho do modal de detalhe — em ambos os casos, visível **antes** de abrir qualquer sub-formulário. Serve de gatilho natural para a ação "Solicitar requerimento" da Etapa 7 (ver seção 3.24).

**Testado manualmente no navegador:** edição manual do campo Operadora (a extração mock sempre copia `beneficiario.operadora`, então divergência real só ocorre por edição do Servidor — não há uma palavra-chave de nome de arquivo para isso, diferente de `divergente`/`odontologico`/etc.) disparando o aviso; "Confirmar" bloqueado até "Continuar mesmo assim"; link "Abrir requerimento de mudança de plano" aponta para `/servidor/requerimento/novo-plano` com `target="_blank"`; após envio, `localStorage` contém `operadoraDivergenteCadastro: true`; badge visível no card da lista e no cabeçalho do modal do Analista/Gerência (perfil Gerência) antes de qualquer clique em "Aprovar".

---

### 3.24 Solicitar requerimento + indicador de prazo do relatório mensal (Etapa 7)

**Contexto:** Etapa 7, última do alinhamento de stakeholder (ver seção 13, decisão 36). Duas peças independentes: (1) generalizar o padrão já existente de "Solicitar documento complementar" para um pedido de requerimento em outro módulo; (2) um indicador — só modelo + indicador, sem tela de relatório — preparando o terreno para um futuro módulo de Relatório Mensal.

**Solicitar requerimento** (`SolicitacaoRequerimento`, `mock-data.ts`):
```ts
type TipoRequerimento = 'mudanca_plano' | 'inclusao_dependente';
interface SolicitacaoRequerimento {
  tipo: TipoRequerimento;
  motivo: string;
  solicitadoPor: string;
  data: string;
  beneficiarioId?: string; // só quando o pedido mira 1 beneficiário específico de um comprovante multi-beneficiário
}
```
- Novo botão "Solicitar requerimento" em `admin.comprovantes.tsx`, ao lado de "Solicitar documento complementar" — mesmo padrão de sub-formulário (`SubFormTipo` ganhou `"requerimento"`), com um `<select>` adicional para escolher o tipo (Mudança de Plano / Inclusão de Dependente) antes da textarea de motivo. Só disponível quando `!cur.solicitacaoRequerimento` (1 pedido ativo por vez, mesma simplificação já aceita para `solicitacaoComplementar` — pendência 15, seção 12).
- Não altera `status` — mesmo raciocínio da decisão 26 (documento complementar): é um pedido adicional, paralelo ao fluxo normal de aprovação.
- Grava uma entrada em `aprovacoes` com `acao: 'requerimento_solicitado'` — histórico completo, mesmo padrão do resto do sistema.
- `ServidorComprovanteDetail.tsx` exibe o pedido destacado (mesmo estilo visual do bloco de documento complementar), com um `Link` que muda conforme o tipo: `/servidor/requerimento/novo-plano` ou `/servidor/requerimento/incluir-dependente`.
- **Limitação aceita e documentada:** sem gatilho automático para "resolver" o pedido quando o Servidor abre o requerimento correspondente — não existe hoje uma ponte entre o Módulo de Pagamento e o módulo de Requerimentos. O pedido fica só registrado no histórico; não há um mecanismo que detecte "o requerimento X foi aberto/concluído" e feche `solicitacaoRequerimento` automaticamente.

**Indicador de prazo do relatório mensal** (`estaDentroDoPrazoRelatorio`, novo `src/lib/prazo-competencia.ts`):
```ts
function segundoDiaUtilMesSeguinte(competencia: string): Date  // delega a `dias-uteis.ts`: seg–sex sem feriados nacionais e do DF
function estaDentroDoPrazoRelatorio(competencia: string, dataEnvio: string): boolean
```
- Calcula o 2º dia útil do mês seguinte à competência do comprovante e compara com a data de envio. Simplificação assumida e documentada: não há calendário de feriados — só pula sábado/domingo.
- **Escopo explícito, para não confundir com o gatilho de retroativo:** este indicador é **independente** de `isRetroativo`/do fluxo de aprovação — é só uma informação adicional mostrada a Analista/Gerência, no cabeçalho do modal de detalhe em `admin.comprovantes.tsx` (badge: "Dentro do prazo do relatório de {mês}" / "Fora do prazo — computa como retroativo no relatório de {mês}"). **Não** altera quando um envio vira `retroativo_aguardando_aprovacao` — essa regra continua sendo só `competencia !== competenciaAtual` (seção 3.12/regra 13), sem nenhuma mudança. Não implementado no lado do Servidor (`ServidorComprovanteDetail.tsx`) — é informação de controle interno da GERDAB, não algo que o Servidor precise ver.
- **Sem tela de relatório:** este indicador é só a preparação de modelo pedida pelo stakeholder para um módulo futuro — não existe hoje nenhuma tela `/admin/relatorio-mensal` nem agregação por competência desses indicadores.

**Testado manualmente no navegador:** botão "Solicitar requerimento" abre o sub-formulário com o seletor de tipo; ao confirmar com "Inclusão de Dependente", o botão desaparece, um aviso "Requerimento de Inclusão de Dependente já solicitado em {data} por {autor}" aparece no card do beneficiário, e uma entrada "solicitou requerimento" aparece no histórico; `localStorage` contém `solicitacaoRequerimento: { tipo: 'inclusao_dependente', ... }`; no lado do Servidor, o comprovante correspondente mostra o bloco destacado "GERDAB solicitou requerimento de Inclusão de Dependente" com o link `Abrir requerimento de Inclusão de Dependente` apontando para `/servidor/requerimento/incluir-dependente`; badge de prazo do relatório mostrando "Dentro do prazo" para um envio de julho/2026 (competência `2026-07` → prazo calculado em 04/08/2026, uma terça-feira, já que 01/08/2026 cai num sábado).

---

### 3.25 Divergência de valor: cadastral × documental, e correção do cadastro pela GERDAB (ajuste pontual, pré-commit da Etapa 7)

**Contexto:** ajuste pontual pedido pelo usuário antes de commitar a Etapa 7 (ver seção 13, decisão 37) — não é uma nova etapa do plano de 7 etapas, é uma correção/aprofundamento de uma regra já existente desde a Etapa 5. O pedido separou explicitamente 2 divergências de valor que o sistema já tratava de formas parecidas demais:

- **Divergência documental** (Boleto × Comprovante de Pagamento, `getDivergenciaBoletoComprovante`, seção 3.21): os 2 documentos do mesmo envio trazem valores brutos diferentes. Gera só um alerta ("Valor diverge do boleto anexado") — **nunca bloqueia nem altera o cadastro**. Nenhuma mudança nesta rodada.
- **Divergência cadastral** (valor extraído/informado × `beneficiario.valorCadastrado`, `valorDivergeDoCadastro`/`getDivergencia`, seções 3.22/4.4): agora com um badge próprio, **"Valor difere do cadastro"** (antes "Divergente", texto genérico compartilhado por engano com a divergência do campo Pagador — `CamposExtraidosForm.tsx` agora calcula `valorDivergeDoCadastro` e `pagadorDivergente` como 2 variáveis/badges separados, não mais 1 `divergente` só).

**Painel de decisão para a GERDAB** (`DivergenciaAprovacaoModal.tsx`, reescrito): ao clicar "Aprovar" num beneficiário com divergência cadastral, o modal agora mostra explicitamente **valor cadastrado atual**, **valor encontrado/informado**, **diferença** (com sinal) e a **justificativa do Servidor** já escrita no envio (Etapa 5, `Comprovante.justificativasDivergencia`) — antes o modal só tinha uma textarea genérica para a GERDAB escrever uma justificativa de "aprovado com ressalva", sem mostrar a justificativa do Servidor lado a lado.

**3 decisões explícitas, sem "aprovar com ressalva" genérico para este caso:**
- **"Aprovar e atualizar valor cadastral"** — `aprovarEAtualizarCadastro()` (`admin.comprovantes.tsx`): grava o novo valor via `atualizarValorCadastradoBeneficiario()` (`prosaude-storage.ts`) e aprova o comprovante normalmente (`acao: 'aprovado'` → vira `status: 'aprovado'`, **não** `'aprovado_com_ressalva'` — depois da correção, o cadastro passou a bater com o documento, não é mais uma "ressalva"). Registra em `aprovacoes` uma entrada `acao: 'valor_cadastral_atualizado'` com `valorAnterior`, `valorNovo`, `aprovadoPor`, `data` e `comentario` (a justificativa do Servidor copiada para o registro, autocontido).
- **"Solicitar correção"** — fecha o modal e reabre o sub-formulário padrão `tipo: "correcao"` (mesma textarea/confirmação já usada em qualquer outro comprovante) — nenhuma UI nova.
- **"Recusar"** — idem, reabre `tipo: "recusar"` (com o dropdown de motivo padrão).
- O botão "Aprovar com ressalva" (fora do modal, sempre visível para qualquer beneficiário elegível) continua existindo sem mudanças — é um mecanismo genérico de reserva, não exclusivo de divergência de valor; não foi tocado nesta rodada.

**Persistência do cadastro atualizado** (`prosaude-storage.ts`, novo): `beneficiariosPagamento` (`mock-data.ts`) continua sendo o "seed", nunca mutado diretamente — igual ao padrão já usado para comprovantes. Uma nova chave `prosaude_valores_cadastrados_beneficiarios` guarda `{ [beneficiarioId]: novoValor }`; `getBeneficiariosPagamentoAtual()` sobrepõe esses overrides por cima do seed. **Todo consumidor do Módulo de Pagamento onde `valorCadastrado` importa passou a usar essa função em vez do array estático**, para que a correção se reflita imediatamente em toda a aplicação: `admin.comprovantes.tsx` (badge, modal, aprovação), `servidor.pagamentos.enviar.tsx` (seleção de beneficiários e conferência de um novo envio), `ServidorComprovanteDetail.tsx` (correção/reenvio pós-submissão) e `ConsolidadoCompetencia.tsx` (edição inline no Resumo). Consumidores que só precisam de identidade (nome/parentesco — nunca mudam) continuam lendo `beneficiariosPagamento` diretamente, sem necessidade do overlay.

**Testado manualmente no navegador:** envio de Recibo com nome de arquivo `divergente` (valor R$ 520 contra cadastro de R$ 420 de Carlos) → badge "Valor difere do cadastro" no campo Valor (não mais "Divergente" genérico); no Analista/Gerência, clique em "Aprovar" abre o modal com o painel completo (R$ 420,00 / R$ 520,00 / +R$ 100,00) e a justificativa do Servidor; "Aprovar e atualizar valor cadastral" muda o status para "Aprovado" (não "com ressalva"), remove o badge de divergência (o cadastro já bate) e grava no histórico "atualizou o valor cadastral ... De R$ 420,00 para R$ 520,00 ... [justificativa]"; `localStorage.prosaude_valores_cadastrados_beneficiarios` contém `{ "ben-titular": 520 }`; ao abrir um novo envio para Carlos, a tela de seleção de beneficiários já mostra "R$ 520,00" (cadastro corrigido propagado ao lado do Servidor).

---

### 3.26 Elegibilidade por item financeiro — exclusão granular, não mais por documento inteiro (ajuste pontual, pós-Etapa 7)

**Contexto:** ajuste pontual pedido pelo usuário depois do commit da Etapa 7 (ver seção 13, decisão 38), a partir de um exemplo real (boleto Hapvida com "Mensalidade Plano Saúde" e "Valor de Odontologia" como linhas separadas do mesmo documento). Até aqui (seção 3.21), uma situação não reembolsável era uma propriedade **do documento inteiro**: se o nome do arquivo indicasse odontológico/multa/taxa administrativa/juros, **todo** o beneficiário ficava não elegível, mesmo quando o mesmo documento também comprovava a mensalidade normal do plano — que deveria continuar sendo reembolsável. O usuário rejeitou explicitamente a alternativa mais simples (um booleano manual `documentoMisto`) e pediu que a elegibilidade fosse avaliada **por item/valor identificado no documento**, não pelo documento como um todo.

**Novo tipo `ItemFinanceiro`** (`mock-data.ts`), com valores mock fixos e ilustrativos para os itens não reembolsáveis (decisão explícita do usuário — **não** usar percentual do valor cadastrado, para não introduzir uma regra de negócio inexistente só para o mock):
```ts
interface ItemFinanceiro {
  descricao: string;
  valor: number;
  reembolsavel: boolean;
  situacaoNaoReembolsavel?: SituacaoNaoReembolsavel; // presente só quando reembolsavel === false
}

const valorMockItemNaoReembolsavel: Record<SituacaoNaoReembolsavel, number> = {
  odontologico: 46.33,
  taxa_administrativa: 15.90,
  multa: 20.00,
  juros: 10.00,
};
```

**Geração mock por arquivo** (`gerarItensFinanceiros(beneficiario, nomeArquivo)`, `ocr-mock.ts`) — convenção de nome de arquivo **preservada e estendida**, para não quebrar os cenários de teste que já existiam desde a Etapa 4:
- Nenhuma situação detectada → 1 item só, `{ descricao: "Mensalidade Plano de Saúde", valor: valorCadastrado (±100 se `divergente`), reembolsavel: true }`.
- Situação(ões) detectada(s) **sem** `"misto"` no nome do arquivo (ex: `..._odontologico.jpg`) → só o(s) item(ns) não reembolsável(is), **sem** item de mensalidade — mesmo comportamento de 100%-bloqueio já testado desde a Etapa 4, bit a bit preservado.
- Situação(ões) detectada(s) **com** `"misto"` no nome do arquivo (ex: `..._odontologico_misto.jpg`, `..._multa_misto.jpg`) → item de mensalidade (reembolsável) **+** o(s) item(ns) não reembolsável(is) — o cenário novo pedido pelo usuário.
- `detectarSituacaoNaoReembolsavel` (singular, 1º match) foi substituído por `detectarSituacoesNaoReembolsaveis` (plural) — um mesmo arquivo pode combinar mais de uma situação (ex: `..._odontologico_juros_misto.jpg`), o que não era possível detectar antes.

**Decomposição e elegibilidade recalculadas sob demanda** (`comprovante-status.ts`, mesmo padrão "recompute a partir de `arquivos`, nunca persistir" já usado por `getDivergenciaBoletoComprovante` — necessário porque `ConferenciaBeneficiarios` precisa da mesma informação **antes** de existir um `Comprovante` persistido, via o mesmo "pseudo-Comprovante" já usado desde a Etapa 4):
```ts
function getItensFinanceiros(comprovante, beneficiario): ItemFinanceiro[]

interface DecomposicaoValor {
  itens: ItemFinanceiro[];
  valorTotal: number;          // soma de todos os itens (reembolsáveis + não)
  valorElegivel: number;       // soma só dos itens reembolsáveis
  valorNaoReembolsavel: number; // valorTotal - valorElegivel
}
function getDecomposicaoValor(itens: ItemFinanceiro[]): DecomposicaoValor

function getElegibilidade(comprovante, beneficiario): { elegivel: boolean; decomposicao: DecomposicaoValor }
// elegivel = !temItemNaoReembolsavel || decomposicao.valorElegivel > 0
```
`getElegibilidade` mudou de assinatura (recebia `beneficiarioId: string`, passou a receber o `BeneficiarioPagamento` inteiro — necessário para `gerarItensFinanceiros` calcular o valor da mensalidade) e de retorno (`{ elegivel, situacao? }` → `{ elegivel, decomposicao }`). Todo consumidor (`ConferenciaBeneficiarios.tsx`, `admin.comprovantes.tsx`, `ServidorComprovanteDetail.tsx`, `ConsolidadoCompetencia.tsx`) foi atualizado com o mesmo padrão defensivo já usado para `getDivergenciaBoletoComprovante`: `beneficiario ? getElegibilidade(x, beneficiario) : { decomposicao: <vazia> }`.

**Preservação explícita da semântica do campo `valor` (exigência direta do usuário, ao aprovar o modelo proposto):** o campo `valor` de `CampoExtraido` **continua significando o valor bruto/total do documento** — não foi silenciosamente redefinido para "valor elegível". A fórmula mudou (`gerarCamposExtraidos`, `ocr-mock.ts`): antes ecoava `valorCadastrado` (±100 se `divergente`) direto; agora é a soma de todos os `ItemFinanceiro` gerados (`valorTotal`) — resultado **idêntico, byte a byte**, para os casos normal/misto (mensalidade sozinha ou mensalidade + item), e **corrigido** (deixa de ecoar o cadastro) só no caso 100%-não-reembolsável, onde antes o campo Valor mostrava enganosamente o valor do plano mesmo sem nenhum item de mensalidade no documento. `valorElegivel`, `valorNaoReembolsavel` e `valorTotal` são consultáveis separadamente via `DecomposicaoValor` — nenhum deles substitui ou esconde o outro.

**Divergência cadastral passa a comparar `valorElegivel`, não o bruto** (`valorDivergeDoCadastro`, `getDivergencia`) — exigência explícita do usuário: "a divergência cadastral deve comparar `valorElegivel` com `valorCadastrado`". Consequência **assumida e testada**, não uma regressão: num documento 100%-não-reembolsável, `valorElegivel = 0` diverge naturalmente de `valorCadastrado`, o que também aciona a exigência de justificativa da Etapa 5 (`ConferenciaBeneficiarios`) — comportamento correto (o Servidor está, de fato, tentando enviar um documento sem nenhum valor reembolsável), não um bug. **A divergência documental (Boleto × Comprovante, `getDivergenciaBoletoComprovante`, seção 3.21) não foi tocada** — continua comparando valores brutos por tipo documental, agora automaticamente mais precisa (porque `gerarCamposExtraidos` já reflete a decomposição por item), sem nenhuma mudança de código nela.

**`CamposExtraidosForm.tsx`:** prop `situacaoNaoReembolsavel?: SituacaoNaoReembolsavel` substituída por `decomposicaoValor?: DecomposicaoValor`. O banner ganhou **2 estados visuais**, em vez de 1 só:
- **Bloqueante (vermelho)**, quando `valorElegivel <= 0`: mesmo texto de sempre — *"Não elegível — {situação(ões)}. Situação não reembolsável pelo Pró-Saúde; aprovação automática ou com ressalva fica bloqueada até revisão da GERDAB."*
- **Informativo (amarelo)**, quando há item(ns) não reembolsável(is) mas `valorElegivel > 0` (cenário misto, novo): *"Itens não reembolsáveis identificados neste documento — desconsiderados do valor elegível."* — aprovação **permanece disponível**.

Em ambos os casos, o banner lista os itens não reembolsáveis (descrição + valor + situação) e uma linha de resumo "Valor total: ... · Valor elegível: ... · Valor não reembolsável: ...". Badge do campo `valor` ("Valor difere do cadastro") passou a comparar `decomposicaoValor.valorElegivel` em vez de `parseFloat(campo.valor)`.

**Sem UI nova, confirmado pelo usuário:** nenhum modal ou tela adicional foi criada para o cenário misto — o banner informativo em `CamposExtraidosForm` (compartilhado por Servidor, Analista e Gerência, mesmo componente de sempre) é suficiente; os botões "Aprovar"/"Aprovar com ressalva" simplesmente continuam visíveis quando `valorElegivel > 0`.

**`ConsolidadoCompetencia.tsx` (Resumo da Competência):** cada linha de beneficiário mostra `valorElegivel` como valor principal do reembolso (era o único valor mostrado antes); quando há valor não reembolsável (`totalNaoReembolsavel > 0`), uma linha secundária "Bruto {valorTotal} · Não reembolsável {totalNaoReembolsavel}" aparece logo abaixo, discreta — decomposição sempre acessível, sem esconder informação, mas sem competir visualmente com o valor que efetivamente importa para o total do grupo familiar.

**Testado manualmente no navegador:** envio de Recibo `recibo_odontologico_misto_carlos.jpg` para Carlos (mensalidade R$ 420,00 + odontológico R$ 46,33) → banner amarelo informativo, "Aprovar"/"Aprovar com ressalva" visíveis na conferência do Servidor (sem bloqueio) e na fila da Gerência; decomposição exibida corretamente em ambos os lados ("Valor total: R$ 466,33 · Valor elegível: R$ 420,00 · Valor não reembolsável: R$ 46,33"); clique em "Aprovar" pela Gerência aprova **diretamente**, sem abrir `DivergenciaAprovacaoModal` (`valorElegivel` bate exatamente com o cadastro de Carlos); no Resumo da Competência, a linha de Carlos mostra "R$ 1.360,00" como valor principal com "Bruto R$ 1.406,33 · Não reembolsável R$ 46,33" como sub-linha (soma de todos os envios da competência, incluindo o misto); cenário 100%-não-reembolsável (só item odontológico, sem `misto`) re-testado e confirmado **inalterado**: banner vermelho bloqueante, botões de aprovação ausentes do DOM para Servidor/Analista/Gerência.

---

## 4. Fluxo do Analista

Arquivo: `src/routes/admin.comprovantes.tsx`. Role determinado por `getAdminRole()` (lê `localStorage.prosaude_role`, default `"gerencia"` se ausente).

### 4.1 Todas as ações disponíveis (Analista)
**(Atualizado — Etapa 1, ver seção 13, decisão 30)** Aplicáveis quando `statusComAcaoDisponivel.includes(status)`, onde:
```ts
const statusComAcaoDisponivel: StatusComprovante[] = ["em_analise", "retroativo_aguardando_aprovacao"];
```
Ações (botões renderizados condicionalmente por status) — **idênticas para os dois status ativos**, sem rótulo dependente de alçada:
- **Aprovar** — chama `aprovar(comprovante, beneficiarioId)`. **Não renderizado** quando `!getElegibilidade(cur, beneficiario).elegivel` — elegibilidade avaliada por item financeiro, não pelo documento inteiro (ver seção 3.26; superou a seção 3.18).
- **Aprovar com ressalva** — disponível sempre que elegível, tanto para `em_analise` quanto para `retroativo_aguardando_aprovacao`.
- **Solicitar documento complementar** (seção 3.18) — sempre disponível quando há ações disponíveis e ainda não há uma solicitação ativa (`!cur.solicitacaoComplementar`), independente de elegibilidade ou papel. Não muda `status`.
- **Solicitar correção** — sempre disponível quando há ações disponíveis, para qualquer um dos dois papéis.
- **Recusar** — sempre disponível quando há ações disponíveis, independente do papel.

### 4.2 Regras de aprovação
Função `proximoStatusAprovacao(statusAtual)`:
```ts
retroativo_aguardando_aprovacao → retroativo_aprovado
(qualquer outro, ex: em_analise) → aprovado
```
Antes de aprovar, `aprovar()` verifica divergência via `getDivergencia(comprovante, beneficiario)` (compara **`valorElegivel`** — soma só dos itens financeiros reembolsáveis, seção 3.26 — com `beneficiario.valorCadastrado`, lido de `getBeneficiariosPagamentoAtual()`; **não** compara o campo `valor` bruto/total). Se divergente, **bloqueia a aprovação direta** e abre `DivergenciaAprovacaoModal` com 3 decisões explícitas (ver 4.4, seção 3.25).

### 4.3 Solicitação de correção
Disponível para qualquer um dos dois papéis, em qualquer status com ação disponível. Abre um sub-formulário inline (`subForm.tipo === "correcao"`) com textarea obrigatória. Ao confirmar, `confirmarSubForm()` chama `registrarAcao(comprovante, beneficiarioId, "correcao_solicitada", { etapa: etapaAtual, acao: "correcao_solicitada", aprovadoPor: autor, data, comentario })`. O comprovante sai da fila ativa (aba "Comprovantes") e aparece na aba "Histórico" (pois `correcao_solicitada` está listado em `statusPorTab.historico`) — texto atualizado (ata 22/09/2026): a aba "Retroativos" citada na versão original desta frase não existe mais, ver seção 3.12, mas **o Servidor** vê o status "Correção Solicitada" com destaque e pode agir (seção 3.15).

### 4.4 Divergência
**(Reescrito — ajuste pontual pré-Etapa 7, ver seção 3.25)** `DivergenciaAprovacaoModal.tsx`: modal bloqueante disparado ao clicar "Aprovar" num beneficiário com divergência **cadastral** de valor (`getDivergencia`). Mostra valor cadastrado atual, valor encontrado/informado, diferença e a justificativa que o Servidor já escreveu no envio (`Comprovante.justificativasDivergencia`, Etapa 5) — e oferece 3 decisões explícitas, sem um "aprovar com ressalva" genérico para este caso específico:
- **"Aprovar e atualizar valor cadastral"** (`aprovarEAtualizarCadastro()`) — corrige `beneficiario.valorCadastrado` (via `atualizarValorCadastradoBeneficiario()`, `prosaude-storage.ts`) e aprova o comprovante com `proximoStatusAprovacao()` normal (`status: 'aprovado'`, não mais "com ressalva" — o cadastro passou a bater). Registra `acao: 'valor_cadastral_atualizado'` em `aprovacoes`, com `valorAnterior`/`valorNovo`/`aprovadoPor`/`data`/a justificativa do Servidor copiada como `comentario`.
- **"Solicitar correção"** e **"Recusar"** — fecham o modal e reabrem os sub-formulários padrão já existentes (`tipo: "correcao"`/`"recusar"`), sem duplicar UI.

O botão "Aprovar com ressalva" (fora do modal, sempre disponível para qualquer beneficiário elegível) não foi alterado — continua sendo um mecanismo genérico de reserva, independente de haver ou não divergência de valor detectada.

**A justificativa do modal antigo era escrita pelo Analista/Gerência; a nova versão não pede mais texto novo dele** — a decisão "Aprovar e atualizar" reaproveita a justificativa que o **Servidor** já escreveu no envio (Etapa 5), exibida no próprio modal, em vez de pedir uma segunda justificativa redundante.

**Diferença para a checagem de elegibilidade (seção 3.18):** divergência de valor é um **modal bloqueante com 3 saídas possíveis** (aprovar corrigindo o cadastro, corrigir o documento, ou recusar). Elegibilidade por tipo de assistência é diferente — **não há caminho para aprovar** um comprovante odontológico; os botões de aprovação simplesmente não existem enquanto isso for verdade, não há modal de exceção. São duas checagens independentes, sem modal compartilhado.

**Divergência documental (Boleto × Comprovante, seção 3.21) nunca passa por este modal** — é só um alerta (`divergenciaBoletoComprovante`), nunca bloqueia aprovação nem altera o cadastro. As 2 divergências de valor (documental e cadastral) têm badges com texto diferente propositalmente ("Valor diverge do boleto anexado" vs. "Valor difere do cadastro") para não serem confundidas — ver seção 3.25.

### 4.5 Retroativos (Analista e Gerência têm exatamente as mesmas ações)
**(Atualizado — Etapa 1, ver seção 13, decisão 30)** O Analista vê e age sobre `retroativo_aguardando_aprovacao` com as mesmas 5 ações da seção 4.1 — não há mais uma etapa intermediária esperando a Gerência. A Gerência vê e age sobre exatamente o mesmo status, com as mesmas ações (ver seção 5). Qualquer um dos dois pode aprovar, aprovar com ressalva, solicitar correção, recusar, ou solicitar documento complementar — o primeiro que agir decide o resultado.

**(Corrigido — ajuste pontual, ver seção 13)** `retroativo_aguardando_analista` e `retroativo_aguardando_gerencia` são a **mesma pendência** que `retroativo_aguardando_aprovacao`, só com o nome de status anterior à Etapa 1 — `statusComAcaoDisponivel` os inclui, então um registro nesses status (de antes da renomeação) é acionável por qualquer um dos dois papéis, exatamente como qualquer outro retroativo pendente. O rótulo exibido (`statusComprovanteLabels`) também foi unificado para "Retroativo — Aguardando Aprovação", sem sufixo "(legado)". Só `retroativo_devolvido` continua **somente leitura** — representa uma devolução já decidida sob a antiga 2ª alçada, não uma pendência equivalente à aprovação única.

### 4.6 Histórico de decisões
Renderizado no rodapé do modal de detalhe (`cur.aprovacoes.length > 0`), lista cronológica com: quem (`aprovadoPor`), papel (`etapa`), ação (mapeada por texto: "aprovou", "aprovou com ressalva", "solicitou correção", "recusou", "devolveu ao Analista", "substituiu o documento", "reenviou o documento"), beneficiário afetado (se aplicável), data/hora, motivo (se houver) e comentário (se houver). Este array **nunca é limpo/reescrito** — cada ação sempre faz `[...comprovante.aprovacoes, novaAcao]` (append-only), preservando o histórico completo mesmo através de múltiplas idas e vindas entre Analista e Gerência.

---

## 5. Fluxo da Gerência

Mesma rota/arquivo que o Analista (`admin.comprovantes.tsx`), diferenciado por `role === "gerencia"` (`isGerencia`).

### 5.1 Diferenças em relação ao Analista
> **Atualizado — Fase 1, reunião de 24/11/2026 (ver seção 15):** a regra "ações idênticas" abaixo foi **substituída**. A Gerência mantém **todas** as ações do Analista em todos os fluxos e tem, além delas, 3 ações exclusivas: **Aprovar por exceção**, **Aprovar e atualizar valor cadastral** e **Corrigir valores extraídos**. O texto a seguir fica como registro histórico.

**(Atualizado — Etapa 1, ver seção 13, decisão 30)** Para o fluxo de comprovantes/retroativos, a Gerência **não tem mais nenhuma ação exclusiva** — vê e age sobre exatamente os mesmos status, com exatamente os mesmos botões, que o Analista (seção 4.1). A separação de papéis que existe hoje é só:
- No menu lateral (`AdminLayout.tsx`), a Gerência vê um item adicional "Parâmetros" (`/admin/parametros`) que o Analista não vê — isso é herdado de antes do Módulo de Pagamento e não foi alterado, e não tem relação com comprovantes/retroativos.
- Rodapé do menu mostra "Erandir / Gerência" vs "Rebeca / Luciana" / "Analista GERDAB — sem acesso a parâmetros" (texto estático, não reflete o `analistaReferencia`/`gerenteReferencia` usados na lógica de negócio — são apenas textos de exibição do menu, **não confundir com os nomes usados em `aprovacoes`**, que vêm de `autor = isGerencia ? gerenteReferencia : analistaReferencia` = "Francisco" ou "Sarah Santos").
- O campo `etapa` continua sendo gravado em cada `AcaoComprovante` (`"analista"` ou `"gerencia"`) — serve só para o histórico mostrar **quem** decidiu, não para restringir **o que** cada papel pode fazer.

### 5.2 Retroativo aprovado por qualquer um dos dois papéis
Quando o Analista ou a Gerência clica "Aprovar" em um comprovante `retroativo_aguardando_aprovacao`, `proximoStatusAprovacao("retroativo_aguardando_aprovacao")` retorna `"retroativo_aprovado"` diretamente — não existe mais uma etapa intermediária "aguardando o outro papel". Se houver divergência, abre o mesmo `DivergenciaAprovacaoModal` e, mesmo assim, conclui como `retroativo_aprovado` (ver 4.4). O histórico de ações (seção 4.6) sempre registra qual papel decidiu, mesmo que a ação em si seja idêntica entre eles.

### 5.3 Recusa de retroativo
Quando `comprovante.status === "retroativo_aguardando_aprovacao"` no momento da recusa (por qualquer um dos dois papéis), o status resultante é **`retroativo_recusado`** (não `recusado` genérico) — decisão explícita para permitir exibir corretamente, no detalhe, a competência original e a justificativa do atraso junto com a decisão final. Fora desse caso (recusa em `em_analise`), o status continua sendo `recusado` comum.

**Ambos os status (`recusado` e `retroativo_recusado`) são terminais** — nenhuma ação de reenvio é oferecida ao Servidor para eles (`ServidorComprovanteDetail` não renderiza nenhum botão nesses casos).

### 5.4 Card "Retroativos pendentes" no dashboard
~~`admin.dashboard.tsx` conta `status === "retroativo_aguardando_aprovacao"`~~ — **atualizado na
ata de 22/09/2026** (`MODULO_RELATORIOS.md`, seção 3.20): o card agora conta
`getSituacaoConsolidacao().pendentesNaFila` (Ressarcimento Retroativo, módulo novo) e aponta para
`/admin/retroativos` (Fila de análise), não mais para `/admin/comprovantes` — o retroativo leve
legado não recebe mais envios novos (ver seção 3.12), então contar o status antigo deixaria o card
sempre zerado/estagnado. Continua **apenas informativo**, sem distinguir Analista de Gerência.

### 5.5 Legado — 2ª alçada obrigatória (removida nesta rodada)
Antes da Etapa 1 (ver plano de alinhamento de stakeholder, seção 13, decisão 30), retroativo passava por `retroativo_aguardando_analista → retroativo_aguardando_gerencia → retroativo_aprovado`, com um botão exclusivo "Devolver ao Analista" (status `retroativo_devolvido`) disponível só para a Gerência. Essa mecânica foi **removida do fluxo ativo** a pedido do stakeholder ("não deve mais existir a necessidade de segunda alçada, pode ser o Analista ou a Gerência"). Os 3 status legados continuam no union `StatusComprovante`. ~~e em `statusPorTab.retroativos`~~ **Achado da auditoria de 27/09/2026:** esse mapa não existe mais — a aba "Retroativos" de `admin.comprovantes.tsx` foi removida (ata 22/09/2026, seção 3.12) e `statusPorTab` ficou só com `comprovantes`/`historico`/`planilhas`; nenhum dos dois inclui `retroativo_aguardando_analista`, `retroativo_aguardando_gerencia`, `retroativo_devolvido` **nem `retroativo_aguardando_aprovacao`** (o status atual de pendência do retroativo leve). **Na prática, um comprovante legado ainda pendente de decisão fica hoje invisível em `/admin/comprovantes`** — nenhuma das 3 abas o exibe, embora `statusComAcaoDisponivel` ainda o liste como acionável. Isso não chegou a ser percebido durante a remoção da aba porque a massa de demonstração não tinha, naquele momento, nenhum registro pendente nesse estado exposto na tela. Tratado como **pendência funcional em aberto**, não corrigido nesta auditoria (só documentação, sem código) — ver seção 12.

**(Corrigido — ajuste pontual, ver seção 13)** Nem todo status legado é "somente histórico": `retroativo_aguardando_analista`/`retroativo_aguardando_gerencia` representam uma pendência **ainda não decidida** — a mesma coisa que `retroativo_aguardando_aprovacao` hoje, só com o nome antigo — então continuam **acionáveis** por qualquer um dos dois papéis, sem exigir uma 2ª alçada. Um registro assim resolve (aprova/recusa/etc.) exatamente como qualquer outro retroativo pendente, e vira `retroativo_aprovado`/`retroativo_recusado` normalmente ao ser decidido — a mensagem "Registro legado (2ª alçada) — somente consulta" foi removida por não refletir mais o comportamento. Já `retroativo_devolvido` representa uma decisão **já tomada** sob a antiga 2ª alçada (a Gerência já devolveu ao Analista) — esse sim continua **somente leitura**, sem nenhum botão de ação, exatamente como antes.

---

## 6. Regras de Negócio Consolidadas

### Competências
1. `competenciaAtual = "2026-07"` é a única competência "aberta" para envio normal (não retroativo).
2. `competenciasFechadas = ["2026-04", "2026-05", "2026-06"]` são as únicas competências elegíveis para envio retroativo pelo dropdown de seleção — **não é possível** enviar para uma competência fora dessas duas listas.
3. Uma competência fechada sem **nenhum** comprovante de **nenhum** beneficiário conta como "sem envio" — sem prazo de tolerância adicional, vira pendência assim que fechada (é assim por definição estática de `competenciasFechadas`, não há job de "fechamento automático" simulado).
4. Uma competência com **pelo menos 1** comprovante mas nem todos os beneficiários ativos cobertos conta como "incompleta" — regra aplicada apenas à `competenciaAtual` hoje (ver seção 12).

### Beneficiários
5. `beneficiariosPagamento` é uma lista fixa de 3 registros (Carlos/Marina/Pedro) — não há CRUD de beneficiários no Módulo de Pagamento.
6. Um beneficiário pode ter **múltiplos documentos** na mesma competência (documentos complementares) — nunca há sobrescrita.
6a. **(Nova — Etapa 2, ver seção 3.19)** Seleção de beneficiários é sempre por grupo: mesma `operadora` + mesma `modalidadePlano`. Beneficiários de grupos diferentes nunca podem compor o mesmo envio — a UI bloqueia ativamente essa combinação.
6b. **(Nova — Etapa 2)** Beneficiário com `associacao` definida nunca participa de envio individual, independentemente de operadora/modalidade — tem comprovação coletiva, feita fora do Módulo de Pagamento neste protótipo.
6c. **(Nova — Etapa 6, ver seção 3.23)** Quando a `operadora` extraída de um documento diverge da operadora cadastrada do beneficiário, o Servidor precisa escolher explicitamente entre abrir um requerimento de mudança de plano (nova aba, sem bloquear o envio atual) ou "Continuar mesmo assim" — só essa segunda opção libera a confirmação daquele beneficiário. Diferente da divergência de valor (regra 26a), não exige texto livre, só uma decisão binária.

### Documentos
7. **(Atualizada — ver seção 3.17)** Um `Comprovante` pode ter **múltiplos arquivos complementares** via `arquivos: ArquivoAnexado[]` (antes era 1 único `arquivo: string`). Mesmo assim, documentos complementares para 1 pessoa específica que chegam **depois** (em momento diferente) continuam sendo sempre um **novo** `Comprovante` independente — `arquivos[]` serve para arquivos anexados **juntos, no mesmo envio**, não para o histórico de complementos ao longo do tempo.
8. `camposExtraidos` é usado quando `beneficiarioIds.length === 1`; `gruposExtraidos` é usado quando `> 1`. Um Comprovante nunca tem os dois preenchidos simultaneamente com significado — `camposExtraidos` fica `[]` ou com o primeiro grupo copiado quando há múltiplos (ver `confirmarDocumento()`: `camposExtraidos: primeiro?.campos ?? []` sempre grava o primeiro grupo ali também, por segurança/compatibilidade com código legado que só lê `camposExtraidos`).
9. Editar qualquer campo sempre marca `origem: 'manual'`, mesmo que o valor final seja igual ao original.
9a. Um arquivo pode ter mais de um `TipoDocumentoArquivo` marcado simultaneamente (ex: um único PDF marcado como Fatura Técnica **e** Comprovante de Pagamento) — os tipos determinam quais campos aquele arquivo contribui na consolidação (ver seção 3.17), não são mutuamente exclusivos.
9b. Ao consolidar múltiplos arquivos do mesmo envio, cada campo do resultado final vem do **primeiro arquivo (ordem de upload)** que o produziu — não há lógica de "melhor confiança vence" na consolidação entre arquivos (diferente da lógica de "Não identificado" dentro de 1 arquivo só, que já existia).
9c. **(Nova — Etapa 3, ver seção 3.20)** A cobertura de beneficiários pertence ao **documento (tipo dentro de um arquivo)**, não ao arquivo inteiro — `ArquivoAnexado.documentos: DocumentoDetectado[]`, cada um com seu próprio `beneficiarioIds?`. Um arquivo com 2 tipos marcados pode ter coberturas diferentes por tipo.
9d. Documentos obrigatórios por modalidade do grupo: Empresarial exige Fatura Técnica **e** Comprovante; Individual/familiar exige (Boleto **e** Comprovante) **ou** Recibo **ou** Demonstrativo — calculado por `getCoberturaDocumental()`, nunca mais um toggle global.
9e. Recibo e Demonstrativo nunca cobrem mais de 1 beneficiário por padrão quando há mais de 1 no envio — ausente (`beneficiarioIds` não definido) significa "ainda não escolhido", não "cobre todos". Boleto, Fatura Técnica e Comprovante de Pagamento, ao contrário, cobrem todos por padrão até o servidor restringir manualmente.
9f. A geração de campos de um beneficiário só considera documentos que efetivamente o cobrem — um Boleto que cobre só o Carlos nunca contribui campos para a Marina, mesmo que os dois estejam no mesmo envio.

### Pendências
10. "Pendências" no Resumo da Competência conta **beneficiários únicos**, nunca documentos — um mesmo beneficiário nunca é contado duas vezes mesmo que tenha 2 motivos de pendência (ex: 1 documento ilegível + 1 documento com campo vazio).
11. Motivos que geram pendência de beneficiário: documento com status `ilegivel`; documento com status `correcao_solicitada`; documento com algum campo vazio (`beneficiarioTemCampoVazio`); ausência total de documento (quando não dispensado).
12. O botão "Concluir envio da competência" só é bloqueado por beneficiários **sem comprovante e não dispensados** (`pendenciaAtiva`). Pendências de documento ilegível/correção não bloqueiam a conclusão — são apenas informativas no contador.

### Retroativos
13. `isRetroativo = competencia !== competenciaAtual` (qualquer competência diferente da atual é tratada como retroativa).
14. Retroativo exige `justificativaAtraso` obrigatória antes de avançar do passo de seleção.
14a. **(Atualizado — Etapa 5, ver seção 3.22)** A justificativa do atraso precisa ter **pelo menos 3 palavras** (`temPeloMenosNPalavras`, `src/lib/validation-pagamento.ts`), não só ser não-vazia.
15. **(Atualizado — Etapa 1, ver seção 13, decisão 30)** Aprovação única, sem hierarquia: `retroativo_aguardando_aprovacao → retroativo_aprovado`, decidido por Analista **ou** Gerência — os dois papéis têm exatamente as mesmas ações (seção 4.1). Não existe mais uma etapa intermediária que exige que o outro papel também decida. Desvio possível para `retroativo_recusado` (terminal, por qualquer um dos dois papéis) ou `correcao_solicitada`.
16. Divergência de valor em retroativo **não bloqueia** a conclusão — apenas fica registrada como ressalva (mesma regra de `em_analise`, ver 4.4).
16a. **(Ata 22/09/2026, ver seção 3.12 e `MODULO_RELATORIOS.md` 3.20-3.30)** As regras 13-16 acima
  descrevem o retroativo **leve legado**, que continua existindo tal como documentado, mas parou
  de receber envios novos — não é mais alcançável escolhendo uma competência fechada livremente no
  dropdown. Toda competência passada nova passa pelo Ressarcimento Retroativo
  (`ressarcimento-retroativo.ts`, motor e regras próprios, documentado só em `MODULO_RELATORIOS.md`
  para não duplicar as duas especificações).

### Conclusão de competência
17. "Concluir envio da competência" **nunca** persiste um novo `Comprovante` — só grava um registro de conclusão (`ConclusaoCompetencia`).
18. Qualquer novo `Comprovante` persistido para uma competência **invalida automaticamente** uma conclusão anterior daquela competência (implementado dentro de `addComprovantePagamento`, não na UI).

### Dispensas
19. "Continuar sem este beneficiário" grava uma dispensa (`BeneficiarioDispensado`) por par (beneficiário, competência) — **exige confirmação explícita** (dialog inline) antes de gravar.
20. Uma dispensa **nunca esconde** o beneficiário da visão consolidada — ele continua listado, com texto "Sem comprovante — não incluída nesta competência" e ainda com a opção de anexar depois.
21. Ao anexar posteriormente um comprovante para um beneficiário dispensado, a dispensa daquele par (beneficiário, competência) é **removida automaticamente** (dentro de `addComprovantePagamento`).

### Múltiplos documentos / Fatura técnica
22. Documentos complementares nunca sobrescrevem os anteriores.
23. Fatura técnica: preencher manualmente corrige só aquele beneficiário; reenviar comprovante substitui o documento inteiro (todos os beneficiários daquele Comprovante são reprocessados).
24. Não existe reenvio individual dentro de uma fatura técnica multi-beneficiário — a alternativa é criar um documento complementar novo e independente para a pessoa específica.

### Preenchimento manual
25. Todo campo é editável no momento da conferência do Servidor (não há mais um modo "somente leitura de nome/valor" para documentos individuais — unificado com a fatura técnica).
26. Campo `pagador` deve, por regra de negócio, corresponder ao **titular** do grupo familiar (Carlos Eduardo Ramos), independentemente de qual beneficiário o documento cobre. Se divergente, badge "Divergente" é exibido (visual compartilhado com a antiga divergência de valor, que agora tem rótulo próprio — ver regra 26c), mas **isso não bloqueia** o avanço do fluxo do Servidor — é apenas um alerta visual (o bloqueio por divergência de **valor** só acontece no lado do Analista/Gerência, na aprovação, não no envio pelo Servidor).
26a. **(Nova — Etapa 5, ver seção 3.22)** Divergência de **valor**, ao contrário do pagador, **bloqueia o avanço já no envio pelo Servidor**: o beneficiário só pode ser "Confirmado" na conferência depois de uma justificativa com pelo menos 3 palavras (`valorDivergeDoCadastro`, `comprovante-status.ts` + `temPeloMenosNPalavras`). Essa justificativa é persistida em `Comprovante.justificativasDivergencia` e exibida para o Analista/Gerência antes da aprovação — é independente da justificativa que o Analista/Gerência via `DivergenciaAprovacaoModal` (seção 4.4).
26b. **(Atualizada — ajuste pontual pré-Etapa 7, ver seção 3.25)** Divergência cadastral de valor **pode alterar o cadastro do beneficiário**, mas só por decisão explícita da GERDAB — "Aprovar e atualizar valor cadastral" no `DivergenciaAprovacaoModal`. Nunca acontece automaticamente, nunca a partir do lado do Servidor.
26c. **(Nova — ajuste pontual pré-Etapa 7)** Badge da divergência **cadastral** de valor renomeado para **"Valor difere do cadastro"** (antes "Divergente", texto que também era usado — por engano — para a divergência de Pagador). `CamposExtraidosForm.tsx` calcula os 2 casos como variáveis/badges separados (`valorDivergeDoCadastro` e `pagadorDivergente`), para nunca serem confundidos entre si nem com o badge de divergência **documental** Boleto × Comprovante ("Valor diverge do boleto anexado", regra 9d/seção 3.21) — 3 badges de "algo não bate", 3 textos e 3 significados diferentes.

### Notificações
27. Uma notificação por competência "sem envio" + uma notificação por beneficiário com status "notificável" mais recente (não uma notificação por evento histórico — só o estado mais recente gera notificação).
28. Notificações não têm estado de "lida" — são recalculadas a cada carregamento da tela.

### Persistência
29. Ver seção 8 — regra geral: tudo que precisa sobreviver a F5 vive em `localStorage`; nada fica só em estado React entre navegações de página completas.
30. Dados seed (`comprovantes` em `mock-data.ts`) são somente leitura em memória — qualquer alteração sobre um registro seed o "promove" para o `localStorage` como uma cópia modificada (nunca edita o array `comprovantes` original).

### Tipo de plano (restrição de tipos de documento) — implementado

> ⚠️ **Atenção — não confundir mecanismo de teste com regra de negócio real.** A convenção de nome de arquivo desta subseção existe **apenas para permitir testar os dois fluxos no protótipo**, já que não há integração com um cadastro real. **No sistema a ser desenvolvido, isso não deve funcionar assim.** A regra de negócio real é: o **cadastro do usuário** (perfil/plano contratado, capturado no Primeiro Acesso — ver `docs/PORTAL_SERVIDOR_NAVEGACAO_E_CADASTRO.md`, seção 3) é quem determina, de forma automática e não editável pelo usuário final, se ele enxerga o fluxo de Fatura Técnica (perfil empresarial) ou o fluxo de Boleto/Recibo/Demonstrativo (perfil individual/familiar) — nunca o nome de um arquivo que ele escolhe enviar, e nunca uma configuração manual. Ver seção 12 (pendência) e seção 14 (próximo passo) para a integração real ainda pendente.

31a. **(Atualizado — Etapa 2, ver seções 3.19 e 13 decisão 31)** `BeneficiarioPagamento.modalidadePlano` e `tiposDocumentoPorPlano` **restringem** os tipos de documento oferecidos no upload multi-arquivo (`empresarial` → só Fatura Técnica + Comprovante de Pagamento; `individual_familiar` → Boleto, Recibo, Demonstrativo + Comprovante de Pagamento). A modalidade pertence ao **grupo de beneficiários selecionado** no envio (seção 3.19), não é mais um valor único e global do sistema.
31b. **(Removido — Etapa 2) O antigo toggle de `localStorage` para simular o perfil empresarial não existe mais.** `getTipoPlanoPagamento()`/`setTipoPlanoPagamento()`/chave `prosaude_tipo_plano_pagamento` foram removidos de `prosaude-storage.ts`. Para simular o perfil empresarial agora, edite `modalidadePlano: 'empresarial'` em um registro de `beneficiariosPagamento` (`mock-data.ts`) — mesma convenção de edição temporária documentada na seção 3.19 para demonstrar os padrões de agrupamento. `tipoPlanoPagamentoPadrao` continua existindo só como fallback para quando nenhum beneficiário está selecionado ainda.
31c. **Detecção automática do tipo de documento pelo nome do arquivo (`detectarTiposPeloNomeArquivo`, em `ocr-mock.ts`) — exclusivamente um atalho de teste:** ao anexar um arquivo em `ArquivosAnexadosUpload.tsx`, o nome é comparado contra um mapa de palavras-chave por tipo (`fatura_tecnica`/`fatura-tecnica`/`faturatecnica`, `comprovante_pagamento`/`comprovante-pagamento`, `boleto`, `recibo`, `demonstrativo`) — os tipos encontrados (e permitidos pela modalidade do grupo selecionado) são **pré-marcados automaticamente**, sem precisar clicar nos checkboxes. Mesma convenção de nome de arquivo já usada para `ilegivel`/`divergente`/`incompleto`/`odontologico`, agora estendida para a seleção de tipo documental. Isso **não substitui** a IA/OCR real que o sistema de produção precisará ter para reconhecer o tipo de documento pelo **conteúdo** do arquivo, não pelo nome.

### Situações não reembolsáveis (odontológico, multa, taxa administrativa, juros) — implementado (seções 3.18, 3.21)
31d. **(Atualizado — Etapa 4, ver seção 13, decisão 33)** `tipoAssistencia` deixou de ser um `CampoExtraido` editável — Banco e Tipo de Assistência foram removidos do formulário. A detecção passou a ser uma propriedade calculada: `SituacaoNaoReembolsavel = 'odontologico' | 'multa' | 'taxa_administrativa' | 'juros'`, obtida por `getSituacaoNaoReembolsavel(comprovante, beneficiarioId)` (`comprovante-status.ts`), que varre os arquivos que cobrem aquele beneficiário e testa o nome de cada um via `detectarSituacaoNaoReembolsavel()` (`ocr-mock.ts`) contra as 4 palavras-chave. Exibida como banner único em `CamposExtraidosForm` (prop `situacaoNaoReembolsavel`), visível para Servidor, Analista e Gerência — não só admin como antes.
31e. **Bloqueio de aprovação implementado, mesma mecânica de antes:** `getElegibilidade(comprovante, beneficiarioId)` (`comprovante-status.ts`) retorna `{ elegivel: false, situacao }` quando alguma das 4 situações é detectada. Em `admin.comprovantes.tsx`, quando não elegível: os botões "Aprovar" e "Aprovar com ressalva" **não são renderizados** para aquele beneficiário (nem pelo Analista, nem pela Gerência) — só "Solicitar correção", "Recusar" e "Solicitar documento complementar" continuam disponíveis. Não há um segundo bloqueio dentro de `aprovar()` (a função nunca é chamada, pois o botão não existe) — o controle é 100% via ausência do botão na UI.

### Documento complementar solicitado pela GERDAB — implementado (seção 3.18)
31f. O Servidor já podia anexar documentos complementares por iniciativa própria a qualquer momento (regra 6 acima). Agora o Analista/Gerência também pode **solicitar explicitamente** um documento complementar (distinto de "Solicitar correção", que pressupõe que o documento atual está errado) via `Comprovante.solicitacaoComplementar`, destacado ao Servidor em `ServidorComprovanteDetail` com um botão de anexo direto.

### Solicitar requerimento + prazo do relatório — implementado (seção 3.24)
31g. **(Novo — Etapa 7)** Generaliza o padrão acima (31f) para requerimentos de outro módulo: o Analista/Gerência pode **solicitar** que o Servidor abra um requerimento de Mudança de Plano ou Inclusão de Dependente via `Comprovante.solicitacaoRequerimento`, destacado ao Servidor com um link direto para o requerimento certo. Não há ponte automática que feche o pedido quando o requerimento é aberto — fica só no histórico (limitação aceita).
31h. **(Novo — Etapa 7)** Indicador de prazo do relatório mensal (2º dia útil do mês seguinte à competência, pelo calendário único de `dias-uteis.ts`: segunda a sexta sem feriados nacionais e do DF) é **só informativo** para o Analista/Gerência — não altera a regra de retroativo (`competencia !== competenciaAtual`, regra 13) nem nenhum outro status. Preparação de modelo para um futuro módulo de Relatório Mensal, que ainda não existe.

### Permissões
31. ~~**(Atualizado — Etapa 1, ver seção 13, decisão 30)** Gerência e Analista têm ações idênticas sobre comprovantes/retroativos — não há mais ações exclusivas de nenhum dos dois nesse fluxo.~~ **Substituída na Fase 1 (reunião de 24/11/2026, seção 15):** a Gerência mantém todas as ações do Analista e tem 3 ações exclusivas — Aprovar por exceção, Aprovar e atualizar valor cadastral, Corrigir valores extraídos.
32. `getAdminRole()` faz default para `"gerencia"` quando a chave não existe no `localStorage` — **atenção**: isso significa que, sem login explícito, o comportamento padrão do admin é "Gerência" (mais permissivo), não "Analista".

---

## 7. Modelo de Dados

Todas as interfaces abaixo estão em `src/lib/mock-data.ts`, salvo indicação contrária.

### `StatusComprovante` (union type)
```ts
type StatusComprovante =
  | 'processando'          // legado/não usado no fluxo atual (era do design original)
  | 'ilegivel'
  | 'revisao'              // legado — não usado desde a unificação do passo de revisão
  | 'em_analise'
  | 'correcao_solicitada'
  | 'aprovado'
  | 'aprovado_com_ressalva'
  | 'recusado'
  | 'retroativo_aguardando_aprovacao'  // NOVO (Etapa 1) — substitui a dupla alçada abaixo em todo código novo
  | 'retroativo_aguardando_analista'   // @deprecated — legado da 2ª alçada obrigatória, removida (ver seção 13, decisão 30)
  | 'retroativo_aguardando_gerencia'   // @deprecated — idem
  | 'retroativo_devolvido'             // @deprecated — idem
  | 'retroativo_aprovado'
  | 'retroativo_recusado';
```
`'processando'` e `'revisao'` são resquícios de versões anteriores do fluxo — não são mais atribuídos por nenhum código atual, mas permanecem no union por segurança de tipos (podem ser removidos com segurança se confirmado que nenhum dado antigo em `localStorage` de sessões de teste os usa). Os 3 status marcados `@deprecated` (dupla alçada) seguem a mesma lógica: nenhum código novo os produz desde a Etapa 1, mas permanecem no union. ~~e em `statusPorTab.retroativos` para não quebrar a exibição de registros antigos já persistidos~~ — ver a nota da auditoria de 27/09/2026 na seção 5.5: esse mapa foi removido junto da aba "Retroativos" e nenhuma aba atual exibe esses status pendentes.

### `CampoExtraido`
```ts
interface CampoExtraido {
  chave:
    | 'nome' | 'cpf' | 'operadora' | 'competencia' | 'vencimento'
    | 'valor' | 'dataPagamento' | 'pagador';
  valor: string;
  origem: 'ocr' | 'manual';
  confianca: 'alta' | 'media' | 'nenhuma';
  arquivoOrigem?: string; // nome do arquivo (dentre os anexados ao envio) que originou este campo
}

type SituacaoNaoReembolsavel = 'odontologico' | 'multa' | 'taxa_administrativa' | 'juros';
```
`pagador` foi adicionado antes (regra do usuário — pagamento deve ser feito pelo titular). `arquivoOrigem` foi adicionado na rodada de multi-arquivo (seção 3.17) — sustenta a rastreabilidade de qual arquivo originou cada campo consolidado. `cpf` existe no tipo e nos dados seed, mas **não é gerado** por `gerarCamposExtraidos()` (assimetria conhecida, seção 12). **(Atualizado — Etapa 4, seção 3.21)** `banco` e `tipoAssistencia` foram removidos (não são mais campos de formulário); `vencimento` foi adicionado — cada tipo documental agora extrai uma combinação própria de chaves (`camposPorTipoDocumento`, `ocr-mock.ts`), não mais uma lista genérica igual para todos. `TipoAssistencia`/`tipoAssistenciaLabels` foram substituídos por `SituacaoNaoReembolsavel`/`situacaoNaoReembolsavelLabels` — não é mais um valor de campo, é uma propriedade calculada (ver seção 6, "Situações não reembolsáveis").

**(Atualizado — ajuste pontual pós-Etapa 7, seção 3.26) O campo `valor` continua sendo o valor bruto/total do documento** — não foi redefinido para "valor elegível". A fórmula que o gera mudou (agora é a soma de todos os `ItemFinanceiro` do documento, ver abaixo), mas o significado do campo, para quem já o consumia (badge de divergência **documental** Boleto × Comprovante, seção 3.21), não mudou.

### `ItemFinanceiro` e `DecomposicaoValor` (novo — ajuste pontual pós-Etapa 7, seção 3.26)
```ts
interface ItemFinanceiro {
  descricao: string;
  valor: number;
  reembolsavel: boolean;
  situacaoNaoReembolsavel?: SituacaoNaoReembolsavel; // presente só quando reembolsavel === false
}

const valorMockItemNaoReembolsavel: Record<SituacaoNaoReembolsavel, number> = {
  odontologico: 46.33,
  taxa_administrativa: 15.90,
  multa: 20.00,
  juros: 10.00,
}; // valores fixos ilustrativos do mock — não é percentual do valor cadastrado, decisão explícita do usuário
```
`DecomposicaoValor` (`{ itens, valorTotal, valorElegivel, valorNaoReembolsavel }`) é calculada por `getDecomposicaoValor()` (`comprovante-status.ts`) a partir da lista de `ItemFinanceiro` — **nenhum dos dois tipos é persistido em `Comprovante`**, ambos são recomputados sob demanda a partir de `arquivos` (mesmo padrão de `getDivergenciaBoletoComprovante`), para funcionar tanto antes quanto depois da persistência. A elegibilidade do beneficiário deixou de ser avaliada pelo documento inteiro e passou a ser avaliada **por item**: um mesmo arquivo pode ter um item reembolsável (mensalidade) e um item não reembolsável (ex: odontológico) ao mesmo tempo — `elegivel = !temItemNaoReembolsavel || valorElegivel > 0`. Ver seção 3.26 para a regra completa.

### `TipoDocumentoArquivo`, `DocumentoDetectado` e `ArquivoAnexado`
```ts
type TipoDocumentoArquivo = 'fatura_tecnica' | 'comprovante_pagamento' | 'boleto' | 'recibo' | 'demonstrativo';

interface DocumentoDetectado {
  tipo: TipoDocumentoArquivo;
  beneficiarioIds?: string[]; // ausente = cobre todos os beneficiários do envio — igual para os 5 tipos
}

interface ArquivoAnexado {
  nome: string;
  documentos: DocumentoDetectado[]; // um arquivo pode ter mais de 1 documento/tipo marcado
}

const tiposDocumentoPorPlano: Record<'empresarial' | 'individual_familiar', TipoDocumentoArquivo[]> = {
  empresarial: ['fatura_tecnica', 'comprovante_pagamento'],
  individual_familiar: ['boleto', 'recibo', 'demonstrativo', 'comprovante_pagamento'],
};
```
`TipoDocumentoArquivo` substitui o antigo `Comprovante['tipoDocumento']` (união única, removida) — `'boleto_individual'` foi renomeado para `'boleto'` (seção 3.17). **(Atualizado — Etapa 3, seção 3.20)** `ArquivoAnexado.tipos: TipoDocumentoArquivo[]` foi substituído por `documentos: DocumentoDetectado[]` — a cobertura de beneficiários (`beneficiarioIds`) passou a pertencer a cada documento/tipo, não ao arquivo inteiro, permitindo que um mesmo PDF com 2 tipos marcados (ex: Boleto + Comprovante) tenha coberturas diferentes por tipo. Nenhum tipo documental é obrigatoriamente individual — os 5 tipos (incluindo Recibo e Demonstrativo, corrigido após feedback do usuário) têm exatamente a mesma regra de cobertura: `beneficiarioIds` ausente cobre todos. `tiposDoArquivo(arquivo)` (`mock-data.ts`) é o helper de exibição que extrai só a lista de tipos, para telas que não precisam de cobertura (histórico, badges).

### `AcaoComprovante`
```ts
interface AcaoComprovante {
  etapa: 'servidor' | 'analista' | 'gerencia';
  acao:
    | 'aprovado'
    | 'aprovado_com_ressalva'
    | 'correcao_solicitada'
    | 'recusado'
    | 'documento_substituido'
    | 'reenviado'
    | 'devolvido_analista'
    | 'documento_complementar_solicitado'  // NOVO — Etapa B (seção 3.18)
    | 'requerimento_solicitado'            // NOVO — Etapa 7 (seção 3.24)
    | 'valor_cadastral_atualizado';        // NOVO — ajuste pontual pré-Etapa 7 (seção 3.25)
  aprovadoPor: string;
  data: string;              // ISO string
  motivo?: string;           // usado em recusas (dropdown de motivo)
  comentario?: string;       // texto livre (justificativa/ressalva/correção/devolução/pedido de complementar)
  beneficiarioId?: string;   // presente só quando a ação é sobre 1 beneficiário específico de um multi-beneficiário
  valorAnterior?: number;    // NOVO — só em 'valor_cadastral_atualizado' (seção 3.25)
  valorNovo?: number;        // NOVO — só em 'valor_cadastral_atualizado' (seção 3.25)
}
```
Representa 1 entrada do histórico append-only (`Comprovante.aprovacoes`). Nunca é editada ou removida, só adicionada.

### `SolicitacaoComplementar` (novo — seção 3.18)
```ts
interface SolicitacaoComplementar {
  motivo: string;
  solicitadoPor: string;
  data: string;
}
```
Registra um pedido ativo de documento complementar pelo Analista/Gerência. Vive em `Comprovante.solicitacaoComplementar` (opcional) — não é um array/histórico, é sempre "o pedido ativo atual" (removido quando atendido).

### `SolicitacaoRequerimento` (novo — seção 3.24)
```ts
type TipoRequerimento = 'mudanca_plano' | 'inclusao_dependente';
interface SolicitacaoRequerimento {
  tipo: TipoRequerimento;
  motivo: string;
  solicitadoPor: string;
  data: string;
  beneficiarioId?: string;  // só quando o pedido mira 1 beneficiário específico de um multi-beneficiário
}
```
Generaliza `SolicitacaoComplementar` para pedidos que apontam para um requerimento em outro módulo. Vive em `Comprovante.solicitacaoRequerimento` (opcional), mesma convenção de "pedido ativo atual" — **sem** limpeza automática ao ser atendido (diferente de `solicitacaoComplementar`, que é removida quando um novo documento chega): não há hoje uma ponte entre o Módulo de Pagamento e o módulo de Requerimentos que detecte "o requerimento foi aberto", então o pedido fica visível indefinidamente até alguém removê-lo manualmente do `localStorage` (limitação aceita e documentada — seção 3.24).

### `StatusBeneficiarioComprovante`
```ts
interface StatusBeneficiarioComprovante {
  beneficiarioId: string;
  status: StatusComprovante;
  comentario?: string;
}
```
Usado só quando `Comprovante.beneficiarioIds.length > 1` (fatura técnica), para rastrear o status individual de cada beneficiário dentro do mesmo documento. Ver `recomputeStatusGeral()` (regra de agregação em `comprovante-status.ts`) e `getListaStatusBeneficiario()` (normaliza single/multi para uma lista uniforme).

### `Comprovante`
```ts
interface Comprovante {
  id: string;
  arquivos: ArquivoAnexado[];              // ATUALIZADO nesta rodada — antes era `arquivo: string` + `tipoDocumento` únicos
  beneficiarioIds: string[];
  competencia: string;                    // formato "YYYY-MM"
  isRetroativo: boolean;
  justificativaAtraso?: string;
  camposExtraidos: CampoExtraido[];        // usado quando beneficiarioIds.length === 1
  gruposExtraidos?: { beneficiarioId: string; campos: CampoExtraido[] }[]; // quando > 1
  justificativasDivergencia?: { beneficiarioId: string; texto: string }[]; // ATUALIZADO — Etapa 5 (seção 3.22): generaliza o antigo `justificativaDivergencia?: string` (morto) para suportar multi-beneficiário; escrita pelo Servidor no envio, exigida (≥3 palavras) quando o valor diverge do cadastro
  operadoraDivergenteCadastro?: boolean;   // NOVO — Etapa 6 (seção 3.23): true quando o Servidor escolheu "Continuar mesmo assim" apesar da operadora identificada divergir do cadastro de algum beneficiário
  status: StatusComprovante;               // status geral — derivado de statusPorBeneficiario quando multi
  statusPorBeneficiario?: StatusBeneficiarioComprovante[];
  versoesAnteriores?: { arquivo: string; dataEnvio: string; status: StatusComprovante }[];
  solicitacaoComplementar?: SolicitacaoComplementar; // NOVO — Etapa B (seção 3.18)
  solicitacaoRequerimento?: SolicitacaoRequerimento; // NOVO — Etapa 7 (seção 3.24)
  aprovacoes: AcaoComprovante[];           // append-only
  dataEnvio: string;                      // ISO string — atualizada a cada substituição/reenvio
}
```

### `BeneficiarioPagamento`
```ts
interface BeneficiarioPagamento {
  id: string;
  nome: string;
  parentesco: 'Titular' | 'Cônjuge' | 'Filho';
  operadora: string;
  valorCadastrado: number;
  situacao: 'ativo' | 'pendente_documentacao' | 'inativo';
  modalidadePlano: 'empresarial' | 'individual_familiar'; // NOVO (Etapa 2) — por beneficiário/grupo, não mais global
  associacao?: string; // NOVO (Etapa 2) — comprovação coletiva, exclui de envio individual (seção 3.19)
}
```
3 instâncias fixas em `beneficiariosPagamento` — `situacao` existe no tipo mas não é usada por nenhuma lógica condicional hoje (todos os 3 são `'ativo'`). Cenário "de fábrica": Carlos e Marina com a mesma `operadora`/`modalidadePlano` (formam 1 grupo); Pedro com `associacao: 'Assetran'` (excluído do envio individual). Ver seção 3.19 para como editar temporariamente e demonstrar os outros 2 padrões de agrupamento.

### `ConclusaoCompetencia`
```ts
interface ConclusaoCompetencia {
  competencia: string;
  concluidoEm: string;   // ISO string
}
```
Um registro por competência (a mais recente sobrescreve, via filtro+append em `saveConclusaoCompetencia`).

### `BeneficiarioDispensado`
```ts
interface BeneficiarioDispensado {
  beneficiarioId: string;
  competencia: string;
  motivo: "continuar_sem_comprovante";   // union de 1 valor só — preparado para expansão futura
  data: string;
}
```
Chave composta lógica é `(beneficiarioId, competencia)` — nunca há mais de 1 registro ativo para o mesmo par (removido e recriado a cada `dispensarBeneficiario`).

### `MotivoIncompletude` / `BeneficiarioFaltante` (em `competencias-pendentes.ts`, não em `mock-data.ts`)
```ts
type MotivoIncompletude = "sem_comprovante" | "documento_ilegivel";
interface BeneficiarioFaltante {
  beneficiarioId: string;
  motivo: MotivoIncompletude;
}
```
Retorno de `getBeneficiariosFaltantes()` — tipo local ao módulo, não persistido (é sempre recalculado).

---

## 8. Persistência

Todas as chaves vivem em `PROSAUDE_STORAGE_KEYS` (`src/lib/prosaude-storage.ts`). Nenhuma delas é exclusiva do Módulo de Pagamento exceto as 3 últimas listadas abaixo.

| Chave | Constante | Conteúdo | Módulo |
|---|---|---|---|
| `prosaude_titular_cadastro` | `titularCadastro` | `TitularCadastro` (dados de cadastro do titular, requerimento de 1º acesso) | Cadastro (fora deste escopo) |
| `prosaude_requerimento_mudanca_plano` | `requerimentoMudancaPlano` | `RequerimentoMudancaPlanoDraft` | Cadastro (fora deste escopo) |
| `prosaude_comprovantes_pagamento` | `comprovantesPagamento` | `Comprovante[]` — **todos** os comprovantes persistidos nesta sessão (novos envios do Servidor + qualquer comprovante seed que já foi "tocado"/atualizado por Analista/Gerência/Servidor) | **Pagamento** |
| `prosaude_competencias_concluidas` | `competenciasConcluidas` | `ConclusaoCompetencia[]` — 1 entrada por competência concluída | **Pagamento** |
| `prosaude_beneficiarios_dispensados` | `beneficiariosDispensados` | `BeneficiarioDispensado[]` — 1 entrada por par (beneficiário, competência) dispensado | **Pagamento** |
| `prosaude_valores_cadastrados_beneficiarios` | `valoresCadastradosBeneficiarios` | `Record<beneficiarioId, number>` — overrides de `valorCadastrado` aplicados pela GERDAB (NOVO — ajuste pontual pré-Etapa 7, seção 3.25) | **Pagamento** |
| `prosaude_role` | *(constante inline em `AdminLayout.tsx`, não faz parte de `PROSAUDE_STORAGE_KEYS`)* | `"analista"` \| `"gerencia"` | Autenticação simulada (compartilhado, mas relevante para Pagamento) |

### Funções de acesso (`prosaude-storage.ts`)

**Comprovantes:**
- `loadComprovantesPagamento(): Comprovante[]` — lê a chave, retorna `[]` em SSR ou erro de parse.
- `addComprovantePagamento(comprovante)` — **efeitos colaterais importantes**: além de gravar, chama `removerDispensaBeneficiario` e `limparSolicitacaoComplementar` (NOVO — Etapa B) para cada `beneficiarioId` do novo comprovante, e `invalidarConclusaoCompetencia` para a competência dele. Isso é o único ponto de entrada para "novo documento" — qualquer código futuro que precise adicionar um Comprovante **deve** passar por esta função para preservar essas regras.
- `limparSolicitacaoComplementar(beneficiarioId, competencia)` (NOVO, privada/não exportada) — varre `getComprovantesUnificados()` por comprovantes do mesmo beneficiário/competência com `solicitacaoComplementar` ativo e os limpa via `updateComprovantePagamento`. Chamada automaticamente por `addComprovantePagamento`.
- `getComprovantesUnificados(): Comprovante[]` — mescla `comprovantes` (seed, `mock-data.ts`) com o array persistido, **deduplicando por `id`** com prioridade para a versão persistida. É a função canônica para "ler todos os comprovantes" em qualquer tela — nunca ler `comprovantes` (seed) diretamente numa tela de UI.
- `updateComprovantePagamento(id, patch)` — atualiza um registro existente (seed ou persistido); se o registro só existir no seed, "promove" ele para o localStorage já com o patch aplicado (usado pelo Analista/Gerência para mudar status, e por `confirmarReenvio` para atualizar após reenvio).

**Conclusão de competência:**
- `loadConclusoesCompetencia()`, `getConclusaoCompetencia(competencia)`, `saveConclusaoCompetencia(competencia)`, `invalidarConclusaoCompetencia(competencia)`.

**Dispensa de beneficiário:**
- `loadBeneficiariosDispensados()`, `getBeneficiariosDispensadosIds(competencia): string[]`, `dispensarBeneficiario(beneficiarioId, competencia)`, `removerDispensaBeneficiario(beneficiarioId, competencia)`.

**Valores cadastrados (NOVO — ajuste pontual pré-Etapa 7, seção 3.25):**
- `atualizarValorCadastradoBeneficiario(beneficiarioId, novoValor)` — grava/atualiza o override de 1 beneficiário. Usado só por `aprovarEAtualizarCadastro()` (`admin.comprovantes.tsx`) ao resolver uma divergência cadastral.
- `getBeneficiariosPagamentoAtual(): BeneficiarioPagamento[]` — `beneficiariosPagamento` (seed, `mock-data.ts`) com os overrides sobrepostos. **Função canônica para "ler os beneficiários com o cadastro atual"** sempre que `valorCadastrado` importa (badges de divergência, formulários de conferência, geração de campos mock) — nunca ler `beneficiariosPagamento` diretamente nesses casos. Consumidores que só precisam de identidade (nome/parentesco, que nunca mudam) continuam podendo ler o array estático direto.

### Comportamento validado após F5 (testado manualmente em múltiplas sessões de desenvolvimento)
- Comprovantes enviados, histórico, notificações, aprovações, correções e retroativos sobrevivem a reload completo.
- Conclusão de competência sobrevive a F5, e é corretamente invalidada quando um novo documento chega depois.
- Dispensa de beneficiário sobrevive a F5, e é corretamente removida quando um documento chega para aquele beneficiário depois.
- **(Novo)** Solicitação de documento complementar sobrevive a F5, e é corretamente removida quando o documento complementar é anexado.

---

## 9. Estrutura de Navegação

```
/login
  → seleciona perfil → grava localStorage.prosaude_role (se admin) → navega

/servidor  (ServidorLayout — header com sino de notificações, menu inferior de 4 abas)
  /inicio
  /pagamentos                          ← Módulo de Pagamento (home)
    /enviar   (?competencia=X&beneficiario=Y opcionais) ← wizard de envio
  /dependentes
  /meus-dados                          ← contém botão "Sair"
  /requerimento/...                    (fora do escopo deste documento)

/admin  (AdminLayout — sidebar, Analista e Gerência compartilham)
  /dashboard                           ← card "Retroativos pendentes"
  /servidores/...
  /requerimentos
  /comprovantes                        ← Módulo de Pagamento (fila do Analista/Gerência)
  /carga-inicial
  /parametros                          ← só visível para Gerência

/associacao/...                        (fora do escopo, inalterado)
```

### Navegação entre telas do Módulo de Pagamento
- `servidor.pagamentos.index` → `servidor.pagamentos.enviar` via: botão "Enviar comprovante de pagamento" (sem search params); links "Anexar comprovante" do alerta de incompleta (`search: { competencia, beneficiario }`). ~~links "Enviar retroativo" (`search: { competencia }`)~~ **removido — ata 22/09/2026** (`MODULO_RELATORIOS.md`, seção 3.27): não existe mais link algum que abra `servidor.pagamentos.enviar` numa competência fechada por escolha livre; `RessarcimentoRetroativoBloco` leva para `/servidor/retroativo/novo` em vez disso (ver seção 3.11 acima). "Enviar retroativo" só existe hoje no lado da Associação (`associacao.retroativo.tsx`), fluxo diferente.
- Dentro de `servidor.pagamentos.enviar`, "Anexar comprovante do dependente" (a partir do `ConsolidadoCompetencia`) **não navega** — reseta o estado local do wizard (`handleAnexarDependente`) e volta ao passo `"selecao"` dentro da mesma instância de rota.
- `servidor.pagamentos.enviar` → `servidor.pagamentos.index` ao clicar "Cancelar" (em qualquer passo, via `StepNav`'s `cancelTo`) ou "Concluir envio da competência" (`navigate({ to: "/servidor/pagamentos" })`).
- `servidor.pagamentos.index` abre `ServidorComprovanteDetail` como **modal sobreposto** (não navega de rota) a partir de qualquer card clicável.
- `admin.comprovantes` abre seu próprio modal de detalhe (inline no mesmo arquivo, não é um componente separado) da mesma forma — clique em "Visualizar" seta `openId`.
- ~~Card "Retroativos pendentes" em `admin.dashboard` → `Link to="/admin/comprovantes"` (não abre a aba "Retroativos" automaticamente).~~ **Atualizado — ata 22/09/2026** (seção 5.4, decisão 40): o card linka direto para `/admin/retroativos` (Fila de análise do módulo novo); não existe mais aba "Retroativos" em `/admin/comprovantes` (ver nota logo abaixo).

---

## 10. Componentes

### `BeneficiarioSelector`
- **Finalidade:** seleção múltipla de beneficiários no passo "selecao" do wizard de envio, agrupada automaticamente por operadora + modalidade de plano (Etapa 2, seção 3.19).
- **Props:** `beneficiarios: BeneficiarioPagamento[]`, `competencia: string`, `comprovantesExistentes: Comprovante[]`, `selecionados: string[]`, `onChange: (ids: string[]) => void` (sem mudança de assinatura — o agrupamento é 100% interno ao componente).
- **Comportamento:** usa `agruparBeneficiariosElegiveis()` (`comprovante-status.ts`) para montar 1 seção por grupo (mesma operadora + modalidade), com botão "Selecionar todos deste grupo"/"Limpar seleção" quando o grupo tem mais de 1 membro; ao selecionar alguém, os demais grupos ficam desabilitados ("Plano diferente — envie em uma solicitação separada"); beneficiários com `associacao` aparecem em seção própria somente leitura ("comprovação coletiva"); aviso amarelo por beneficiário que já tem documento naquela competência ("documento complementar").
- **Usado em:** `servidor.pagamentos.enviar.tsx` (passo "selecao").

### `ComprovanteUploadBox`
- **Finalidade:** drop-zone/seleção de **1 único** arquivo — usado apenas no fluxo pós-submissão de substituição (não mais no wizard de envio inicial, que usa `ArquivosAnexadosUpload` desde a rodada de multi-arquivo, seção 3.17).
- **Props:** `arquivo: File | null`, `onSelect: (file) => void`, `onClear: () => void`.
- **Comportamento:** mostra área tracejada "Tocar para enviar" quando vazio; mostra nome+tamanho do arquivo com botão de remover quando preenchido.
- **Usado em:** `ServidorComprovanteDetail.tsx` (substituir/corrigir e reenviar) — único uso restante.

### `ArquivosAnexadosUpload` (novo — seção 3.17; reescrito — seção 3.20)
- **Finalidade:** upload de 1 ou mais arquivos complementares no mesmo envio, cada um com seu próprio grupo de tipos documentais marcáveis e, quando há mais de 1 beneficiário no envio, a cobertura de cada tipo marcado.
- **Props:** `arquivos: ArquivoComDocumentos[]` (`{ file: File; documentos: DocumentoDetectado[] }[]`), `tiposPermitidos: TipoDocumentoArquivo[]` (filtrados pela modalidade do grupo selecionado), `beneficiarios: BeneficiarioPagamento[]` (**novo**), `modalidadePlano` (**novo**), `onChange: (arquivos) => void`.
- **Comportamento:** bloco de orientação no topo com os documentos esperados pela modalidade do grupo; cada arquivo anexado mostra nome/tamanho + botão remover + linha de toggle-buttons (tipos permitidos); quando `beneficiarios.length > 1`, cada tipo marcado ganha uma sub-pergunta "{Tipo} cobre:" com 1 checkbox (☑/☐) por beneficiário, começando **todos desmarcados** — igual para os 5 tipos documentais, nenhum é tratado como obrigatoriamente individual — mais atalho "Selecionar todos"/"Limpar seleção" e aviso "Selecione quem está contemplado neste documento." enquanto nenhum estiver marcado; painel "Cobertura por beneficiário" sempre visível (`getCoberturaDocumental`) mostra, por beneficiário, `✓` + tipos já encontrados (verde, unidos por "+") ou `✕` + motivo específico da pendência (vermelho, "Falta"/"Faltam" com inicial maiúscula); botão "Adicionar outro arquivo"/"Tocar para enviar" reaproveita o mesmo `<input type="file">` a cada clique.
- **Usado em:** `servidor.pagamentos.enviar.tsx` (passo "upload").

### `CamposExtraidosForm`
- **Finalidade:** exibir e (opcionalmente) editar o conjunto de `CampoExtraido[]` de 1 beneficiário, com indicadores de confiança, origem do arquivo, divergência e alertas de elegibilidade.
- **Props:** `titulo?: string`, `campos: CampoExtraido[]`, `onChange?: (campos) => void`, `valorCadastrado?: number` (ativa divergência de `valor`, comparando `valorElegivel` — não o bruto, ver seção 3.26), `nomeTitular?: string` (ativa divergência de `pagador`), `decomposicaoValor?: DecomposicaoValor` (**atualizado — ajuste pontual pós-Etapa 7, seção 3.26**, substitui o antigo `situacaoNaoReembolsavel?: SituacaoNaoReembolsavel` da Etapa 4; banner de alerta + decomposição), `divergenciaBoletoComprovante?: boolean` (**novo — Etapa 4**, badge no campo `valor`), `readOnly?: boolean` (default `false`).
- **Comportamento:** banner no topo do form quando `decomposicaoValor` tem algum item não reembolsável — **vermelho/bloqueante** ("Não elegível — {situação(ões)}. ... bloqueada até revisão da GERDAB") quando `valorElegivel <= 0`, **amarelo/informativo** ("Itens não reembolsáveis identificados... desconsiderados do valor elegível") quando `valorElegivel > 0` (cenário misto); em ambos os casos lista os itens (descrição + valor + situação) e uma linha "Valor total: ... · Valor elegível: ... · Valor não reembolsável: ...". Por campo, mostra label + input; badges condicionais "Não identificado" (campo vazio), "Valor difere do cadastro" (só no campo `valor`, compara `valorElegivel`), "Divergente" (só no campo `pagador`), "Valor diverge do boleto anexado" (**Etapa 4**, só no campo `valor` quando `divergenciaBoletoComprovante`, compara valores brutos — independente da divergência cadastral), "Preenchido manualmente" (`origem === 'manual'`) ou indicador de confiança (ícone + texto); linha adicional "Origem: {arquivoOrigem}" quando o campo tem essa informação. Editar sempre seta `origem: 'manual'`.
- **Usado em:** `ConferenciaBeneficiarios.tsx` (editável; **Etapa 4** — ganhou a prop `competencia` para poder recalcular elegibilidade/divergência a partir de um "pseudo-Comprovante" antes de persistir), `ServidorComprovanteDetail.tsx` (misto: editável durante reenvio, `readOnly` nos demais estados; no reenvio a situação é calculada direto do nome do novo arquivo, não do comprovante persistido), `admin.comprovantes.tsx` (sempre `readOnly`, com `valorCadastrado` para mostrar divergência ao Analista/Gerência), `ConsolidadoCompetencia.tsx` (edição inline de envios ainda não decididos, a partir do Resumo da Competência).

### `ResumoPagamento`
- **Finalidade:** card de resumo do **documento atual** (não da competência inteira) antes de confirmar/persistir.
- **Props:** `arquivos: { nome, documentos }[]` (**atualizado — Etapa 3**; antes era `{ nome, tipos }[]`, e antes disso `arquivo: string` único), `beneficiarios: BeneficiarioPagamento[]`, `competencia: string`, `isRetroativo: boolean`, `justificativaAtraso?: string`, `gruposExtraidos: { beneficiarioId, campos }[]`.
- **Comportamento:** somente leitura, lista todos os arquivos anexados (nome + tipos, via `tiposDoArquivo()`) e todos os campos de todos os grupos em formato `<dl>`, valor bruto de cada campo (**Etapa 4** removeu o tratamento especial que existia para `tipoAssistencia` — não é mais um campo do formulário, ver seção 3.21).
- **Usado em:** `servidor.pagamentos.enviar.tsx` (passo "confirmar_documento").

### `ComprovanteStatusBadge`
- **Finalidade:** badge colorido de status, usando as cores centralizadas em `statusComprovanteCore`/`statusComprovanteLabels`.
- **Props:** `status: StatusComprovante`, `label?: string` (override do texto padrão).
- **Usado em:** praticamente todas as telas do módulo (`servidor.pagamentos.index.tsx`, `admin.comprovantes.tsx`, `ServidorComprovanteDetail.tsx`).

### `NotificationBell`
- **Finalidade:** ícone de sino no header do Servidor com badge de contagem e dropdown de mensagens.
- **Props:** nenhuma (busca dados internamente via `getNotificacoesPagamento()`).
- **Comportamento:** fecha ao clicar fora (`useEffect` com listener de `mousedown`); recalcula notificações só uma vez no mount (**não escuta mudanças de storage em tempo real** — se o usuário mudar de aba e agir como Analista em outra aba, o sino não atualiza sozinho, só ao remontar o componente).
- **Usado em:** `ServidorLayout.tsx` (header).

### `ServidorComprovanteDetail`
- **Finalidade:** modal de detalhe/ação de um comprovante já persistido, do ponto de vista do Servidor — cobre todos os status possíveis com renderização condicional.
- **Props:** `comprovante: Comprovante`, `focusBeneficiarioId?: string` (ordena a lista para colocar esse beneficiário primeiro), `onClose: () => void`, `onChanged: () => void` (callback para o pai forçar refresh).
- **Comportamento:** ver seção 3.15 em detalhe. Título e preview agora iteram sobre `comprovante.arquivos` (1 `DocPreview` por arquivo) em vez de exibir 1 arquivo único. Quando `comprovante.solicitacaoComplementar` existe (Etapa B, seção 3.18), exibe bloco destacado (motivo + autor + data) com botão "Anexar documento complementar" (`Link` para o wizard como envio novo).
- **Usado em:** `servidor.pagamentos.index.tsx` (todos os cards clicáveis), **`ConsolidadoCompetencia.tsx`** (novo uso — acionado por `corrigirEnvio()` quando o envio está `ilegivel` ou `correcao_solicitada`).

### `DivergenciaAprovacaoModal`
- **Finalidade:** painel de decisão quando o Analista/Gerência tenta aprovar um comprovante com valor **cadastral** divergente (ver seção 3.25).
- **Props (reescritas — ajuste pontual pré-Etapa 7):** `open: boolean`, `beneficiarioNome: string`, `valorExtraido: number`, `valorCadastrado: number`, `justificativaServidor?: string`, `onAprovarEAtualizar: () => void`, `onSolicitarCorrecao: () => void`, `onRecusar: () => void`, `onCancel: () => void`. Antes tinha só `onConfirm: (justificativa) => void`.
- **Comportamento:** usa os primitivos `Dialog` do shadcn/ui; mostra um painel valor cadastrado/encontrado/diferença + a justificativa do Servidor (se houver); 3 botões de ação, sem textarea própria (a decisão "Solicitar correção"/"Recusar" delega para os sub-formulários padrão já existentes em `admin.comprovantes.tsx`).
- **Usado em:** `admin.comprovantes.tsx`.

### `DocPreview`
- **Finalidade:** simular visualmente um preview de documento (não há renderização real de PDF/imagem).
- **Props:** `filename: string`.
- **Usado em:** `ServidorComprovanteDetail.tsx`, `admin.comprovantes.tsx` — **desde a rodada de multi-arquivo, é renderizado 1 vez por arquivo** (`comprovante.arquivos.map(a => <DocPreview key={a.nome} filename={a.nome} />)`), não mais 1 vez por comprovante.

### `LendoComprovante`
- **Finalidade:** tela/estado "Lendo comprovante" com checklist de 3 etapas.
- **Props:** `nomesArquivos: string[]` (**atualizado** — antes era `nomeArquivo: string` único), `etapaAtual: EtapaLeitura (0|1|2)`, `concluido?: boolean`, `falhouLegibilidade?: boolean`, `onVoltar: () => void`.
- **Comportamento:** exibe a lista de nomes de arquivo (separados por vírgula) e título no plural quando há mais de 1; a checklist de 3 etapas continua sendo **global ao lote inteiro** (sem progresso por arquivo individual — simplificação deliberada).
- **Usado em:** `servidor.pagamentos.enviar.tsx` (passo "lendo").

### `ConferenciaBeneficiarios`
- **Finalidade:** tela unificada "Confira antes de enviar" — usada para 1 ou N beneficiários e 1 ou N arquivos igualmente.
- **Props:** `arquivos: { nome, tipos }[]` (**atualizado** — antes era `arquivo: string` único), `beneficiarios: BeneficiarioPagamento[]`, `gruposExtraidos: { beneficiarioId, campos }[]`, `onChangeGrupo: (id, campos) => void`, `onVoltar: () => void` (**substituiu** `onSubstituirArquivo`, que recebia 1 novo File — agora simplesmente volta ao passo de upload multi-arquivo), `onContinuar: () => void`, `nomeTitular?: string`.
- **Comportamento:** ver seções 3.4-3.7 e 3.17 em detalhe. Novo bloco "Documentos analisados" no topo, listando arquivos + tipos marcados. Estado interno `confirmados: Set<string>` (o antigo `reenviandoTudo` foi removido — "reenviar" hoje só volta ao passo de upload, sem upload inline dentro desta própria tela).
- **Usado em:** `servidor.pagamentos.enviar.tsx` (passo "conferencia_beneficiarios").

### `ConsolidadoCompetencia`
- **Finalidade:** tela final "Resumo da competência" — consolida todos os documentos persistidos da competência (não o documento em memória), com alertas de beneficiário sem comprovante, navegação para editar/corrigir envios e ação de conclusão.
- **Props:** `competencia: string`, `onAnexarDependente: (beneficiarioId) => void`, `onConcluir: () => void`, `onRefresh: () => void`, `refreshKey: number` (sem mudanças de assinatura nesta rodada — a navegação nova é 100% interna ao componente).
- **Comportamento:** ver seção 3.9 e **3.17** (nova seção "Envios desta competência", edição inline via `CamposExtraidosForm` + `updateComprovantePagamento`, roteamento `corrigirEnvio()` para `ServidorComprovanteDetail` quando o status exige substituição de arquivo). Estado interno: `confirmandoDispensa`, `expandidoId`, `edicaoAtual`, `detalheParaCorrigir` (novos os 3 últimos).
- **Usado em:** `servidor.pagamentos.enviar.tsx` (passo "resumo_competencia").

---

## 11. Estado Atual do Projeto

**Totalmente implementado e funcional** (testado manualmente no navegador, incluindo persistência pós-F5):
- Envio de comprovante individual e multi-beneficiário (fatura técnica), com leitura simulada em 3 etapas.
- Documento ilegível (retry) e documento incompleto (preencher manualmente ou reenviar tudo).
- Conferência unificada de campos com nível de confiança, divergência de valor e de pagador.
- Persistência do documento antes do Resumo da Competência (sem combinar memória + storage).
- Resumo consolidado por beneficiário, incluindo os sem comprovante e os dispensados.
- Conclusão de competência com invalidação automática ao chegar novo documento.
- Dispensa de beneficiário com remoção automática ao anexar depois.
- Alertas de "competência sem envio" e "competência incompleta" (2 tipos distintos) na tela `/servidor/pagamentos`.
- Badge de contagem no menu "Pagamentos" e no sino de notificações.
- Fila do Analista com aprovar / aprovar com ressalva / solicitar correção / recusar.
- Fluxo retroativo completo: aprovação única por Analista **ou** Gerência (sem hierarquia — Etapa 1) → aprovado/recusado/correção solicitada.
- Substituição/correção pós-submissão pelo Servidor (`ServidorComprovanteDetail`), incluindo a partir do alerta de "competência incompleta".
- Histórico append-only de todas as ações (Servidor/Analista/Gerência) visível em ambos os lados.
- Notificações derivadas do estado persistido.
- **(Novo)** Envio com múltiplos arquivos complementares no mesmo envio, cada um com seus próprios tipos documentais marcados, com consolidação automática dos campos extraídos (e rastreabilidade de qual arquivo originou cada campo) — seção 3.17.
- **(Novo)** Resumo da Competência como painel de navegação: lista todos os envios da competência, permite editar campos inline (envios ainda não decididos) ou abrir o fluxo de substituição de arquivo já existente (envios ilegíveis/com correção solicitada), e pular direto de uma pendência para o ponto exato que precisa de correção — seção 3.17.
- **(Novo)** Restrição de tipos de documento por tipo de plano (empresarial x individual/familiar) no upload multi-arquivo — seção 3.17/6.
- **(Novo)** Bloqueio de aprovação (automática e com ressalva) quando o tipo de assistência é odontológico, com banner explicativo para Analista e Gerência — seção 3.18.
- **(Novo)** Documento complementar solicitado pela GERDAB: botão dedicado no Analista/Gerência, destaque + anexo direto no lado do Servidor, notificação e limpeza automática ao ser atendido — seção 3.18.
- **(Novo — Etapa 1 do alinhamento de stakeholder)** Retroativo com aprovação única: removida a 2ª alçada obrigatória da Gerência. Analista e Gerência têm exatamente as mesmas ações sobre `retroativo_aguardando_aprovacao`, qualquer um dos dois pode decidir sozinho — seções 3.12, 4, 5, 13 (decisão 30).
- **(Novo — Etapa 2 do alinhamento de stakeholder)** Seleção de beneficiários agrupada automaticamente por operadora + modalidade de plano, com exclusão de quem tem comprovação coletiva via associação (sem bloquear o restante da família); tipos de documento permitidos passam a vir da modalidade do grupo selecionado, não mais de um toggle global — seções 3.19, 6, 13 (decisão 31).
- **(Novo — Etapa 3 do alinhamento de stakeholder)** Documentos obrigatórios calculados pela modalidade do grupo, com cobertura de beneficiários por documento/tipo dentro do arquivo (não mais por arquivo inteiro); checklist visível no upload mostrando o motivo de cada pendência; geração de campos respeitando a cobertura real por beneficiário — seções 3.20, 6, 13 (decisão 32).
- **(Novo — Etapa 4 do alinhamento de stakeholder)** Taxonomia de campos própria por tipo documental (Banco/Tipo de Assistência removidos do formulário; Vencimento adicionado); situações não reembolsáveis (odontológico, multa, taxa administrativa, juros) generalizadas como banner único, visível para Servidor, Analista e Gerência; nova validação cruzada Boleto × Comprovante — seções 3.21, 6, 13 (decisão 33).
- **(Novo — Etapa 5 do alinhamento de stakeholder)** Justificativas obrigatórias com pelo menos 3 palavras: retroativo (já exigia justificativa, agora exige conteúdo mínimo) e divergência de valor (justificativa nova, escrita pelo Servidor no envio, persistida em `Comprovante.justificativasDivergencia` e exibida para o Analista/Gerência antes da aprovação) — seções 3.22, 6, 13 (decisão 34).
- **(Novo — Etapa 6 do alinhamento de stakeholder)** Operadora divergente do cadastro: aviso por beneficiário com 2 ações ("Abrir requerimento de mudança de plano" em nova aba, ou "Continuar mesmo assim"), flag `Comprovante.operadoraDivergenteCadastro` persistido e badge visível para Analista/Gerência antes de abrir qualquer sub-formulário — seções 3.23, 6, 13 (decisão 35).
- **(Novo — Etapa 7 do alinhamento de stakeholder, última etapa do plano)** "Solicitar requerimento" (Mudança de Plano / Inclusão de Dependente) generaliza o padrão de "Solicitar documento complementar", com link direto para o Servidor conforme o tipo; indicador de prazo do relatório mensal (2º dia útil do mês seguinte à competência) como preparação de modelo para um futuro módulo de Relatório Mensal, sem tela própria — seções 3.24, 6, 13 (decisão 36).
- **(Novo — ajuste pontual pré-commit da Etapa 7)** Divergência cadastral de valor separada da divergência documental (Boleto × Comprovante): badge próprio "Valor difere do cadastro"; painel de decisão no `DivergenciaAprovacaoModal` com valor cadastrado/encontrado/diferença/justificativa do Servidor; 3 decisões explícitas para a GERDAB (aprovar e atualizar cadastro / solicitar correção / recusar); cadastro efetivamente atualizado via novo overlay `getBeneficiariosPagamentoAtual()` — seções 3.25, 4.4, 6, 13 (decisão 37).
- **(Ajuste pontual pré-commit da Etapa 7, revertido depois)** Campo "Modalidade/tipo do plano" do dependente, nos fluxos de Inclusão de Dependente e de Mudança de Plano (dependente migrando para plano diferente do titular), chegou a virar `<select>` estruturado (Individual/Familiar / Empresarial) reaproveitando o vocabulário `ModalidadePlano` do Módulo de Pagamento — **revertido a pedido do usuário** para o padrão original: campo de texto livre + toggle "Empresarial" separado com aviso de fatura técnica, igual ao Requerimento de Primeira Inclusão. Detalhes em `docs/PORTAL_SERVIDOR_NAVEGACAO_E_CADASTRO.md`, seção 6. Nunca herdado do titular, em ambas as versões.
- **(Novo — ajuste pontual pós-Etapa 7)** Elegibilidade avaliada por item financeiro, não pelo documento inteiro: um mesmo arquivo pode ter mensalidade (reembolsável) e odontológico/multa/taxa administrativa/juros (não reembolsável) ao mesmo tempo — só o(s) item(ns) não reembolsável(is) é(são) desconsiderado(s), sem bloquear o restante; bloqueio total só quando `valorElegivel = 0`; decomposição (valor total/elegível/não reembolsável) visível para Servidor, Analista, Gerência e no Resumo da Competência — seções 3.26, 7, 13 (decisão 38).

**Commitado no git** (branch `feature-modulo-pagamentos`, ver seção 13 para lista de commits): fluxo do Servidor (Etapa 1 original — nomenclatura antiga, anterior ao plano de 7 etapas do stakeholder), fluxo do Analista + sino + detalhe (Etapa 2 original), 2ª alçada da Gerência (Etapa 3 original — **posteriormente removida**, ver decisão 30), alertas de competências sem comprovante, os 3 novos estados do fluxo de envio + campo Pagador + alerta de competência incompleta (commit `cd324da`), multi-arquivo/consolidação/navegação do Resumo (commit `f15a028`), Etapa 1 do plano de alinhamento de stakeholder — retroativo com aprovação única (commit `5aeee9f`), Etapa 2 — seleção de beneficiários por grupo (commit `d03d8f7`), Etapa 3 — documentos obrigatórios + cobertura por beneficiário (commit `730f828`), Etapa 4 — taxonomia de campos + situações não reembolsáveis (commit `1dc2190`), Etapa 5 — justificativas obrigatórias (commit `7988d58`), Etapa 6 — operadora divergente (commit `de16ad0`), Etapa 7 + os 2 ajustes pontuais pré-commit (divergência cadastral × documental, seção 3.25; modalidade do dependente estruturada) juntos no commit `2d1316f`. Com esse commit, o plano completo de alinhamento de stakeholder (7 etapas) está implementado, testado e documentado.

**Ainda não commitado no momento da escrita desta atualização** (verificar `git status` para confirmar o estado exato): a elegibilidade por item financeiro (ajuste pontual pós-Etapa 7, seção 3.26) — aguardando autorização explícita do usuário para commit, conforme processo já estabelecido.

---

## 12. Pendências

Itens **explicitamente identificados e ainda não implementados**, ou limitações técnicas conhecidas e aceitas:

1. **Campo `cpf` ausente em `gerarCamposExtraidos()`** — os comprovantes seed têm `cpf` em `camposExtraidos`, mas todo comprovante gerado pelo mock de OCR não inclui esse campo. Não bloqueante, mas inconsistente.
2. **`arquivoPorBeneficiario` não implementado** — decisão explícita de não criar esse campo; documentos complementares que chegam **em momentos diferentes** por beneficiário são sempre `Comprovante`s separados. **Atualização:** desde a rodada de multi-arquivo (seção 3.17), múltiplos arquivos anexados **juntos, no mesmo envio**, já são suportados via `Comprovante.arquivos[]` — o que continua não existindo é rastrear "este arquivo é só do beneficiário X" dentro de uma fatura técnica multi-beneficiário (todos os arquivos do envio se aplicam a todos os beneficiários selecionados).
3. **"Competência incompleta" só é calculada para `competenciaAtual`** — não foi estendida para competências retroativas fechadas. Se for necessário mostrar esse alerta também para competências retroativas parcialmente enviadas, `getBeneficiariosFaltantes()` precisa ser chamada para cada competência relevante (hoje só é chamada uma vez, hardcoded para `competenciaAtual`, em `servidor.pagamentos.index.tsx`).
4. ~~Deep-link para aba específica não implementado — o card "Retroativos pendentes" no dashboard
   admin linka para `/admin/comprovantes` mas não abre automaticamente a aba "Retroativos".~~
   **Superada — ata 22/09/2026 (seção 13, decisão 40):** o card passou a linkar direto para
   `/admin/retroativos` (Fila de análise do módulo novo), que já é a tela certa, sem precisar de
   deep-link para uma aba. A limitação genérica (nenhum link do sistema abre
   `/admin/comprovantes` já numa aba/registro específico) continua valendo para os outros casos.
5. **Validação de teto de R$ 4.000,00 não implementada** — o texto no Resumo da Competência é apenas informativo ("a validação do teto ocorre na etapa de cálculo do ressarcimento"), não há lógica de bloqueio ou cálculo real de reembolso no Módulo de Pagamento.
6. **`NotificationBell` não escuta mudanças em tempo real** — recalcula só no mount; se o storage mudar em outra aba/janela, não atualiza sozinho.
7. **Notificações não têm estado de "lida"** — são sempre recalculadas do zero, sem marcação de "já visto".
8. **(Atualizado — Etapa 4) Auto-confirmação em `ConferenciaBeneficiarios` raramente dispara** — o campo `banco` (que sempre vinha com confiança "nenhuma") foi removido na Etapa 4, mas `dataPagamento` continua sempre gerado com confiança "media" (`gerarCamposExtraidos`, `ocr-mock.ts`), então a regra "todos os campos em alta confiança" ainda quase nunca é satisfeita — o Servidor continua precisando clicar "Confirmar" manualmente na maioria dos envios.
9. **Status legados `'processando'` e `'revisao'` ainda no union type** — não atribuídos por nenhum fluxo atual, candidatos a remoção segura (checar antes se algum dado de teste antigo em `localStorage` os usa).
10. ~~`justificativaDivergencia` no `Comprovante` — campo existe no tipo mas não é mais escrito ativamente por nenhum fluxo atual.~~ **Resolvida — Etapa 5 (seção 3.22):** generalizado para `justificativasDivergencia?: { beneficiarioId: string; texto: string }[]` e agora escrito ativamente pelo Servidor no envio, quando o valor diverge do cadastro.
11. **Nenhum teste automatizado** — toda a validação foi manual via navegador (Claude Browser tool). Não há testes unitários ou de integração para os fluxos documentados.
12. **`justificativaAtraso` não é reaproveitada ao criar documento complementar via "Anexar comprovante do dependente"** — `handleAnexarDependente()` sempre reseta esse campo para string vazia, exigindo nova justificativa a cada documento retroativo adicional, mesmo que o motivo seja o mesmo.
13. **(Atualizado — Etapa 2, parcialmente resolvido) `detectarTiposPeloNomeArquivo()` continua um mecanismo de teste, não a regra de negócio real; o toggle de `localStorage` para tipo de plano foi removido.** O tipo de plano agora vem de `BeneficiarioPagamento.modalidadePlano` (dado mock, por beneficiário/grupo — seção 3.19), o que já é estruturalmente mais próximo do modelo real do que o antigo toggle global, mas **ainda não é uma integração real com o cadastro**: `modalidadePlano` continua hardcoded em `mock-data.ts`, não lido de `prosaude_titular_cadastro`. **No sistema real:** o tipo de plano deve vir do cadastro do usuário (`prosaude_titular_cadastro.plano.empresarial`, já capturado no Primeiro Acesso — ver `docs/PORTAL_SERVIDOR_NAVEGACAO_E_CADASTRO.md`, seção 3) de forma automática e não editável pelo servidor via UI; e o tipo documental de um arquivo deve ser reconhecido por OCR/IA real a partir do **conteúdo** do documento, não do nome do arquivo escolhido pelo usuário. Ver seção 14, item 1 (próximo passo recomendado com prioridade).
17. **(Novo) Correção de bug: badge "Divergente" aparecia junto com "Não identificado" no campo Valor** — `CamposExtraidosForm.tsx` comparava `parseFloat(campo.valor)` com `valorCadastrado` mesmo quando `campo.valor` estava vazio (`parseFloat("") = NaN`, e `NaN !== valorCadastrado` é sempre `true`), fazendo um campo "Não identificado" também aparecer como "Divergente". Corrigido adicionando `!naoIdentificado` à condição. Bug pré-existente (não introduzido nesta rodada), descoberto ao testar a simulação de fatura técnica.
14. **`LendoComprovante` não tem progresso por arquivo individual** — quando há múltiplos arquivos no mesmo envio, a checklist de 3 etapas trata o lote inteiro como uma unidade só; se um dos arquivos for ilegível, todos ficam "pausados" até a etapa de legibilidade apontar qual(is) falharam, sem indicar progresso incremental por arquivo.
15. **(Novo) Só 1 solicitação de documento complementar ativa por vez, por comprovante** — `solicitacaoComplementar` é um único objeto opcional, não um array/histórico. Se o Analista solicitar de novo antes do Servidor atender, o pedido anterior é sobrescrito (o botão já fica oculto enquanto há um pedido ativo, então isso só ocorreria por edição direta do storage). Decisão aceita por simplicidade — não há caso de uso identificado para múltiplos pedidos simultâneos no mesmo comprovante.
16. **(Novo) "Solicitar documento complementar" não valida se já existe pendência do mesmo tipo no beneficiário** — o botão desaparece por comprovante (`!cur.solicitacaoComplementar`), mas nada impede solicitar complementar em 2 comprovantes diferentes do mesmo beneficiário/competência ao mesmo tempo (cada um gera sua própria notificação).
18. **(Novo) Correção de bug crítico: tela em branco ("Cannot read properties of undefined (reading 'filter')") ao abrir um comprovante retroativo antigo (Analista/Gerência) ou ao visualizar o Resumo da Competência** — reportado pelo usuário testando a aplicação. Causa raiz: `Comprovante`s persistidos em `localStorage` **antes** da renomeação de `ArquivoAnexado.tipos` para `documentos` (Etapa 3, seção 3.20) ficaram com `arquivo.documentos === undefined`; toda a cadeia de itens financeiros (`getItensFinanceiros`, seção 3.26) e funções relacionadas (`tiposDoArquivo`, `getCoberturaDocumental`, `todosDocumentosComCoberturaDefinida`, `getDivergenciaBoletoComprovante`, `processarNovoArquivo`/`confirmarReenvio` em `reenvio-comprovante.ts`) acessavam `arquivo.documentos.filter(...)`/`.map(...)`/`.find(...)` sem checar se o campo existia, derrubando a página inteira (error boundary do TanStack Start) assim que qualquer um desses comprovantes antigos era lido — no `admin.comprovantes.tsx` ao clicar "Visualizar" num retroativo, e no `ConsolidadoCompetencia.tsx` (Resumo da Competência) para qualquer comprovante da competência sendo exibida. **Reproduzido de forma determinística** injetando no `localStorage` um `Comprovante` com `arquivos: [{ nome, tipos: [...] }]` (formato antigo) em vez de `{ nome, documentos: [...] }`. **Corrigido** adicionando `?? []` em todo ponto de leitura de `arquivo.documentos` nos 3 arquivos citados — comprovantes no formato antigo agora degradam graciosamente (não exibem tipos/itens para aquele arquivo específico) em vez de quebrar a tela inteira. Não foi feita migração de dados (não há necessidade de "corrigir" o registro antigo, só de não quebrar ao lê-lo).
19. **(Achado da auditoria de consistência da Fase 11, 27/09/2026) Comprovante legado com status de retroativo pendente (`retroativo_aguardando_aprovacao` e os 3 aliases `@deprecated`) ficou sem nenhuma aba que o exiba em `/admin/comprovantes`** — efeito colateral não percebido da remoção da aba "Retroativos" (ata 22/09/2026, seção 3.12): `statusPorTab` ficou só com `comprovantes` (`["em_analise"]`) e `historico` (que só lista os terminais `aprovado`/`aprovado_com_ressalva`/`recusado`/`retroativo_aprovado`/`retroativo_recusado`/`correcao_solicitada`), então um comprovante nesses 4 status pendentes simplesmente não aparece em nenhuma linha da tabela, embora `statusComAcaoDisponivel` ainda o considere acionável. Não é um problema de dado perdido (o registro continua em `localStorage`/seed, e o Extrato do Servidor e o Fechamento de Pagamento continuam lendo-o normalmente via `getComprovantesUnificados()`, que não depende dessa tela) — é especificamente a tela `/admin/comprovantes` que não tem mais como a GERDAB encontrar e decidir esse registro. **Não corrigido nesta auditoria** (só documentação, sem código, por instrução explícita); decisão de correção (reincluir esses status em `statusPorTab.historico`, ou outra abordagem) fica para quando o usuário autorizar uma mudança de código.

---

## 13. Histórico das Decisões

Ordem cronológica aproximada (por etapa de desenvolvimento), com o **porquê** de cada decisão relevante:

1. **Reaproveitar layouts e componentes existentes, não criar módulo paralelo** — instrução explícita do usuário desde o início: o handoff de design é uma referência visual em HTML estático, não código de produção; a tarefa era recriar os fluxos dentro do app React existente (TanStack Router), reaproveitando `AdminLayout`, `ServidorLayout`, `Stepper`/`StepNav`, componentes `ui/*` do shadcn.
2. **Cenário de dados isolado (Carlos/Marina/Pedro) separado do cenário de Cadastro (João/Ana da Silva)** — decisão explícita para não misturar os dois módulos e não alterar dados usados por telas fora do escopo de Pagamento.
3. **Trabalhar em branch `feature-modulo-pagamentos`, nunca commitar sem autorização explícita** — regra de processo definida pelo usuário logo no início, seguida em todas as etapas subsequentes.
4. **Divisão em 3 etapas (Servidor → Analista → Gerência)** — decisão de sequenciamento para permitir validação incremental via `npm run build` e testes manuais no navegador antes de avançar.
5. **`getComprovantesUnificados()` com dedup por id, localStorage sempre vence** — necessário desde que o Analista/Gerência começaram a modificar status de comprovantes seed; sem isso, haveria duplicidade entre o registro original (seed) e a versão atualizada.
6. **Sino de notificações substitui o ícone de sair no header; botão "Sair" movido para "Meus Dados"** — pedido explícito do usuário ao notar a lacuna, alinhado ao handoff original de design.
7. **`retroativo_devolvido` como status próprio (não reaproveitar `retroativo_aguardando_analista`)** — decisão explícita para diferenciar visualmente "nunca passou pela 1ª alçada" de "já passou, foi devolvido pela Gerência" — evita confundir o Analista sobre o histórico do item.
8. **`retroativo_recusado` como status próprio (não reaproveitar `recusado`)** — mesma lógica: permite exibir competência original + justificativa do atraso + decisão do Analista + decisão da Gerência juntas, o que um `recusado` genérico não contextualizaria bem.
9. **Divergência de valor bloqueia aprovação direta** — regra de negócio explícita: divergência é sempre um alerta auxiliar, nunca o "status principal" do comprovante. **Parcialmente superada (ver decisão 37, seção 13):** a parte "nunca altera o cadastro" valia só para a divergência **documental** (Boleto × Comprovante, que nunca altera o cadastro, sem exceção) — a divergência **cadastral** (valor × `valorCadastrado`) passou a poder alterar o cadastro, mas só por escolha explícita da GERDAB ("Aprovar e atualizar valor cadastral"), nunca automaticamente.
10. **Modelo de envio "incremental" em vez de "lote"** — ao desenhar o Resumo da Competência, havia 2 opções: (a) cada documento é persistido assim que sua própria revisão termina (o Resumo vira uma tela de contexto pós-persistência), ou (b) nada é salvo até um "enviar tudo" final em lote. **Escolhida a opção (a)**, explicitamente, porque reaproveita 100% da mecânica já construída e testada, e porque a opção (b) arriscava perda de progresso se o servidor abandonasse o fluxo no meio.
11. **"Concluir envio da competência" nunca salva comprovantes de novo** — consequência direta da decisão 10: uma vez que tudo já é persistido incrementalmente, esse botão só pode ser um registro de conclusão, sob pena de reenviar/duplicar dados.
12. **Invalidação automática de conclusão ao chegar novo documento** — decisão explícita para impedir que uma competência marcada como "concluída" fique com essa marca inválida depois que seu conjunto de documentos mudou.
13. **Dispensa de beneficiário não esconde ele da visão consolidada** — correção explícita de uma primeira versão que "escondia demais"; o usuário deixou claro que a dispensa é uma decisão consciente e reversível, não uma exclusão, e o beneficiário deve continuar visível para transparência.
14. **Remoção automática da dispensa ao anexar comprovante depois** — decorre logicamente da decisão 13: se o beneficiário passou a ter documento, a marca de "dispensado" ficaria factualmente incorreta se não fosse removida.
15. **Pendências contam beneficiários únicos, não documentos** — correção explícita de uma primeira versão que poderia contar duplicado (ex: 1 documento ilegível de um beneficiário que também está "sem comprovante" para outro motivo).
16. **Passo de revisão simplificado ("revisao") removido, unificado com fatura técnica** — decisão explícita: "apenas conferir nome e valor não é correto" — o usuário quis que **todo** documento (1 ou N beneficiários) mostrasse nível de confiança de todos os campos e permitisse edição manual, eliminando a distinção artificial entre "documento simples" e "fatura técnica" na experiência de revisão.
17. **Campo "Pagador" adicionado com regra de que deve ser o titular** — requisito de negócio novo (regra real do auxílio-saúde: o pagamento deve ter sido feito pelo titular do plano, mesmo quando o comprovante é de um dependente); implementado com a mesma mecânica visual de divergência já usada para `valor`.
18. **Convenção de nome de arquivo para simular cenários de OCR** (`ilegivel`, `divergente`, `incompleto[_-]<nome>`, `pagador_divergente`) — escolhida para manter o protótipo 100% determinístico e testável sem precisar de OCR real ou de um painel de configuração de mock separado.
19. **"Reenviar comprovante" em fatura técnica substitui o documento inteiro, nunca só 1 beneficiário** — decisão explícita para não precisar modelar "arquivo por beneficiário"; a alternativa (documento complementar separado) já resolve o caso de uso de corrigir só 1 pessoa sem essa complexidade adicional.
20. **Multi-arquivo por envio com consolidação por primeiro-arquivo-preenche** — pedido explícito do usuário ("frequentemente arquivos podem vir acompanhados por outros... é importante consolidar tudo o que a IA conseguiu trazer"). Optou-se por uma regra de mesclagem simples (primeiro arquivo, na ordem de upload, que produzir valor não vazio para cada campo vence) em vez de qualquer lógica de "melhor confiança entre arquivos", para manter o comportamento previsível e fácil de testar deterministicamente.
21. **Tipos documentais atribuídos por arquivo, não ao envio inteiro** — o modelo antigo tinha 1 `tipoDocumento` por Comprovante; como agora um envio pode ter vários arquivos de tipos diferentes (e um mesmo arquivo pode ser de mais de 1 tipo), o campo migrou para `arquivos[].tipos[]`. Isso também é o que possibilita restringir os tipos oferecidos por `tipoPlanoPagamento` no nível certo (por arquivo, na hora do upload).
22. **Edição do Resumo da Competência feita inline, sem reabrir o wizard** — pedido explícito do usuário, no meio da implementação desta rodada: *"Evite criar uma arquitetura excessivamente complexa... prefira a solução mais simples que preserve a experiência do usuário."* A ideia original do plano (parâmetros de rota `editarComprovanteId`/`focusBeneficiarioId` reabrindo o wizard em "modo edição") foi descartada em favor de editar campos diretamente dentro de `ConsolidadoCompetencia` (reaproveitando `CamposExtraidosForm` + `updateComprovantePagamento`, ambos já existentes), sem nenhum estado de rota novo.
23. **Correção de documento ilegível/correção solicitada a partir do Resumo abre `ServidorComprovanteDetail`, não o formulário inline** — durante o teste manual desta rodada, descobriu-se que o formulário de edição inline (decisão 22) não faz sentido para esses dois status: "ilegível" não é uma decisão a reverter, é uma substituição de arquivo, que já tinha um fluxo dedicado e testado. A função `corrigirEnvio()` decide entre os dois caminhos com base no status do comprovante (`statusExigeSubstituicao`), evitando duplicar a lógica de substituição de arquivo em dois lugares.
24. **`ComprovanteUploadBox` (single-file) mantido, não removido** — em vez de generalizar esse componente para suportar multi-arquivo, foi criado um componente novo (`ArquivosAnexadosUpload`) para o wizard de envio. `ComprovanteUploadBox` continua existindo porque o fluxo pós-submissão de substituição (`ServidorComprovanteDetail`, decisão de manter single-file na seção 3.17) ainda precisa dele — decisão de menor complexidade do que fazer 1 componente suportar 2 modos de uso muito diferentes.
25. **Elegibilidade bloqueia via ausência do botão, não via modal** (Etapa B, seção 3.18) — diferente da divergência de valor (que usa `DivergenciaAprovacaoModal` para permitir uma exceção justificada), a elegibilidade por tipo de assistência **não tem caminho de exceção**: o Pró-Saúde categoricamente não cobre odontológico, então não faz sentido oferecer um modal de "aprovar mesmo assim com justificativa". Os botões de aprovação simplesmente não existem nesse caso — mais simples e correto do que copiar o padrão do modal de divergência para um caso que não admite exceção.
26. **"Solicitar documento complementar" não muda `status`** — decisão explícita para diferenciar de "Solicitar correção" (que assume que o documento atual está errado e o tira da fila ativa). Documento complementar é um pedido adicional que roda em paralelo ao fluxo normal de aprovação — o comprovante continua "em_analise" (ou equivalente) enquanto se aguarda o anexo extra.
27. **Limpeza automática da solicitação complementar reaproveita o padrão de dispensa/conclusão** — em vez de inventar um mecanismo novo, `limparSolicitacaoComplementar` segue exatamente o mesmo padrão já estabelecido por `removerDispensaBeneficiario`/`invalidarConclusaoCompetencia`: qualquer novo documento persistido dispara a limpeza de estados que "não fazem mais sentido" para aquele beneficiário/competência.
28. **Tipo de plano simulável via `localStorage`, sem controle visível na UI** — pedido explícito do usuário por uma forma de testar o perfil empresarial "sem editar código". Em vez de criar uma tela/toggle permanente (que apareceria também em demonstrações para stakeholders, destoando do restante do fluxo "real"), a constante fixa virou uma leitura de `localStorage` (`getTipoPlanoPagamento`), seguindo exatamente o mesmo padrão já usado para `prosaude_role` (troca de perfil Analista/Gerência). Testável via console do navegador, invisível na UI normal. **(Superada pela decisão 31 — Etapa 2)** o toggle global deixou de fazer sentido quando a modalidade de plano passou a ser um atributo por beneficiário/grupo; o mecanismo de teste voltou a ser "editar o mock" (mesma convenção usada para os padrões de agrupamento), não mais um toggle de `localStorage`.
29. **Detecção automática de tipo documental pelo nome do arquivo** — pedido explícito do usuário para que nomear um arquivo como "fatura_tecnica" tivesse "o comportamento esperado", da mesma forma que já acontecia com "ilegivel". Estendida a convenção de nome de arquivo já existente (antes só para simular resultado de OCR) para também pré-marcar os checkboxes de tipo documental — `detectarTiposPeloNomeArquivo` só sugere tipos presentes em `tiposPermitidos`, então o resultado sempre respeita a restrição por plano vigente no momento (não é possível "forçar" fatura técnica nomeando o arquivo se o perfil ainda estiver em individual/familiar).
30. **(Etapa 1 — alinhamento de stakeholder) Retroativo deixa de exigir 2ª alçada obrigatória** — pedido explícito do stakeholder, após reunião de alinhamento de expectativas: "não deve mais existir a necessidade de segunda alçada, pode ser o Analista ou a Gerência." As decisões 7 e 8 (`retroativo_devolvido` e `retroativo_recusado` como status próprios, para diferenciar as etapas da dupla alçada) ficaram parcialmente obsoletas: `retroativo_recusado` continua em uso (agora a partir de `retroativo_aguardando_aprovacao`, qualquer papel), mas `retroativo_devolvido` e a distinção `retroativo_aguardando_analista`/`retroativo_aguardando_gerencia` passaram a ser **legado** — mantidos no union `StatusComprovante` só para não quebrar a exibição de registros antigos já persistidos em `localStorage` de sessões de teste anteriores. Novo status único `retroativo_aguardando_aprovacao` substitui os dois antigos em todo código novo; `proximoStatusAprovacao()` resolve direto para `retroativo_aprovado`, sem etapa intermediária. Analista e Gerência passam a ter exatamente as mesmas ações sobre retroativos (seções 4 e 5).
31. **(Etapa 2 — alinhamento de stakeholder) Modalidade de plano migra de constante global para atributo por beneficiário; associação passa a ser por beneficiário, não só por titular** — o usuário corrigiu explicitamente minha primeira leitura do pedido ("não basta bloquear um checkbox"): a seleção de beneficiários precisa se auto-organizar por operadora + modalidade, e quem está vinculado a uma associação precisa ser excluído do envio individual **sem bloquear o resto da família** — 3 padrões concretos foram exigidos e testados (titular normal + dependente em associação; titular em associação + dependentes normais; dependentes em operadoras diferentes entre si). Optou-se por um algoritmo de agrupamento genérico (`agruparBeneficiariosElegiveis`) em vez de casos especiais hardcoded, para que os 3 padrões (e qualquer combinação futura) funcionem pela mesma lógica, sem `if`s por cenário. Como o cenário de referência tem só 3 beneficiários fixos, 2 dos 3 padrões exigem editar `beneficiariosPagamento` temporariamente para demonstrar — mesma convenção de "editar o mock para testar" já usada no protótipo, documentada explicitamente na seção 3.19 em vez de deixada implícita.
32. **(Etapa 3 — alinhamento de stakeholder) Cobertura de beneficiários pertence ao documento/tipo, não ao arquivo inteiro** — antes de implementar, apresentei fluxogramas revisáveis (a pedido do próprio processo de planejamento em 2 etapas já estabelecido) com uma primeira modelagem `ArquivoAnexado.beneficiarioIds` (cobertura por arquivo inteiro). O usuário revisou os fluxogramas e apontou 8 ajustes de comunicação (UI responder "quais documentos preciso enviar" em vez de expor "modalidade"; checklist mostrar o motivo, não só um X; conceito de "conjunto documental"; diagrama faltando para IA e para o Resumo da Competência; texto de "cobertura automática" reformulado; exemplos visuais para boleto duplo e para recibos que não compartilham cobertura) **e 1 mudança real de arquitetura**: `Arquivo → Tipo documental → Beneficiários cobertos → Campos encontrados`, para que um mesmo PDF marcado como 2 tipos (ex: Boleto + Comprovante) possa ter coberturas diferentes por tipo, e para que a extração de campos por tipo (Etapa 4) já nasça apoiada na estrutura certa. Implementado como `DocumentoDetectado { tipo, beneficiarioIds? }` dentro de `ArquivoAnexado.documentos[]`, substituindo o `tipos: TipoDocumentoArquivo[]` anterior — mudança que se propagou a mais consumidores do que os 3 arquivos previstos no plano original, porque `tipos` era lido em vários componentes de exibição (seção 3.20). **Correção pós-implementação:** a primeira versão introduziu, por conta própria, uma regra não pedida — tratar Recibo/Demonstrativo como tipos obrigatoriamente individuais (`tiposDocumentoIndividual`), com seleção única e sem cobertura implícita quando havia mais de 1 beneficiário no envio. O usuário corrigiu: "Recibo e Demonstrativo não são obrigatoriamente individuais... conforme o conteúdo do documento" — removida a distinção especial; os 5 tipos documentais passaram a ter exatamente a mesma regra de cobertura (seleção múltipla, ausente = cobre todos). **2ª rodada de ajuste de UX (mesma etapa, antes do commit):** o usuário apontou que a tela ainda exigia "deduzir demais" — pediu (1) um bloco de orientação explícito com os documentos esperados por modalidade, antes da área de anexos; (2) cobertura por beneficiário começando **desmarcada** (não pré-selecionada) quando há mais de 1 beneficiário, com checkboxes reais em vez de chips e ação "Selecionar todos"; (3) aviso textual enquanto nada estiver marcado; (4) bloquear o avanço quando existir documento com cobertura não declarada, mesmo que a checklist geral já esteja satisfeita; (5) o painel de checklist padronizado nos dois estados (ícone + "Falta"/"Faltam" com inicial maiúscula + tipos unidos por "+"). Implementado como `coberturaInicial()` (retorna `[]` explícito em vez de `undefined` quando há >1 beneficiário) e `todosDocumentosComCoberturaDefinida()`, nova trava em paralelo a `todosContemplados()` — ver seção 3.20.
33. **(Etapa 4 — alinhamento de stakeholder) Situação não reembolsável vira alerta calculado, não campo; taxonomia de campos por tipo documental é literal, seguida à risca** — a lista de campos por tipo (Comprovante/Boleto/Recibo/Demonstrativo/Fatura Técnica) veio pronta e explícita do stakeholder na reunião original; implementada palavra por palavra, incluindo a consequência assumida de Recibo/Demonstrativo não extraírem `operadora` (documentada, não "corrigida" silenciosamente). Banco e Tipo de Assistência, que antes eram campos editáveis (`CampoExtraido['chave']`), viraram: Banco simplesmente removido (não tinha uso real além de exibição, confiança sempre "nenhuma" — pendência 8 antiga fica resolvida por eliminação do campo); Tipo de Assistência generalizado para `SituacaoNaoReembolsavel` (odontológico + multa + taxa administrativa + juros), calculado a partir do nome do arquivo, nunca mais editável manualmente pelo Servidor — decisão consciente: não faria sentido permitir que o próprio servidor "corrija" uma situação não reembolsável que a IA identificou, isso abriria uma brecha de contornar o bloqueio. O banner que antes só existia (mais detalhado) em `admin.comprovantes.tsx` foi consolidado em 1 único banner genérico dentro de `CamposExtraidosForm`, compartilhado pelos 3 perfis — evita 2 fontes de verdade para a mesma mensagem.
34. **(Etapa 5 — alinhamento de stakeholder) Divergência de valor ganha justificativa própria do Servidor, distinta da justificativa que o Analista/Gerência já escrevia ao aprovar com ressalva** — o pedido do stakeholder era só "exigir justificativa com no mínimo 3 palavras" para retroativo e divergência, mas ao implementar ficou claro que a divergência de valor **já tinha** uma justificativa no fluxo (a do `DivergenciaAprovacaoModal`, escrita pelo Analista/Gerência no momento de aprovar com ressalva — decisão 9). Reaproveitar esse mesmo campo para a nova exigência do Servidor misturaria autoria (quem escreveu o quê, e quando) em um único texto. Optou-se por manter os dois: a nova justificativa do Servidor (`Comprovante.justificativasDivergencia`, escrita no envio, bloqueia o "Confirmar" da conferência) e a justificativa já existente do Analista/Gerência (escrita na aprovação, continua no `DivergenciaAprovacaoModal`) — a primeira dá contexto para a segunda, mas não a substitui. Isso também resolveu, de forma direta, a pendência 10 antiga (seção 12): o campo `justificativaDivergencia` que já existia no tipo `Comprovante`, mas nunca era escrito por nenhum fluxo ativo, era exatamente o lugar certo para essa nova justificativa — só precisou ser generalizado para um array (`justificativasDivergencia`), para suportar mais de 1 beneficiário divergente no mesmo envio (fatura técnica).
35. **(Etapa 6 — alinhamento de stakeholder) Divergência de operadora resolvida por escolha binária, não por justificativa de texto; link do requerimento abre em nova aba** — diferente da divergência de valor (Etapa 5, que exige texto), o plano do stakeholder pedia só 2 ações para operadora divergente: abrir requerimento ou continuar mesmo assim. Não havia pedido explícito de justificativa escrita, então não foi adicionada uma — decisão de seguir a especificação literal em vez de generalizar por simetria com a Etapa 5. Quanto ao link do requerimento: como o wizard de envio de comprovante (`ConferenciaBeneficiarios`) só persiste dados na confirmação final, e o wizard de requerimento de mudança de plano é outro fluxo grande e independente (6 passos próprios), navegar `to="/servidor/requerimento/novo-plano"` na mesma aba perderia todo o progresso do envio em andamento — decisão consciente de abrir em nova aba (`target="_blank"`) em vez de tentar preservar estado entre 2 wizards não relacionados, o que exigiria uma complexidade de sincronização não pedida pelo stakeholder.
36. **(Etapa 7 — alinhamento de stakeholder, última etapa do plano) "Solicitar requerimento" sem ponte automática de volta; indicador de prazo é só informativo, não altera o gatilho de retroativo** — para "Solicitar requerimento", o padrão óbvio a seguir era o já existente de `solicitacaoComplementar` (Etapa B), incluindo a mesma limitação aceita então: sem uma integração real entre o Módulo de Pagamento e o módulo de Requerimentos, não há como detectar automaticamente que o Servidor abriu/concluiu o requerimento solicitado, então o pedido fica só registrado no histórico — mesma decisão de simplicidade já validada, reaplicada aqui em vez de inventar um mecanismo de sincronização novo. Para o indicador de prazo do relatório, a decisão explícita foi **não** tocar na regra existente de retroativo (`competencia !== competenciaAtual`): o stakeholder pediu "preparar modelo e indicadores" para um módulo futuro, não uma mudança na regra atual de quando um envio é tratado como retroativo — misturar os dois exigiria repensar toda a máquina de estados de retroativo (seção 3.12) por um requisito que ainda não foi pedido, então o indicador foi implementado como informação pura, isolada de qualquer lógica de status.
37. **(Ajuste pontual pré-commit da Etapa 7) Divergência cadastral pode corrigir o cadastro, mas só por escolha explícita da GERDAB; divergência documental nunca pode** — pedido direto do usuário revisando o comportamento da divergência de valor antes de fechar a Etapa 7: separar claramente a divergência **documental** (Boleto × Comprovante — 2 documentos do mesmo envio discordando entre si, nunca prova qual dos dois está certo, então só gera alerta) da divergência **cadastral** (documento × cadastro — aqui faz sentido perguntar "o cadastro está desatualizado?"). Decisão de design: a correção do cadastro nunca é automática nem inferida — exige a GERDAB escolher ativamente "Aprovar e atualizar valor cadastral" no modal, vendo lado a lado o valor cadastrado, o valor encontrado, a diferença e a justificativa que o próprio Servidor já tinha escrito no envio. Optou-se por **não** reaproveitar "aprovado com ressalva" para esse caminho — depois de corrigido, o cadastro passa a bater com o documento, então vira uma aprovação normal (`status: 'aprovado'`), não uma ressalva (que sugeriria que algo ainda está errado). Para persistir a correção, foi criado um mecanismo de overlay (`prosaude_valores_cadastrados_beneficiarios` + `getBeneficiariosPagamentoAtual()`) que segue exatamente o mesmo padrão já usado para comprovantes (`comprovantes` seed + localStorage, deduplicado) — decisão de reaproveitar uma convenção já validada em vez de inventar uma nova forma de "seed + override".
38. **(Ajuste pontual pós-Etapa 7) Elegibilidade avaliada por item financeiro, não pelo documento inteiro — booleano manual "documento misto" rejeitado explicitamente** — a partir de um exemplo real (boleto Hapvida com mensalidade e odontológico como linhas separadas do mesmo documento), o usuário apontou que a regra da Etapa 4 (seção 3.21/33) — 1 situação não reembolsável bloqueia o beneficiário inteiro — estava incorreta para documentos que combinam itens reembolsáveis e não reembolsáveis: a IA deveria "liberar o reembolso do valor do plano, mas não da taxa administrativa que está sendo apontada no arquivo", mantendo o bloqueio total só quando não sobra nenhum valor elegível. Antes de implementar, propus como caminho mais simples um booleano manual `documentoMisto` — o usuário rejeitou explicitamente: *"não quero utilizar um booleano manual... a regra correta é que a elegibilidade seja avaliada por item/valor identificado no documento, e não pelo documento inteiro."* Optou-se então por um novo tipo `ItemFinanceiro[]` gerado pelo mock por documento (não um flag), com elegibilidade e decomposição (`valorTotal`/`valorElegivel`/`valorNaoReembolsavel`) sempre recalculadas por item — mesmo espírito de "regra de negócio real, não atalho de mock" já seguido em outras decisões (ex: decisão 33, taxonomia literal por tipo documental). Ao aprovar o modelo, o usuário corrigiu um ponto específico da proposta: **não** redefinir silenciosamente o significado do campo `valor` existente (que continuaria bruto/total, não elegível) — `valorTotal`, `valorElegivel` e `valorNaoReembolsavel` deveriam ser consultáveis separadamente, e a divergência cadastral deveria comparar `valorElegivel` (não o bruto) com `valorCadastrado`. Decisão de manter a convenção de nome de arquivo já validada (`_misto` como sufixo, preservando o comportamento 100%-bloqueio já testado quando ausente) em vez de criar um novo mecanismo de mock — ver seção 3.26.
40. **(Ata 22/09/2026 — Ressarcimento Retroativo e Evoluções, detalhado em `MODULO_RELATORIOS.md`
    seções 3.20-3.30) O retroativo leve deste módulo (decisões 7, 8, 30 acima) foi congelado como
    referência histórica, não descontinuado** — pedido explícito do usuário para não perder
    rastreabilidade de registros/status já existentes ("não exclua dados nem status legados").
    Só 3 pontos deste módulo foram tocados por aquela rodada: (a) o dropdown de competência em
    `servidor.pagamentos.enviar.tsx` parou de oferecer escolha livre de competências fechadas —
    única porta de entrada nova para competências passadas passou a ser o Ressarcimento
    Retroativo; um envio ordinário feito a partir do 3º dia útil do mês seguinte à competência
    aberta passou a ser gravado diretamente no ciclo seguinte (`getCicloDeDestino`,
    `dias-uteis.ts`), com aviso explícito ao servidor antes de confirmar; (b) o Fechamento de
    Pagamento (`fechamento-pagamento.ts`) passou a consultar primeiro o resultado do módulo novo
    antes da lógica de `Comprovante` já documentada aqui (seção 6, "Retroativos"), sem mudar essa
    lógica; o botão manual "Fechar competência" foi removido, substituído por um status
    automático derivado de data (2º/3º dia útil); (c) o card "Retroativos pendentes" do dashboard
    (decisão/seção 5.4) passou a contar a fila do módulo novo. Nenhuma das 39 decisões acima foi
    revertida ou invalidada por essa integração — este módulo continua a fonte de verdade de tudo
    que documenta.
41. **(Correção de bug + ajuste de regra) `arquivo.documentos` sem guarda derrubava a tela inteira em comprovantes antigos; status legados "aguardando" tratados incorretamente como somente-histórico** — o usuário reportou, com prints, dois erros: tela em branco ("Cannot read properties of undefined (reading 'filter')") ao abrir um retroativo antigo no Admin, e o mesmo erro no Resumo da Competência. Reproduzido de forma determinística injetando no `localStorage` um `Comprovante` no formato anterior à renomeação `tipos`→`documentos` (Etapa 3): `arquivo.documentos` ficava `undefined`, e várias funções (`getItensFinanceiros`, `tiposDoArquivo`, `getCoberturaDocumental`, `getDivergenciaBoletoComprovante`, `processarNovoArquivo`/`confirmarReenvio`) acessavam `.filter()`/`.map()`/`.find()` sem checar — corrigido com `?? []` em cada ponto de leitura (seção 12, item 18). Na mesma rodada, o usuário apontou que um registro retroativo seu, preso no status legado `retroativo_aguardando_gerencia`, estava incorretamente bloqueado como "somente consulta" — segundo a regra de aprovação única (decisão 30), esse status é **a mesma pendência** que `retroativo_aguardando_aprovacao`, só com o nome anterior à Etapa 1, então deveria continuar acionável por qualquer um dos dois papéis, não congelado como histórico. Corrigido: `retroativo_aguardando_analista`/`retroativo_aguardando_gerencia` entraram em `statusComAcaoDisponivel`, `proximoStatusAprovacao()` e a lógica de recusa (`statusRecusa`) — resolvem exatamente como `retroativo_aguardando_aprovacao`; o rótulo dos 2 status foi unificado para "Retroativo — Aguardando Aprovação" (sem "(legado)"), e a mensagem "Registro legado (2ª alçada) — somente consulta" foi removida. **`retroativo_devolvido` foi deliberadamente excluído** dessa mudança e continua somente leitura — representa uma decisão já tomada (Gerência devolveu ao Analista sob a antiga 2ª alçada), não uma pendência equivalente à aprovação única; o próprio usuário reafirmou esse status como somente-consulta ao descrever a regra.

---

## 14. Próximos Passos Recomendados

### Concluído — as 7 etapas do alinhamento de stakeholder (ver decisões 30-36, seção 13)

Etapas 1 (retroativo com aprovação única), 2 (seleção de beneficiários por grupo), 3 (documentos obrigatórios + cobertura por beneficiário), 4 (taxonomia de campos + situações não reembolsáveis), 5 (justificativas obrigatórias), 6 (operadora divergente do cadastro) e 7 (solicitar requerimento + indicador de prazo) estão implementadas, testadas e commitadas (junto dos 2 ajustes pontuais pré-commit, commit `2d1316f`). **O plano completo de 7 etapas do alinhamento de stakeholder está finalizado** — nenhuma etapa nova está aprovada além destas; próximos incrementos exigiriam um novo ciclo de alinhamento com o stakeholder. Um ajuste pontual adicional, pós-Etapa 7, foi implementado e testado depois disso: elegibilidade por item financeiro (seção 3.26, decisão 38) — aguardando autorização de commit.

### Prioridade alta — requisito de produto (não é só limpeza de protótipo)

1. **Substituir os mecanismos de teste (`localStorage` + nome de arquivo) pela integração real com o cadastro** (pendência 13, seção 12): o tipo de plano do usuário (empresarial x individual/familiar) deve ser lido do cadastro real (`prosaude_titular_cadastro.plano.empresarial`, já capturado no Primeiro Acesso — `docs/PORTAL_SERVIDOR_NAVEGACAO_E_CADASTRO.md`, seção 3), nunca de um toggle manual; e o reconhecimento do tipo documental de um arquivo deve vir de OCR/IA real analisando o **conteúdo**, nunca do nome do arquivo escolhido pelo usuário. Isso é uma diferença de comportamento entre protótipo e sistema real que deve ficar clara para quem for escrever a história de usuário de produção — o usuário final **nunca deve ver ou controlar** essa distinção; ela deve ser 100% determinada pelo backend a partir do cadastro dele. **Nota:** a Etapa 2 do plano acima resolve isso parcialmente, ao mover a modalidade de plano do toggle global para o beneficiário/grupo — mas ainda como dado mock em `mock-data.ts`, não como integração real com o cadastro.

### Demais passos, da menor para a maior complexidade/risco

2. **Commitar a Etapa 7 deste documento** (ver seção 11 — "Ainda não commitado") — último commit do plano de 7 etapas. Aguardando autorização explícita do usuário, conforme processo já estabelecido.
3. **Decidir e resolver as pendências 1 e 9 da seção 12** (campo `cpf` ausente no mock de OCR; status legados `processando`/`revisao`) — são limpezas de baixo risco que não mudam comportamento visível. (Pendência 10 — `justificativaDivergencia` não utilizado — já foi resolvida na Etapa 5, seção 12.)
4. **Estender "competência incompleta" para competências retroativas** (pendência 3) — hoje só cobre `competenciaAtual`; se o negócio precisar do mesmo alerta para os meses fechados, generalizar `getBeneficiariosFaltantes` para aceitar uma lista de competências e agregar o resultado na UI.
5. **Resolver o deep-link de abas** (pendência 4) — adicionar um `search: { tab: string }` na rota `/admin/comprovantes` e fazer o card do dashboard linkar diretamente para a aba "Retroativos".
6. **Reavaliar a regra de auto-confirmação em `ConferenciaBeneficiarios`** (pendência 8) — hoje o campo `banco` sempre bloqueia a auto-confirmação por vir com confiança "nenhuma"; decidir se isso é intencional (documentar explicitamente) ou se a regra deveria considerar só um subconjunto de campos "críticos" (ex: nome, valor, pagador) para a auto-confirmação.
7. **Implementar validação de teto de R$ 4.000,00** (pendência 5) — hoje é só texto informativo; se o negócio precisar de bloqueio real, definir onde: no Resumo da Competência (soft warning) ou na aprovação do Analista/Gerência (hard block).
8. **Adicionar testes automatizados** (pendência 11) — pelo menos para as funções puras de `comprovante-status.ts` e `competencias-pendentes.ts`, que concentram a lógica de negócio mais sensível a regressão.
9. **Revisitar `arquivoPorBeneficiario`** (pendência 2) apenas se surgir um requisito real de rastrear múltiplos arquivos por beneficiário dentro do mesmo registro de fatura técnica — não antecipar essa complexidade sem necessidade concreta.
10. ~~Escrever a história de usuário formal para qualquer nova etapa (ex: "Fase 3 — Relatórios e
    integrações"...)~~ **Parcialmente feito:** a ata de 22/09/2026 (Ressarcimento Retroativo e
    Evoluções) cobriu boa parte dessa "Fase 3", documentada em `MODULO_RELATORIOS.md`
    (seções 3.20-3.30) e resumida aqui na decisão 40 (seção 13). Impactos nas HUs deste módulo:
    a HU de "envio de comprovante retroativo pelo Portal" deve ser lida como **superada** pela HU
    do Ressarcimento Retroativo (novo módulo) — a antiga continua descrevendo corretamente os
    registros já existentes (legado), mas não é mais o fluxo de entrada para casos novos. Nenhuma
    outra HU deste documento muda de comportamento.

---

## 15. Fase 1 — Decisões da reunião de 24/11/2026 (homologação com a GERDAB)

Origem: ata da reunião de apresentação do ambiente de homologação (24/11/2026) e pedido de atualização do protótipo (`prompt_claude_code_prototipo.md`, Fase 1). Plano aprovado pelo usuário em 01/12/2026, com os ajustes registrados em 15.0. **A ata prevalece sobre as regras anteriores listadas em 15.12.**

### 15.0 Regra geral de perfis (substitui "ações idênticas")
- A Gerência mantém **todas** as ações do Analista em todos os fluxos (comprovantes, Ressarcimento de meses anteriores, planilhas, requerimentos).
- Ações **exclusivas da Gerência**, sempre com justificativa (mínimo 3 palavras) e registro de nome, matrícula, data/hora: **Aprovar por exceção**, **Aprovar e atualizar valor cadastral**, **Corrigir valores extraídos**. Para o Analista, as duas últimas aparecem desabilitadas com "Disponível apenas para a Gerência"; "Aprovar por exceção" não aparece.
- Quando a Gerência usa "Aprovar" ou "Aprovar com ressalva" num caso sem bloqueio, o status é o comum ("Aprovado"/"Aprovado com ressalva") e o registro vai para o Fechamento normal. **Só "Aprovar por exceção" gera "Aprovado pelo gerente"**.
- Valor Pago e Valor Devido do Ressarcimento de meses anteriores continuam com Analista **e** Gerência, como antes.
- Matrícula do gerente de referência (dado demonstrativo): `gerenteMatriculaReferencia = "70010"` (`mock-data.ts`).

### 15.1 Mudança de plano — situação e opções do dependente (`servidor.requerimento.novo-plano.tsx`, reaproveitado pela Associação)
- "Situação Atual" passou a mostrar os dados do **próprio** dependente: plano, operadora, valor individual e se está no mesmo plano do titular ou em plano diferente (antes mostrava operadora/modalidade/vigência do titular).
- Novo campo opcional `Dependente.operadora`: ausente = dependente no plano do titular. "Plano diferente" só quando há operadora própria distinta (a comparação anterior pelo texto do plano marcava "Bradesco (grupo familiar)" como diferente — corrigido).
- Textos: "Passar para o novo plano do titular", "Passar para outro plano (diferente do titular)", "Excluir dependente do benefício", "Motivo da exclusão", "Data da exclusão". Valores técnicos (`manter`, `migrar_titular`, `migrar_outro`, `remover`) inalterados.
- Os campos de "Passar para outro plano" (operadora, administradora, modalidade, Empresarial, valor, vigência) e de "Excluir" (motivo, data) já existiam.

### 15.2 Checklist de aprovação da Mudança de Plano (`admin.requerimentos.tsx`)
- `CHECKLIST_MUDANCA_PLANO` + `checklistPorTipo()` (`mock-data.ts`): Plano anterior informado; Novo contrato ou proposta anexado; Declaração anexada; Vigência informada; Dados dos dependentes conferidos.
- Removidos "Processo SEI do auxílio reaberto" (consequência da aprovação) e "Vigência dentro da competência" (sem base). "Período de carência" não existia no código.

### 15.3 Comprovante de pagamento incompleto
- `CAMPOS_OBRIGATORIOS_COMPROVANTE = pagador, valor, dataPagamento` (`comprovante-status.ts`). Quando o envio do beneficiário tem Comprovante de Pagamento, esses campos ficam **somente leitura** para o Servidor (`CamposExtraidosForm`, prop `camposBloqueados`) na conferência, no reenvio (`ServidorComprovanteDetail`) e na edição do Resumo (`ConsolidadoCompetencia`). Envios só de Recibo/Demonstrativo continuam editáveis.
- `getComprovanteIncompleto()` lê **só** os arquivos marcados como Comprovante de Pagamento (o valor do Boleto não supre o comprovante). Se faltar algum dos 3 dados: aviso "Comprovante incompleto: não foi possível identificar …", orientação "Envie o comprovante completo, de preferência em PDF. Não envie print parcial do extrato.", "Confirmar" bloqueado e ação "Substituir comprovante".
- Mock: `incompleto` no nome do arquivo agora também esvazia `dataPagamento`.

### 15.4 Titularidade do comprovante
- `pagadorEhTerceiro()` (`comprovante-status.ts`): pagador do comprovante ≠ titular do grupo familiar. O badge mudou de "Divergente" para **"Em nome de terceiro"**.
- Servidor: bloqueio "Comprovante em nome de terceiro não é aceito" + substituir; nota de que o boleto pode estar em nome de terceiros (empresa, cônjuge titular do plano) — a regra vale só para o comprovante de pagamento.
- GERDAB (`admin.comprovantes.tsx`): banner; "Aprovar" e "Aprovar com ressalva" **desabilitados** para os dois perfis; continuam Recusar, Solicitar correção, Solicitar documento complementar e Solicitar requerimento; a Gerência tem também "Aprovar por exceção".
- Premissa: "em nome do servidor" = titular do grupo familiar (pensionista: a própria titular).

### 15.5 Alteração manual de valores só na Gerência
- `DivergenciaAprovacaoModal`: "Aprovar e atualizar valor cadastral" exige justificativa própria da Gerência; registra `valor_cadastral_atualizado` com `aprovadoPor`, `matricula`, data/hora, `valorAnterior`, `valorNovo`, `comentario` (justificativa da Gerência) e a justificativa do servidor em `motivo`. Analista: botão desabilitado + "Disponível apenas para a Gerência".
- `atualizarValorCadastradoBeneficiario()` passou a recusar (retorna `false`) fora do perfil Gerência.
- Nova ação **"Corrigir valores extraídos"**: formulário editável com justificativa; grava `campos_corrigidos_gerdab` com `camposAlterados` (antes/depois por campo), nome, matrícula, data/hora. Não muda o status.

### 15.6 Aprovação por exceção pela Gerência
- **Comprovantes:** status novo `aprovado_pelo_gerente` ("Aprovado pelo Gerente", badge próprio azul). Disponível para a Gerência em `em_analise` (inclusive bloqueados por não elegível ou terceiro), retroativos legados pendentes, `correcao_solicitada`, `recusado` e `retroativo_recusado` (aba Histórico). Grava `aprovado_por_excecao` com `aprovadoPor`, `matricula`, data/hora, `comentario` e `statusAnterior`. `recomputeStatusGeral` resume como "Aprovado pelo gerente" quando há exceção e nada pendente.
- **Ressarcimento de meses anteriores:** decisão nova `AprovacaoExcecaoGerencia` (`dominio: "excecao_gerencia"`, `prosaude-storage.ts`) via `aprovarPorExcecaoRetroativo()` (`ressarcimento-retroativo.ts`) — vale para as duas origens, em análise, não autorizada ou não habilitada, ignorando as pendências de apuração; registra justificativa, nome, matrícula, data/hora e estado anterior. Estado `aprovado_pelo_gerente` / status "Aprovado pelo gerente". Fica fora da consolidação normal (`estaAutorizada` = false).
- Servidor vê "Aprovado pelo Gerente" no detalhe e recebe notificação de aprovação. Dashboard: conta como "Validados". Relatório de Suspensões: tratado como regularizado (não sugere suspensão).

### 15.7 Relatórios de pagamentos aprovados pela Gerência
- Fechamento (`fechamento-pagamento.ts`): classificação nova `aprovado_gerencia` com `excecaoGerencia` (gerente, matrícula, data, justificativa, situação anterior). Fica **fora** de Adimplentes/Inadimplentes, do "Valor a pagar" e do relatório oficial ao NURFI (`getRegistrosAptosParaNurfi`).
- `admin.relatorios.pagamentos.tsx`: card e aba "Aprovado pelo gerente", com total e exportação própria (`ExportarRelatorio`, sem motor novo). Visível e exportável para Analista e Gerência.
- `admin.relatorios.retroativos.tsx`: seção "Aprovado pelo gerente (relatório separado)" com `getRetroativosAprovadosPorExcecao()` e exportação própria.
- Pendente: emissão oficial versionada desse relatório (entra quando a Fase 3/HU03 precisar).

### 15.8 Planilha da associação — ativos e inativos (`admin.planilhas.$id.tsx`)
- Coluna "Situação do titular (cadastro)" (Ativo / Inativo / Não identificado) via `getClassificacaoAtivoInativoPorCpf` e filtro Todos/Ativos/Inativos. Também foi alinhada a coluna "Observações" do modelo (célula vazia — o registro normalizado não guarda o texto livre).

### 15.9 Exceções de boleto na análise da IA
- Catálogo único `EXCECOES_NAO_REEMBOLSAVEIS` (`mock-data.ts`): rótulo, palavras-chave do mock e valor ilustrativo. Novas: IOF (`iof`), desconto per capita (`per_capita`), taxa de R$ 5,00 embutida no valor do titular (`taxa5`), taxa associativa embutida no boleto (`taxa_associativa`). `situacaoNaoReembolsavelLabels`, `valorMockItemNaoReembolsavel` e as palavras-chave de `ocr-mock.ts` derivam dele. Para ampliar (pauta completa da GERDAB), basta acrescentar uma entrada.

### 15.10 Mensagens ao servidor
- `ArquivosAnexadosUpload`: orientação neutra (sem caixa alta/vermelho) — o boleto mostra o valor cobrado; o comprovante mostra quem pagou e quando; comprovante em nome do titular, completo, de preferência em PDF; boleto pode estar em nome de terceiros. Card "Enviar comprovante" ajustado. Não havia no protótipo aviso de boleto em caixa alta/vermelho.

### 15.11 Comportamentos validados na reunião
- **Planilha da associação:** "Com atenção" segue para a GERDAB (Analista ou Gerência seleciona/decide); só "Não elegível" bloqueia o envio (`associacao.upload.tsx`, `linhaPodeSerConsiderada()` em `planilhas-associacao.ts`, usado também na confirmação da análise e no Fechamento).
- **Leitura da IA em segundo plano:** o wizard de envio termina em "Comprovante enviado" (status `em_leitura_ia`, rótulo "Em Análise"). Sem processo em background: `resolverLeiturasConcluidas()` (`prosaude-storage.ts`, chamado em `getComprovantesUnificados`) passa a `aguardando_conferencia` após `leituraConcluiEm` (20 s, `DURACAO_LEITURA_IA_MS`, simulação) ou a `ilegivel`. Aviso no sino (recalculado ao abrir) e banner em Pagamentos, com link para `/servidor/pagamentos/conferir/$id` (rota nova, reaproveita `ConferenciaBeneficiarios`). Ao confirmar, vira `em_analise` (ou `retroativo_aguardando_aprovacao` no legado) e registra `conferencia_confirmada`. "Substituir comprovante" descarta o envio não conferido (`removerComprovanteAguardandoConferencia`) e reabre o envio. Enquanto não conferido, não aparece na fila da GERDAB e conta como "Requer análise" no Fechamento. O e-mail do aviso é **simulado**; o envio real e a régua "Conferência pendente" entram nas Fases 3/4 (HU02 precisa incluir esse tipo de pendência). `extrairGruposDoEnvio()` (`leitura-ia.ts`) concentra a extração antes feita na tela "lendo". O componente `LendoComprovante` deixou de ser usado pelo wizard.

### 15.11-A Correção (01/12/2026) — Fechamento usa o valor elegível
- **Base:** HU001 do Módulo de Pagamento (OS0122, WO195010), seção "Resumo Consolidado da Competência" (2.2.8): o valor elegível (soma dos itens reembolsáveis) é o "valor que efetivamente entra no total do grupo familiar"; bruto e não reembolsável ficam visíveis só como informação ("Bruto {valor total} · Não reembolsável {valor}"). A RN014 da mesma HU compara o **valor elegível**, e não o bruto do documento, com o valor cadastrado; a RN036 exige que a decomposição (total, elegível, não reembolsável) fique visível. O Fechamento usava o bruto, em desacordo com a HU — corrigido.
- No Fechamento de Pagamento, o valor de cada integrante (e portanto o total do grupo familiar e o valor a ressarcir) passou a ser o **valor elegível**. Ex.: boleto de R$ 423,20 com IOF de R$ 3,20 entra como R$ 420,00 (conferido no navegador em Agosto/2026: grupo R$ 730,00, a ressarcir R$ 657,00).
- `valorDoIntegrante()` (`fechamento-pagamento.ts`) usa `getItensFinanceiros`/`getDecomposicaoValor`; sem itens identificados, mantém o campo `valor` extraído. `IntegranteGrupoFechamento` ganhou `valorBruto` e `valorNaoReembolsavel`, só informativos, exibidos no detalhe "Composição do Grupo Familiar" (mesmo padrão do Resumo da Competência).

### 15.11-B Massa de demonstração da Fase 1 (para apresentação à GERDAB)
Dados de teste da Fase 1 removidos; os registros de exemplo voltaram ao estado original (comprovantes de julho em análise, apuração de Fernanda Lima e decisão de Maria Oliveira). Massa nova, identificada e idempotente, no padrão de `massa-demonstracao-complementares.ts` (ids `demo-f1-`, arquivos `_demo`, marcador de versão):
| Cenário | Onde ver | Origem |
|---|---|---|
| Comprovante em nome de terceiro "Aprovado pelo gerente" (Carlos, Out/2026) | Comprovantes → Histórico; Fechamento `?competencia=2026-10&aba=aprovado_gerencia` | `massa-demonstracao-fase1.ts` |
| Boleto com IOF + comprovante, em análise (Marina, Nov/2026) | Comprovantes → fila | `massa-demonstracao-fase1.ts` |
| Envio "Aguardando sua conferência" (Carlos, Nov/2026) | Portal do Servidor → Pagamentos (banner e sino) | `massa-demonstracao-fase1.ts` |
| Competência de ressarcimento "Aprovado pelo gerente" (Lúcia Ferraz — fictícia, Fev/2026) | Ressarcimento → fila; relatório de meses anteriores | `massa-demonstracao.ts` (v6) |
| Linha "Com atenção" em planilha em análise (Assetran, competência anterior) | Comprovantes → Planilhas | `planilhas-associacao.ts` (v5) |
- A semeadura roda no Dashboard, em Comprovantes, no Fechamento e em Pagamentos do servidor (`garantirMassaDemonstracaoFase1`). Mudar `VERSAO_MASSA` (6) e `VERSAO_MASSA_PLANILHAS` (5) reinicia essas massas em navegadores já usados.
- Correção junto: desde a Fase 1, `getRegistrosValidosExemplo` passou a incluir linhas "Com atenção" — as planilhas de exemplo já concluídas/recusadas agora usam só registros válidos; só a planilha em análise da competência anterior traz a linha "Com atenção".

### 15.12 Regras anteriores substituídas
| Item | Regra anterior | Onde estava |
|---|---|---|
| 15.3 | Todo campo extraído pode ser editado à mão pelo servidor | RN012 (HU Módulo de Pagamento), §3.6 |
| 15.4 | Pagador ≠ titular só gera alerta, nunca bloqueia | RN013, §3.21 |
| 15.0/15.5/15.6 | Analista e Gerência com ações idênticas | §4–5, decisão 30, permissão 31 |
| 15.11 | Envio da planilha só com 100% dos registros válidos | RN002/RF008 da HU01 Associações (OS0130) |
| 15.11 | Conferência síncrona antes de persistir o envio | §3.1 |

### 15.13 Como testar (resumo)
- **Servidor:** Enviar comprovante com `boleto_x.pdf` + `comprovante_x.pdf` → "Em análise" → ~20 s → sino/banner → Conferir → Confirmar envio. Repetir com `comprovante_pagador_divergente.pdf` (terceiro) e `comprovante_incompleto.pdf` (incompleto): bloqueio, campos travados, "Substituir comprovante". Boleto com `iof_misto`, `per_capita_misto`, `taxa5_misto`, `taxa_associativa_misto`: banner dos itens desconsiderados.
- **Analista:** comprovante de terceiro com Aprovar/Ressalva desabilitados; "Corrigir valores extraídos" e "Aprovar e atualizar valor cadastral" desabilitados; checklist novo de Mudança de Plano; planilha com linhas "Atenção" selecionáveis e filtro Ativo/Inativo; aba/seção "Aprovado pelo gerente" visível e exportável.
- **Gerência:** "Aprovar por exceção" (em análise, recusado, correção solicitada) → badge "Aprovado pelo Gerente" e histórico com matrícula; Fechamento: registro só na aba "Aprovado pelo gerente"; aprovação comum → "Aprovado" em Adimplentes; "Aprovar e atualizar valor cadastral" e "Corrigir valores extraídos" com justificativa; Ressarcimento: exceção em "Não autorizada/Não habilitada" e autorização normal após registrar Valor Pago/Devido.
- **Associação:** planilha com "Não elegível" bloqueada; sem "Não elegível" (só "Atenção") é enviada.

---

## 16. Fase 2 — Propostas em avaliação pela GERDAB (selo "Proposta em avaliação – GERDAB")

Origem: Fase 2 do pedido de atualização do protótipo (reunião de 24/11/2026). Plano aprovado em 01/12/2026. **São propostas, não regras aprovadas:** aparecem sempre com o selo "Proposta em avaliação – GERDAB" (e "Simulação" ou "Dados demonstrativos" quando cabe) e podem ser retiradas. Nada aqui altera a RN014: a divergência cadastral continua exigindo justificativa de no mínimo 3 palavras.

### 16.0 Liga/desliga
- `src/lib/propostas-gerdab.ts` → `PROPOSTAS_EM_AVALIACAO = { leituraContratoIA, confiancaLeituraGerdab }`. Trocar para `false` desliga a proposta inteira e as telas voltam ao comportamento da Fase 1.
- Selo: `src/components/SeloPropostaGerdab.tsx` (mesmo visual do selo "Dados demonstrativos" do Dashboard).
- Pontos de uso de `leituraContratoIA`: `ContratoLeituraIA` (primeiro acesso, inclusão de dependente, mudança de plano — servidor e associação), `LeituraContratoResumo` (`admin.requerimentos.tsx`, `AnaliseRequerimentoAssociacaoModal`), badge em `CamposExtraidosForm`. Ponto de uso de `confiancaLeituraGerdab`: `ResumoConfiancaLeitura` (`admin.comprovantes.tsx`).

### 16.1 Leitura do contrato do plano por IA no cadastro
- `src/lib/leitura-contrato-ia.ts` — simulação determinística por nome de arquivo. Caso demonstrado: o servidor informa o valor total do contrato com itens não cobertos embutidos; a IA identifica um valor coberto menor. Total = valor digitado; itens desconsiderados = palavras-chave do catálogo `EXCECOES_NAO_REEMBOLSAVEIS` (odontológico, taxas, multa, juros, IOF, desconto per capita); valor identificado = total − itens. Sem palavra-chave, identificado = digitado e não há alerta.
- `src/components/ContratoLeituraIA.tsx` substitui o `UploadBox` decorativo **só nos campos de contrato**: seleção de arquivo, valor informado × identificado, itens desconsiderados, alerta "Valor identificado difere do informado", texto "Estimativa a partir do contrato. O reembolso considera o boleto mensal." Nada é preenchido; nada é bloqueado.
- Onde: `primeiro-acesso.tsx` (Valor Titular), `IncluirDependenteForm.tsx` (plano diferente — valor do dependente; servidor e associação), `servidor.requerimento.novo-plano.tsx` (novo plano do titular e dependentes em "Passar para outro plano"; reaproveitado pela associação).
- **GERDAB:** `LeituraContratoResumo` mostra a mesma comparação no Visualizar e no Aprovar de `admin.requerimentos.tsx` (seeds REQ-2026-0051, -0047, -0046 com leituras demonstrativas) e na análise dos requerimentos da associação (`RequerimentoAssociacao.leiturasContrato`, gravado por `criarRequerimentoAssociacao`). Não interfere no checklist nem na aprovação. Requerimentos do Portal do Servidor não chegam à fila no protótipo (rascunho), por isso a comparação lá vale só para seeds e associação.

### 16.2 Estimativa do contrato × boleto no comprovante
- `BeneficiarioPagamento.valorContratoEstimado` (dado demonstrativo; Carlos R$ 420,00, Marina R$ 300,00). `contratoDivergeDoBoleto()` (`comprovante-status.ts`) compara com o **valor elegível**, como a RN014.
- `CamposExtraidosForm` (prop `valorEstimadoContrato`): badge informativo "Difere da estimativa do contrato" no campo Valor + linha "Estimativa do contrato: R$ X · valor elegível: R$ Y. Só informativo." Não exige justificativa, não muda o cadastro, não afeta confirmação nem auto-confirmação. Convive com "Valor difere do cadastro" (os dois podem aparecer).
- Onde: conferência do servidor (`ConferenciaBeneficiarios`, inclusive `/servidor/pagamentos/conferir/$id`), `ServidorComprovanteDetail`, `ConsolidadoCompetencia`, `admin.comprovantes.tsx`.

### 16.3 Grau de confiança da leitura para a GERDAB
- `ResumoConfiancaLeitura` no topo de cada beneficiário em `admin.comprovantes.tsx`: "Confiança da leitura: X%" (selo "Dados demonstrativos"), contagem por nível, "Conferir primeiro" (campos de confiança média, não identificados ou preenchidos à mão) e a legenda "O percentual é apoio à conferência e não decide nada. A decisão é sempre do Analista ou da Gerência."
- Cálculo (proposta, ajustável em `PESOS_CONFIANCA_LEITURA`): alta 100, média 50, não identificado 0, preenchido à mão 0; percentual = média dos pesos dos campos do beneficiário (ex.: 5 alta + 2 média = 86%).
- Indicadores por campo mantidos; rótulo corrigido para "Confiança média" (valor técnico `media` inalterado).

### 16.4 Massa de demonstração
- `massa-demonstracao-fase1.ts` v2: o comprovante do cenário IOF passou a `comprovante_novembro_marina_iof_misto_demo.pdf` (valor pago = boleto, R$ 313,20), eliminando o "Valor diverge do boleto anexado" que confundia a demonstração; migração só se o registro v1 estiver intacto. O mesmo cenário demonstra o badge "Difere da estimativa do contrato" (Marina: elegível R$ 310,00 × estimativa R$ 300,00) e o resumo de confiança (86%).

### 16.5 Como testar
- **Servidor/Associação:** inclusão de dependente com plano diferente, primeiro acesso ou mudança de plano → digitar o valor e anexar `contrato_odontologico.pdf` (total = digitado, odontológico R$ 46,33 desconsiderado, coberto menor, alerta, selos, sem bloqueio); `contrato.pdf` → identificado igual, sem alerta.
- **GERDAB — Requerimentos:** REQ-2026-0051 (odontológico, difere), REQ-2026-0047 (igual), REQ-2026-0046 (taxa administrativa, difere), no Visualizar e no Aprovar.
- **GERDAB — Comprovantes:** cenário IOF da Marina (Nov/2026): resumo 86% e badge "Difere da estimativa do contrato"; envio do Carlos com `divergente` no nome: "Valor difere do cadastro" (justificativa pela RN014) e, se o elegível diferir de R$ 420,00, também o badge da estimativa.
- **Desligar:** `PROPOSTAS_EM_AVALIACAO` com `false` → telas como na Fase 1.

## 17. Fase 3 — emissão oficial de "Aprovado pelo gerente" e envio por e-mail

- A aba "Aprovado pelo gerente" do Fechamento e a seção equivalente do ressarcimento de meses anteriores passaram a ter **emissão oficial**: "Emitir relatório" (Analista e Gerência), snapshot imutável (número, data/hora, responsável), numeração própria por competência (pagamento) e por ciclo (ressarcimento), separada do Fechamento normal, sem duplicidade de registros, "Emissões anteriores" e "Enviar por e-mail" a partir do snapshot. Isso resolve a pendência registrada em 15.7. Detalhes do envio por e-mail (HU01): `docs/MODULO_RELATORIOS.md`, seção 3.36.

## 18. Fase 4 — HU02: cobrança por e-mail das pendências comprobatórias

- As pendências do Módulo de Pagamento entram na cobrança por e-mail ao servidor, sem mudar seus status, prazos ou fluxos (RN006): comprovante mensal não enviado, competência incompleta, correção solicitada, documento complementar e **conferência pendente após a leitura da IA**.
- **Conferência pendente** (definição da usuária, 02/12/2026):
  - prazo: 2º dia útil do mês seguinte à competência, o mesmo do indicador de prazo do relatório mensal;
  - régua normal a partir do fim da leitura;
  - encerra na confirmação da conferência;
  - a substituição do comprovante encerra a pendência e abre outra quando a nova leitura terminar.
- Integrantes com comprovação coletiva pela associação não recebem cobrança de comprovante individual (RN004).
- A fila de Comprovantes mostra a última notificação e a quantidade de avisos de cada comprovante cobrado.
- O titular do cenário (Carlos Eduardo Ramos) tem ficha na GERDAB (`/admin/servidores/50001`, matrícula fictícia), com as pendências cobráveis e o botão "Enviar cobrança por e-mail". A cobrança manual registra "Manual" no histórico da pendência.
- Detalhes, régua, simulação e divergências com a HU02: `docs/MODULO_RELATORIOS.md`, seção 3.37.

---

*Fim do documento.*

> **Nota de escopo:** mudanças de navegação do Portal do Servidor, Primeiro Acesso e Requerimento de Mudança de Plano (fora do Módulo de Pagamento) estão documentadas separadamente em `docs/PORTAL_SERVIDOR_NAVEGACAO_E_CADASTRO.md`.
