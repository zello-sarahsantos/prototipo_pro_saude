# Atualização do protótipo Pró-Saúde — decisões da reunião de 24/11/2026 + nova demanda de Comunicação e Formalização

## Contexto

Em 24/11/2026 houve a reunião de apresentação do ambiente de homologação com a GERDAB. A ata registrou alterações decididas e propostas que ainda dependem de aprovação. Além disso, foi aberta uma nova demanda (Escopo + HU01, HU02 e HU03) para envio de relatórios por e-mail, notificações por e-mail de pendências comprobatórias e despachos com documentos-modelo.

Quero que você atualize o protótipo para refletir tudo isso, em fases, parando ao fim de cada fase para eu validar.

## Regras de trabalho

1. **Antes de codar, leia** `docs/MODULO_PAGAMENTO.md`, `docs/MODULO_RELATORIOS.md`, `docs/DASHBOARD_GERDAB_NUPLA_TEMA_NOTIFICACOES.md` e `docs/PORTAL_SERVIDOR_NAVEGACAO_E_CADASTRO.md`, e confira no código o que já existe. Vários itens podem já estar parcialmente prontos: nesses casos, ajuste em vez de recriar.
2. **Comece em modo de planejamento.** Para cada fase, me mostre: o que já existe, o que vai mudar, os arquivos afetados e qualquer conflito com regra já documentada. Só implemente depois que eu aprovar o plano da fase.
3. **Reaproveite o que existe:** `ExportarRelatorio.tsx` e `relatorio-export*.ts` (exportação), `notificacoes-admin.ts` e os sinos de notificação, `use-admin-role.ts` (perfis), `admin.parametros.tsx` (parâmetros da Gerência), `comprovante-status.ts` e `ComprovanteStatusBadge.tsx` (status), `DivergenciaAprovacaoModal.tsx`, `CamposExtraidosForm.tsx` e `pendencias-documentais.ts`. Não crie motores paralelos.
4. **Não invente regras de negócio.** Se algo não estiver claro neste texto, pergunte.
5. **Dados de exemplo:** sem backend, simule envio de e-mail e integração com o SEI com dados locais. Tudo que for simulado deve ter o selo "Dados demonstrativos" ou "Simulação", como já é feito no Dashboard.
6. **Propostas em avaliação** (Fase 2) devem aparecer com o selo "Proposta em avaliação – GERDAB" e ficar fáceis de remover caso não sejam aprovadas.
7. **Preserve** rotas, identificadores técnicos, permissões por perfil e tudo que não estiver citado aqui.
8. **Ao fim de cada fase:** rode o projeto, confira as telas alteradas nos perfis afetados (Servidor, Analista, Gerência, Associação), atualize a documentação técnica em `docs/` com uma seção nova para a fase e me entregue um resumo do que mudou e de como testar.

---

## Fase 1 — Alterações decididas na reunião

1. **Mudança de plano – opções do dependente** (`servidor.requerimento.novo-plano.tsx` e `associacao.requerimento.novo-plano.tsx`)
   - As quatro opções já existem: confira se estão nas duas telas.
   - Antes da escolha, mostrar a situação atual de cada dependente: plano, operadora, valor e se está no mesmo plano do titular ou em plano diferente.
   - "Migrar para outro plano" pede operadora, administradora, modalidade, Empresarial, valor e vigência. "Remover" pede motivo e data.
   - Revisar os textos para ficarem claros ao servidor (ex.: "Remover do benefício/plano" → "Excluir dependente do benefício").

2. **Checklist de aprovação do requerimento** (`admin.requerimentos.tsx`)
   - No checklist de mudança de plano, usar os itens efetivamente conferidos: plano anterior, novo contrato ou proposta, declaração anexada, vigência e dados dos dependentes.
   - Retirar itens sem base, como "Período de carência verificado", se ainda existirem.

3. **Comprovante de pagamento incompleto** (envio do servidor)
   - Se o Comprovante de Pagamento não trouxer os dados necessários (pagador, valor e data de pagamento), o documento é devolvido como incompleto, com o motivo, para o servidor substituir. Esses campos não podem ser preenchidos à mão pelo servidor.
   - Mostrar a orientação: enviar o comprovante completo, de preferência em PDF (sem print parcial do extrato).

4. **Titularidade do comprovante**
   - O comprovante de pagamento deve estar em nome do servidor. Hoje o pagador diferente gera só o alerta "Divergente".
   - Agora: no envio, o servidor é avisado de que comprovante em nome de terceiro não é aceito e precisa substituir. Se chegar à GERDAB, o Analista só pode recusar (Aprovar e Aprovar com ressalva ficam indisponíveis). A única exceção é a aprovação pela Gerência do item 6.
   - O boleto pode estar em nome de terceiros (empresa, cônjuge titular do plano). A regra vale para o comprovante de pagamento.

5. **Alteração manual de valores só na Gerência**
   - "Aprovar e atualizar valor cadastral" (`DivergenciaAprovacaoModal.tsx`) e qualquer edição manual de valor feita pela GERDAB ficam disponíveis só para o perfil Gerência, sempre com justificativa.
   - Para o Analista, a ação aparece desabilitada com a explicação "Disponível apenas para a Gerência".

6. **Aprovação por exceção pela Gerência** (`admin.comprovantes.tsx`, `admin.retroativos.tsx`)
   - A Gerência pode aprovar qualquer pagamento, inclusive os recusados e os bloqueados, com a ação "Aprovar por exceção".
   - A ação exige justificativa e registra no histórico a matrícula do gerente, data, hora e justificativa.
   - Novo status "Aprovado pelo gerente", com badge próprio, distinto de "Aprovado" e "Aprovado com ressalva".

7. **Relatório de pagamentos aprovados pela Gerência** (`admin.relatorios.pagamentos.tsx` e relatório de ressarcimento de meses anteriores)
   - Os pagamentos com status "Aprovado pelo gerente" saem em relatório separado dos aprovados no fluxo normal, com filtro "Aprovado pelo gerente" e exportação própria.
   - O mesmo vale para o ressarcimento de meses anteriores.

8. **Planilha da associação – ativos e inativos** (`admin.planilhas.$id.tsx`)
   - Mostrar, na conferência da planilha, se cada titular é ativo ou inativo de acordo com o cadastro do servidor, com filtro.

9. **Exceções de boleto na análise da IA**
   - Além de odontológico, multa, taxa administrativa e juros, a simulação da IA deve reconhecer como não reembolsáveis: IOF, desconto per capita, taxa de R$ 5,00 embutida no valor do titular e taxas associativas embutidas no boleto.
   - Deixe a lista em um único lugar e fácil de ampliar: a GERDAB ainda vai enviar a pauta completa de exceções.

10. **Mensagens ao servidor**
    - Revisar o aviso sobre envio do boleto para que seja claro e objetivo, sem caixa alta nem vermelho excessivo.

11. **Comportamentos validados na reunião** (manter ou ajustar para ficar assim)
    - Planilha da associação: registro "Com atenção" segue para análise do Analista, que decide; "Não elegível" bloqueia o envio.
    - Análise da IA em segundo plano: após enviar o comprovante, o servidor vê "Em análise" e pode continuar usando o sistema; o resultado aparece depois. Me mostre no plano como ficaria a conferência de campos pelo servidor nesse fluxo antes de mudar.

---

## Fase 2 — Propostas em avaliação (selo "Proposta em avaliação – GERDAB")

1. **Leitura do contrato do plano por IA no cadastro do beneficiário**
   - Ao anexar o contrato do plano (inclusão inicial, inclusão de dependente e mudança de plano), simular a leitura por IA mostrando: valor identificado como coberto pelo auxílio e itens desconsiderados (odontológico, taxas, multa, juros, IOF, descontos per capita).
   - O valor do contrato é uma estimativa; o reembolso considera o boleto mensal. No envio do comprovante, o sistema confronta os dois e aponta a divergência.

2. **Grau de confiança da IA para a GERDAB**
   - A conferência do servidor já usa confiança alta/média por campo. Mostrar esse grau também na análise do comprovante pela GERDAB, por campo, como apoio à decisão do Analista.

---

## Fase 3 — HU01: Envio de relatórios por e-mail

1. No componente compartilhado de exportação, incluir a opção **"Enviar por e-mail"** ao lado de "Exportar PDF" e "Exportar Excel", disponível em todos os relatórios que já exportam.
2. Painel de envio com:
   - remetente fixo e não editável (conta institucional do setor);
   - destinatários (vários, com sugestões dos destinatários frequentes por tipo de relatório, ex.: NURFI) e cópia opcional;
   - formato (PDF, Excel ou ambos);
   - assunto e mensagem padrão editáveis;
   - resumo do relatório: título, filtros, quantidade de registros e data/hora.
3. O anexo é o mesmo arquivo da exportação, com os filtros da tela. Relatórios com versão oficial (Fechamento de Pagamento, ressarcimento de meses anteriores, Alterações, Suspensões e aprovados pela Gerência) enviam a versão registrada, sem recálculo, e oferecem "Enviar por e-mail" ao final da emissão.
4. Destinatário fora dos domínios autorizados bloqueia o envio, indicando o endereço.
5. "Histórico de envios" por relatório: data/hora, usuário, perfil, destinatários, formato, versão ou filtros e situação (enviado, falhou, reenviado), com reenvio.
6. Portal do Servidor: no Comprovante de Rendimentos, "Enviar para meu e-mail", só para o e-mail cadastrado, exibido mascarado. Sem e-mail cadastrado, a opção fica desabilitada com orientação para Meus Dados.
7. Em Parâmetros (Gerência): domínios autorizados, destinatários frequentes por tipo de relatório e textos padrão de assunto e mensagem.
8. Simule o envio (sem envio real) e deixe um caso de falha demonstrativo.

---

## Fase 4 — HU02: Notificações por e-mail de pendências comprobatórias

**Importante:** isto não é a notificação de mudança de status do requerimento (envio, aprovação, reprovação), que já existe e não deve ser alterada. Aqui é a cobrança, por e-mail, de comprovações pendentes com prazo, que se repete até ser atendida.

1. **Pendências que geram cobrança:**
   - comprovante mensal não enviado;
   - competência incompleta;
   - correção solicitada;
   - documento complementar solicitado;
   - documentos periódicos com prazo (matrícula, IRPF, laudo);
   - complementação de ressarcimento de meses anteriores;
   - planilha mensal da associação não enviada ou com correção solicitada.

   Servidor com comprovação coletiva pela associação não recebe cobrança de comprovante mensal individual.
2. **Régua por tipo de pendência**, parametrizada pela Gerência: aviso na abertura, lembrete N dias antes do prazo, aviso no vencimento e lembretes a cada N dias após o prazo, até um limite.
3. **Consolidação:** no máximo um e-mail por destinatário por dia, listando todas as pendências abertas, com beneficiário, ação esperada, prazo, situação (a vencer, vence hoje, vencida), consequência e link para o local da ação.
4. **Encerramento:** a pendência atendida sai da régua na hora. Se o documento for recusado, abre nova pendência e a régua recomeça.
5. **Lado GERDAB:**
   - cada pendência mostra o histórico de e-mails (data/hora, tipo do aviso, situação da entrega);
   - a visão de Documentação e Pendências e as filas mostram a última notificação e a quantidade de avisos;
   - "Notificar selecionados" faz a cobrança em lote a partir dos filtros, com pré-visualização e confirmação;
   - há filtros "Sem e-mail para notificação" e "Falha de notificação".
6. **Pré-visualização:** crie uma tela ou modal "Pré-visualizar e-mail" para eu ver como o e-mail consolidado fica para um servidor e para uma associação.
7. Os avisos que já aparecem no Portal e na Área da Associação continuam iguais: o e-mail é um canal a mais para a mesma pendência.

---

## Fase 5 — HU03: Despachos com documentos-modelo

> **CANCELADA em 02/12/2026.** O despacho depende do SEI e saiu do escopo desta demanda. A Fase 5 não será implementada, e a aba "Despachos" foi retirada de Configurações. Registro em `docs/MODULO_RELATORIOS.md`, seção 3.38.

1. **Em Parâmetros (Gerência), cadastro de modelos de despacho por tipo:**
   - Fechamento de Pagamento;
   - Ressarcimento de meses anteriores;
   - Pagamentos aprovados pela Gerência;
   - Relatório de Alterações;
   - Relatório de Suspensões;
   - Requerimento aprovado (inclusão, inclusão de dependente, mudança de plano, exclusão).

   Cada modelo tem texto com campos variáveis, trechos editáveis, identificador do modelo no SEI, assinantes previstos e versão. Um modelo usado pode ser desativado, mas não excluído.
2. **Campos variáveis:** competência ou período, data, nome e matrícula do responsável, nome, matrícula e CPF do servidor, processo SEI, tipo de requerimento, quantidade de registros, valor total e documentos citados. Campo sem valor fica destacado e bloqueia o envio.
3. **"Gerar despacho":** fica disponível após emitir um relatório oficial ou aprovar um requerimento. Abre a pré-visualização preenchida, com ajuste dos trechos editáveis e seleção dos relatórios a citar (ex.: relatório normal + relatório de exceções da mesma competência).
4. **"Enviar ao SEI"** (simulado):
   - inclui os relatórios como documentos externos;
   - cria o despacho a partir do modelo do SEI, com citação aos documentos;
   - mostra os números SEI gerados e a situação "Aguardando assinatura no SEI", com a lista de assinantes previstos (ex.: analista responsável, gerente da GERDAB, GERPES e DG).
5. **Situações:** rascunho, aguardando assinatura no SEI e falha no envio ao SEI. Em caso de falha, o reenvio cria só o que faltou, sem duplicar documentos. O histórico do despacho aparece no relatório ou requerimento de origem.
6. **Modelos de exemplo:** use textos genéricos e identificados como exemplo. A GERDAB ainda vai enviar os modelos reais.

---

## Entrega final

Depois da Fase 5, me entregue:
- a lista de tudo que mudou, por fase;
- os pontos que ficaram como simulação;
- as dúvidas em aberto.
