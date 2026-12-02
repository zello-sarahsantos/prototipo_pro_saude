import { SITUACOES_TITULAR } from "./form-options";

export type StatusKey =
  | "pendente"
  | "aprovado"
  | "rejeitado"
  | "inativo"
  | "analise"
  | "ativo"
  | "alerta"
  | "importado"
  | "aguardando_ativacao"
  | "aguardando_validacao"
  | "divergencia"
  | "suspenso";

export const statusLabels: Record<StatusKey, string> = {
  pendente: "Pendente de Validação",
  aprovado: "Aprovado",
  rejeitado: "Rejeitado",
  inativo: "Inativo",
  analise: "Em Análise",
  ativo: "Ativo no Sistema",
  alerta: "Requer Atenção",
  importado: "Pré-cadastrado / Importado",
  aguardando_ativacao: "Aguardando Ativação",
  aguardando_validacao: "Aguardando Validação GERDAB",
  divergencia: "Divergência Cadastral",
  suspenso: "Suspenso",
};

/**
 * Situação financeira do servidor — dimensão independente do status cadastral (`StatusKey`):
 * um servidor "Ativo no Sistema" pode estar, ao mesmo tempo, inadimplente com a competência
 * atual. Por isso não vira mais um valor de `StatusKey` (que é mutuamente exclusivo) — é um
 * campo à parte, exibido como um segundo indicador dentro da mesma célula de Status na tabela
 * de servidores, nunca como coluna nova.
 */
export type SituacaoFinanceira = "adimplente" | "inadimplente";

export const regrasProSaude = {
  percentualReembolso: 0.9,
  tetoFamiliar: 4000,
  faseAtual: "Fase 1 — Módulo de Cadastro",
  fases: [
    { nome: "Fase 1", modulo: "Cadastro", status: "Em prototipação", escopo: "Servidores, dependentes, requerimentos, carga inicial, teto e validação GERDAB." },
    { nome: "Fase 2", modulo: "Comprovação", status: "Evolutiva", escopo: "Upload de comprovantes/planilhas, OCR, ressarcimentos de meses anteriores, reajustes e alteração de valor." },
    { nome: "Fase 3", modulo: "Relatórios e integrações", status: "Evolutiva", escopo: "Relatório mensal ao NURFI, SEI, FIG e notificações." },
  ],
};

/** Ressarcimento = percentual × valor elegível, limitado ao teto por grupo familiar. O teto limita o valor ressarcido, e não o valor do plano. */
export const calcularReembolso = (valorElegivel: number, teto = regrasProSaude.tetoFamiliar) =>
  Math.min(valorElegivel * regrasProSaude.percentualReembolso, teto);

export const servidorAtual = {
  id: "12345678",
  nome: "João da Silva",
  cargo: "Analista de Trânsito",
  matricula: "12345678",
  cpf: "123.456.789-00",
  rg: "2.345.678 SSP/DF",
  dataNascimento: "10/06/1980",
  email: "joao.silva@detran.df.gov.br",
  telefone: "(61) 98765-4321", // legado
  telefoneCelular: "(61) 98765-4321",
  telefoneSetor: "(61) 3344-5566",
  telefoneResidencial: "",
  dataAdmissao: "01/01/2010",
  endereco: "Brasília/DF",
  plano: "Bradesco Saúde",
  tipoPlano: "Coletivo empresarial",
  operadora: "Bradesco Saúde",
  administradora: "Qualicorp",
  ans: "005711",
  associacao: "—",
  processoSEI: "00050.001234/2024-10",
  inicioBeneficio: "01/02/2024",
  tetoFamiliar: regrasProSaude.tetoFamiliar,
  valorPlano: 3190,
  status: "ativo" as StatusKey,
};

export type Dependente = {
  id: string;
  nome: string;
  parentesco:
    | "Cônjuge"
    | "Companheiro(a)"
    | "Filho(a) menor de 21 anos"
    | "Filho(a) maior de 21 e menor de 24 anos"
    | "Filho(a) com invalidez"
    | "Enteado(a)"
    | "Menor tutelado ou sob guarda";
  dataNascimento: string;
  idade: number;
  cpf: string;
  plano: string;
  /** Operadora do plano do próprio dependente. Ausente quando ele está no mesmo plano do
   *  titular — nesse caso a operadora exibida é a do titular (Fase 1, reunião 24/11/2026). */
  operadora?: string;
  valor: number;
  status: StatusKey;
  alerta?: string;
  /** Quando presente, identifica a pendência documental do dependente segundo uma regra
   *  conhecida do sistema (prazo e consequência calculados por `pendencias-documentais.ts`) —
   *  em vez de deixar `alerta` como único texto livre sem prazo/consequência estruturados. */
  pendenciaTipo?: import("./pendencias-documentais").TipoPendenciaDocumento;
};

export const dependentes: Dependente[] = [
  {
    id: "d1",
    nome: "Ana da Silva",
    parentesco: "Cônjuge",
    dataNascimento: "15/03/1985",
    idade: 41,
    cpf: "234.567.890-11",
    plano: "Bradesco (grupo familiar)",
    valor: 890,
    status: "ativo",
  },
  {
    id: "d2",
    nome: "Pedro da Silva",
    parentesco: "Filho(a) menor de 21 anos",
    dataNascimento: "22/08/2017",
    idade: 8,
    cpf: "345.678.901-22",
    plano: "Bradesco (grupo familiar)",
    valor: 450,
    status: "ativo",
  },
  {
    id: "d3",
    nome: "Lucas Souza",
    parentesco: "Filho(a) maior de 21 e menor de 24 anos",
    dataNascimento: "12/11/2002",
    idade: 23,
    cpf: "456.789.012-33",
    plano: "Bradesco (grupo familiar)",
    valor: 450,
    status: "alerta",
    alerta:
      "Pendência documental: Aguardando envio de comprovante de matrícula do semestre atual.",
    pendenciaTipo: "comprovante_matricula",
  },
  {
    id: "d4",
    nome: "Marcos Lima",
    parentesco: "Enteado(a)",
    dataNascimento: "05/01/2010",
    idade: 16,
    cpf: "567.890.123-44",
    plano: "Bradesco (grupo familiar)",
    valor: 450,
    status: "alerta",
    alerta: "Pendência documental anual: Exige envio da declaração de Imposto de Renda para comprovação da dependência.",
    pendenciaTipo: "declaracao_irpf_enteado",
  },
];

export type Requerimento = {
  id: string;
  numero: string;
  tipo: "Inclusão no Plano" | "Mudança de Plano" | "Inclusão de Dependente" | "Exclusão" | "Alteração de Valor" | "Ativação de Acesso";
  servidor: string;
  matricula: string;
  detalhe: string;
  abertoEm: string;
  status: StatusKey;
  documentos: string[];
  checklist: string[];
  /** Fase 2 — PROPOSTA EM AVALIAÇÃO (GERDAB): leitura simulada do contrato (dados demonstrativos). */
  leiturasContrato?: import("./leitura-contrato-ia").LeituraContratoRequerimento[];
};

/**
 * Checklist de aprovação da Mudança de Plano — itens efetivamente conferidos pela GERDAB
 * (reunião de 24/11/2026). Sem itens sem base (ex.: "Período de carência", "Vigência dentro da
 * competência") e sem consequências da aprovação (ex.: "Processo SEI reaberto").
 */
export const CHECKLIST_MUDANCA_PLANO = [
  "Plano anterior informado",
  "Novo contrato ou proposta anexado",
  "Declaração anexada",
  "Vigência informada",
  "Dados dos dependentes conferidos",
];

/** Checklist exibido na aprovação — por tipo quando há lista padronizada, senão o do registro. */
export function checklistPorTipo(r: Pick<Requerimento, "tipo" | "checklist">): string[] {
  if (r.tipo === "Mudança de Plano") return CHECKLIST_MUDANCA_PLANO;
  return r.checklist;
}

export const requerimentos: Requerimento[] = [
  {
    id: "r100",
    numero: "ACT-2026-0882",
    tipo: "Ativação de Acesso",
    servidor: "João da Silva",
    matricula: "12345678",
    detalhe: "Conferência de dados importados (Bradesco Saúde)",
    status: "pendente",
    abertoEm: "Hoje",
    documentos: [],
    checklist: [
      "Dados de contato atualizados",
      "Confirmação de dados importados",
      "Declaração de veracidade aceita"
    ],
  },
  {
    id: "r101",
    numero: "REQ-2026-0051",
    tipo: "Inclusão no Plano",
    servidor: "Ricardo Mendes",
    matricula: "99887766",
    detalhe: "Solicitação inicial de inclusão (SulAmérica)",
    status: "pendente",
    abertoEm: "Hoje",
    documentos: [
      "contrato_plano.pdf",
      "identidade_titular.pdf",
      "ultimo_contracheque.pdf"
    ],
    leiturasContrato: [
      {
        referencia: "Titular",
        nomeArquivo: "contrato_sulamerica_odontologico_demo.pdf",
        valorInformado: 1250,
        valorIdentificado: 1203.67,
        itensDesconsiderados: [{ situacao: "odontologico", descricao: "Assistência odontológica", valor: 46.33 }],
      },
    ],
    checklist: [
      "Documento da entidade contratada completo",
      "Identidade do titular legível",
      "Contracheque atualizado",
      "Declarações obrigatórias aceitas"
    ],
  },
  { id: "r1", numero: "REQ-2026-0047", tipo: "Inclusão de Dependente", servidor: "João da Silva", matricula: "12345", detalhe: "Enteado(a), 23 anos — exige IRPF e atenção ao limite de idade", abertoEm: "02/05/2026", status: "pendente", documentos: ["certidao_nascimento.pdf", "irpf_dependente.pdf", "declaracao_plano.pdf"], leiturasContrato: [{ referencia: "Dependente (enteado)", nomeArquivo: "declaracao_plano_demo.pdf", valorInformado: 450, valorIdentificado: 450, itensDesconsiderados: [] }], checklist: ["Parentesco comprovado", "IRPF anexado para enteado", "Valor individual informado", "Dependente consta no contrato/plano"] },
  { id: "r2", numero: "REQ-2026-0046", tipo: "Mudança de Plano", servidor: "Maria Oliveira", matricula: "23456", detalhe: "Exclusão do plano anterior + inclusão do novo plano SulAmérica", abertoEm: "02/05/2026", status: "analise", documentos: ["requerimento_exclusao.pdf", "requerimento_inclusao.pdf", "contrato_novo_plano.pdf"], leiturasContrato: [{ referencia: "Titular — novo plano", nomeArquivo: "contrato_novo_plano_taxa_administrativa_demo.pdf", valorInformado: 1800, valorIdentificado: 1784.1, itensDesconsiderados: [{ situacao: "taxa_administrativa", descricao: "Taxa administrativa", valor: 15.9 }] }], checklist: CHECKLIST_MUDANCA_PLANO },
  { id: "r3", numero: "REQ-2026-0045", tipo: "Exclusão", servidor: "Carlos Pereira", matricula: "34567", detalhe: "Exclusão do titular — encerra grupo familiar", abertoEm: "01/05/2026", status: "aprovado", documentos: ["requerimento_exclusao.pdf"], checklist: ["Opção de exclusão do titular marcada", "Data de exclusão informada", "Motivo registrado"] },
  { id: "r4", numero: "REQ-2026-0044", tipo: "Alteração de Valor", servidor: "Fernanda Lima", matricula: "45678", detalhe: "Reajuste anual de R$ 1.850,00 para R$ 2.120,00 — documentação pendente", abertoEm: "30/04/2026", status: "rejeitado", documentos: ["boleto.pdf"], checklist: ["Justificativa de alteração de valor", "Documento da operadora", "Validação GERDAB"] },
];

/**
 * Documentos vinculados ao servidor titular e a cada dependente — usado pela aba
 * "Documentação" da ficha do servidor (`admin.servidores.$id.tsx`). `beneficiarioId` é
 * `"titular"` para os documentos do próprio servidor (`servidorAtual`), ou o `id` de um
 * `Dependente` — nunca uma lista única misturando pessoas diferentes do grupo familiar.
 * `visualizavel` indica se o formato permite pré-visualização inline (`DocPreview`); quando
 * `false`, só a ação de download é oferecida.
 */
export interface DocumentoBeneficiario {
  id: string;
  beneficiarioId: "titular" | string;
  nome: string;
  arquivo: string;
  dataEnvio: string;
  competencia?: string;
  visualizavel: boolean;
}

export const documentosServidor: DocumentoBeneficiario[] = [
  // Titular — João da Silva
  { id: "doc1", beneficiarioId: "titular", nome: "RG", arquivo: "rg_joao_silva.pdf", dataEnvio: "10/01/2024", visualizavel: true },
  { id: "doc2", beneficiarioId: "titular", nome: "Comprovante de Residência", arquivo: "comprovante_residencia_joao.pdf", dataEnvio: "10/01/2024", visualizavel: true },
  { id: "doc3", beneficiarioId: "titular", nome: "Contracheque", arquivo: "contracheque_joao_abril2026.pdf", dataEnvio: "05/04/2026", competencia: "Abril/2026", visualizavel: true },
  { id: "doc4", beneficiarioId: "titular", nome: "Termo de Responsabilidade", arquivo: "termo_responsabilidade_joao.docx", dataEnvio: "10/01/2024", visualizavel: false },
  // Dependente d1 — Ana da Silva (Cônjuge)
  { id: "doc5", beneficiarioId: "d1", nome: "Certidão de Casamento", arquivo: "certidao_casamento_ana.pdf", dataEnvio: "10/01/2024", visualizavel: true },
  { id: "doc6", beneficiarioId: "d1", nome: "RG", arquivo: "rg_ana.jpg", dataEnvio: "10/01/2024", visualizavel: true },
  // Dependente d2 — Pedro da Silva (Filho)
  { id: "doc7", beneficiarioId: "d2", nome: "Certidão de Nascimento", arquivo: "certidao_nascimento_pedro.pdf", dataEnvio: "10/01/2024", visualizavel: true },
  // Dependente d3 — Lucas Souza (Filho, 23 anos — pendência de comprovante de matrícula)
  { id: "doc8", beneficiarioId: "d3", nome: "Certidão de Nascimento", arquivo: "certidao_nascimento_lucas.pdf", dataEnvio: "10/01/2024", visualizavel: true },
  { id: "doc9", beneficiarioId: "d3", nome: "Comprovante de Matrícula", arquivo: "comprovante_matricula_lucas_2025-2.pdf", dataEnvio: "15/07/2025", competencia: "2º semestre 2025", visualizavel: true },
  // Dependente d4 — Marcos Lima (Enteado): nenhum documento, para demonstrar o estado vazio.
];

export interface ServidorListItem {
  matricula: string;
  cpf: string;
  processoSEI: string;
  nome: string;
  cargo: string;
  /** Operadora do plano de saúde. Correção de regra: a ASSETRAN sempre tem operadora vinculada
   *  (informar a associação sozinha não é suficiente) — todo beneficiário da ASSETRAN deve ter
   *  este campo preenchido. Continua opcional no tipo só para acomodar a ASSEFAZ, cuja operadora
   *  pode não constar no cadastro (ver seção 2.10 de docs/MODULO_RELATORIOS.md). Quando presente,
   *  o valor é o nome da operadora (Bradesco, SulAmérica, Amil, CASSI). */
  operadora?: string;
  associacao: string;
  dependentes: number;
  valorPlano: number;
  valorAuxilio: number;
  /** **Status no Pró-Saúde / status operacional do cadastro** — nunca a situação funcional do
   *  titular (ver `situacaoBeneficiarioTitular` abaixo; os dois foram confundidos numa versão
   *  anterior das Visões Gerenciais, corrigido — ver docs/MODULO_RELATORIOS.md). Um servidor
   *  pode estar `status: 'ativo'` (cadastro Pró-Saúde em dia) mesmo sendo
   *  `situacaoBeneficiarioTitular: 'Servidor efetivo inativo'` ou pensionista — as duas
   *  dimensões são independentes. `'inativo'` aqui significa especificamente vínculo com o
   *  Pró-Saúde encerrado por fluxo de exclusão, não aposentadoria. */
  status: StatusKey;
  /** Situação financeira — dimensão independente do status cadastral, ver `SituacaoFinanceira`.
   *  Omitido quando ainda não se aplica (ex: cadastro pendente de validação). */
  situacaoFinanceira?: SituacaoFinanceira;
  telefone: string;
  email: string;
  ultimoReajuste: string;
  /** Data de nascimento (dd/mm/aaaa) — campo cadastral legítimo, mesma natureza de
   *  `cpf`/`telefone`/`email`: já é coletado nos fluxos reais de cadastro/requerimento (ver
   *  `servidorAtual.dataNascimento` e `Dependente.dataNascimento`, ambos em uso nesta mesma
   *  seção do arquivo). O problema corrigido aqui não era "esse dado não existe no domínio" —
   *  era `ServidorListItem` (a base ampla usada por `/admin/servidores` e pelo Módulo de
   *  Relatórios) não carregar esse campo. Usar `calcularIdade()` para derivar a idade — nunca
   *  persistir idade como campo próprio. */
  dataNascimento: string;
  /** **Situação do beneficiário titular** — mesmo campo/vocabulário já coletado no requerimento
   *  de primeira inclusão (`SITUACOES_TITULAR`, `form-options.ts`; ver
   *  `src/routes/primeiro-acesso.tsx`, campo "Situação do beneficiário titular"). Reaproveitado
   *  aqui, não duplicado — é a fonte correta da classificação funcional do titular. Nunca
   *  colapsar em um binário Ativo/Inativo sem regra explícita validada: pensionista **não** é
   *  sinônimo de aposentado/inativo, é um tipo de titular semanticamente distinto (ver
   *  docs/MODULO_RELATORIOS.md). */
  situacaoBeneficiarioTitular: (typeof SITUACOES_TITULAR)[number];
}

/** Idade atual a partir de uma data de nascimento "dd/mm/aaaa" — sempre recalculada sob
 *  demanda (mesmo padrão "recompute on demand" já usado em outras derivações do protótipo),
 *  nunca persistida como campo próprio. */
export function calcularIdade(dataNascimento: string, hoje: Date = new Date()): number {
  const [dia, mes, ano] = dataNascimento.split("/").map(Number);
  let idade = hoje.getFullYear() - ano;
  const aniversarioJaPassou = hoje.getMonth() + 1 > mes || (hoje.getMonth() + 1 === mes && hoje.getDate() >= dia);
  if (!aniversarioJaPassou) idade -= 1;
  return idade;
}

export const servidoresList: ServidorListItem[] = [
  // Individual (sem associação), só com operadora.
  { matricula: "12345", cpf: "123.456.789-00", processoSEI: "00050.001111/2024-10", nome: "João da Silva", cargo: "Analista de Trânsito", operadora: "Bradesco", associacao: "—", dependentes: 3, valorPlano: 3190, valorAuxilio: calcularReembolso(3190), status: "ativo", situacaoFinanceira: "adimplente", telefone: "(61) 98765-4321", email: "joao.silva@detran.df.gov.br", ultimoReajuste: "01/01/2026", dataNascimento: "12/04/1980", situacaoBeneficiarioTitular: "Servidor efetivo ativo" },
  // ASSEFAZ com operadora vinculada no cadastro.
  { matricula: "23456", cpf: "345.678.901-22", processoSEI: "00050.002222/2024-10", nome: "Maria Oliveira", cargo: "Técnico de Trânsito", operadora: "SulAmérica", associacao: "Assefaz", dependentes: 1, valorPlano: 1800, valorAuxilio: calcularReembolso(1800), status: "ativo", situacaoFinanceira: "inadimplente", telefone: "(61) 99123-4567", email: "maria.oliveira.tecnica.transito@detran.df.gov.br", ultimoReajuste: "01/07/2025", dataNascimento: "05/09/1990", situacaoBeneficiarioTitular: "Servidor efetivo inativo" },
  // ASSETRAN — associação sempre tem operadora vinculada (corrigido: não é opcional).
  { matricula: "34567", cpf: "567.890.123-44", processoSEI: "00050.003333/2024-10", nome: "Carlos Pereira", cargo: "Agente de Trânsito", operadora: "Amil", associacao: "Assetran", dependentes: 0, valorPlano: 900, valorAuxilio: calcularReembolso(900), status: "pendente", telefone: "(61) 98211-3344", email: "carlos.pereira@detran.df.gov.br", ultimoReajuste: "—", dataNascimento: "15/05/2004", situacaoBeneficiarioTitular: "Servidor efetivo ativo" },
  // Individual, só com operadora.
  { matricula: "45678", cpf: "456.123.789-55", processoSEI: "00050.004444/2024-10", nome: "Fernanda Lima", cargo: "Analista de Trânsito", operadora: "Bradesco", associacao: "—", dependentes: 3, valorPlano: 5120, valorAuxilio: calcularReembolso(5120), status: "alerta", situacaoFinanceira: "inadimplente", telefone: "(61) 98432-1198", email: "fernanda.lima@detran.df.gov.br", ultimoReajuste: "01/01/2026", dataNascimento: "30/01/1965", situacaoBeneficiarioTitular: "Servidor efetivo ativo" },
  // ASSETRAN — operadora sempre presente.
  { matricula: "56789", cpf: "678.901.234-55", processoSEI: "00050.005555/2024-10", nome: "Roberto Santos", cargo: "Pensionista Temporário", operadora: "CASSI", associacao: "Assetran", dependentes: 1, valorPlano: 1100, valorAuxilio: calcularReembolso(1100), status: "inativo", telefone: "(61) 98765-1122", email: "roberto.santos@detran.df.gov.br", ultimoReajuste: "01/07/2024", dataNascimento: "18/06/1958", situacaoBeneficiarioTitular: "Titular de pensão temporária" },
  // ASSEFAZ com operadora vinculada.
  { matricula: "67890", cpf: "890.123.456-77", processoSEI: "00050.006666/2024-10", nome: "Patrícia Costa", cargo: "Pensionista Vitalício", operadora: "SulAmérica", associacao: "Assefaz", dependentes: 2, valorPlano: 2500, valorAuxilio: calcularReembolso(2500), status: "ativo", situacaoFinanceira: "adimplente", telefone: "(61) 99887-6655", email: "patricia.costa@detran.df.gov.br", ultimoReajuste: "01/01/2026", dataNascimento: "03/03/1950", situacaoBeneficiarioTitular: "Titular de pensão vitalícia" },
  // Individual, suspenso + inadimplente (coexistência de dimensões).
  { matricula: "78901", cpf: "234.567.890-99", processoSEI: "00050.007777/2024-10", nome: "Eduardo Nascimento", cargo: "Agente de Trânsito", operadora: "Amil", associacao: "—", dependentes: 0, valorPlano: 950, valorAuxilio: calcularReembolso(950), status: "suspenso", situacaoFinanceira: "inadimplente", telefone: "(61) 98123-9900", email: "eduardo.nascimento@detran.df.gov.br", ultimoReajuste: "01/01/2025", dataNascimento: "14/08/1998", situacaoBeneficiarioTitular: "Servidor efetivo ativo" },
  // Individual, também no teto familiar (Fase 8 — massa para validar a lista com mais de 1 servidor).
  { matricula: "89012", cpf: "345.789.012-66", processoSEI: "00050.008888/2024-10", nome: "Ana Beatriz Ferreira", cargo: "Analista de Trânsito", operadora: "SulAmérica", associacao: "—", dependentes: 4, valorPlano: 4300, valorAuxilio: calcularReembolso(4300), status: "ativo", situacaoFinanceira: "adimplente", telefone: "(61) 98555-2233", email: "ana.ferreira@detran.df.gov.br", ultimoReajuste: "01/01/2026", dataNascimento: "22/11/1975", situacaoBeneficiarioTitular: "Servidor efetivo ativo" },
  // Fase 4 (HU02) — servidor do cenário do Módulo de Pagamento (Portal da demonstração), com a mesma matrícula,
  // CPF e e-mail fictícios de `beneficiariosPagamento`; a ficha `/admin/servidores/50001` é a do cenário de pagamento.
  { matricula: "50001", cpf: "111.222.333-44", processoSEI: "00050.009999/2024-10", nome: "Carlos Eduardo Ramos", cargo: "Agente de Trânsito", operadora: "Assefaz", associacao: "—", dependentes: 2, valorPlano: 1040, valorAuxilio: calcularReembolso(1040), status: "ativo", situacaoFinanceira: "adimplente", telefone: "(61) 98000-5001", email: "carlos.ramos@email-demo.gov.br", ultimoReajuste: "01/01/2026", dataNascimento: "10/02/1984", situacaoBeneficiarioTitular: "Servidor efetivo ativo" },
];

export const formatCurrency = (v: number) => {
  if (v === undefined || v === null) return "R$ 0,00";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
};

// Base simulada de servidores já beneficiários (importados da planilha)
export const baseImportadaGerdab = [
  {
    cpf: "123.456.789-00",
    matricula: "12345678",
    nome: "João da Silva",
    dataNascimento: "1980-06-10",
    processoSEI: "00050.001234/2024-10",
    tipoPlano: "Coletivo empresarial",
    operadora: "Bradesco Saúde",
    valorTitular: 1200.00,
    dependentes: [
      { nome: "Ana da Silva", parentesco: "Cônjuge", valor: 890.00 },
      { nome: "Pedro da Silva", parentesco: "Filho(a) menor de 21 anos", valor: 450.00 },
    ]
  },
  {
    cpf: "234.567.890-11",
    matricula: "87654321",
    nome: "Maria Oliveira",
    dataNascimento: "1985-03-15",
    processoSEI: "00050.005678/2024-20",
    tipoPlano: "Individual",
    operadora: "SulAmérica",
    valorTitular: 1800.00,
    dependentes: []
  }
];

/** ===== MÓDULO DE PAGAMENTO (Etapa 2) ===== */

export type StatusComprovante =
  | 'processando'
  | 'ilegivel'
  | 'revisao'
  | 'em_analise'
  | 'correcao_solicitada'
  | 'aprovado'
  | 'aprovado_com_ressalva'
  | 'recusado'
  | 'retroativo_aguardando_aprovacao'
  /** @deprecated Legado da 2ª alçada obrigatória (removida) — mantido só para exibir
   *  registros antigos já persistidos; nenhum código novo produz estes 3 valores. */
  | 'retroativo_aguardando_analista'
  | 'retroativo_aguardando_gerencia'
  | 'retroativo_devolvido'
  | 'retroativo_aprovado'
  | 'retroativo_recusado'
  /** Fase 1 (reunião 24/11/2026) — leitura da IA em segundo plano: o comprovante foi enviado e
   *  está sendo lido. O Servidor vê "Em análise"; ainda não está na fila da GERDAB. */
  | 'em_leitura_ia'
  /** Leitura concluída — o Servidor precisa conferir os dados e confirmar o envio. Continua
   *  pendência do Servidor; só vai à GERDAB após a confirmação (vira `em_analise`). */
  | 'aguardando_conferencia'
  /** Aprovação por exceção pela Gerência (pagamento recusado, bloqueado ou com correção
   *  solicitada). Fica fora do Fechamento normal e sai em relatório separado. */
  | 'aprovado_pelo_gerente';

export interface CampoExtraido {
  chave:
    | 'nome'
    | 'cpf'
    | 'operadora'
    | 'competencia'
    | 'vencimento'
    | 'valor'
    | 'dataPagamento'
    | 'pagador';
  valor: string;
  origem: 'ocr' | 'manual';
  confianca: 'alta' | 'media' | 'nenhuma';
  /** Nome do arquivo (dentre os anexados ao envio) que originou este campo — permite ao
   *  Servidor/Analista/Gerência ver de qual documento cada informação veio. */
  arquivoOrigem?: string;
}

/**
 * Situações que a IA identifica automaticamente a partir do documento e que tornam o gasto
 * não reembolsável pelo Pró-Saúde — não são mais um `CampoExtraido` editável (como era
 * `tipoAssistencia`), e sim um alerta calculado, exibido como banner para Servidor, Analista
 * e Gerência (ver `getElegibilidade`/`getSituacaoNaoReembolsavel`, `comprovante-status.ts`).
 * No protótipo a detecção é por nome de arquivo; no sistema real seria pelo conteúdo do documento.
 */
export type SituacaoNaoReembolsavel =
  | 'odontologico'
  | 'multa'
  | 'taxa_administrativa'
  | 'juros'
  | 'iof'
  | 'desconto_per_capita'
  | 'taxa_5_titular'
  | 'taxa_associativa';

/**
 * Catálogo ÚNICO das exceções de boleto (itens não reembolsáveis) reconhecidas pela análise da
 * IA — rótulo, palavras-chave do mock (nome do arquivo) e valor ilustrativo. Fase 1 (reunião
 * 24/11/2026) acrescentou IOF, desconto per capita, taxa de R$ 5,00 embutida no valor do titular
 * e taxas associativas. A GERDAB ainda vai enviar a pauta completa: para ampliar, basta
 * acrescentar uma entrada aqui (e o valor ao union acima) — rótulos, detecção e valores derivam
 * deste catálogo.
 */
export const EXCECOES_NAO_REEMBOLSAVEIS: Record<
  SituacaoNaoReembolsavel,
  { rotulo: string; palavrasChave: string[]; valorMock: number }
> = {
  odontologico: { rotulo: 'Assistência odontológica', palavrasChave: ['odontologico', 'odontológico', 'odonto'], valorMock: 46.33 },
  multa: { rotulo: 'Multa', palavrasChave: ['multa'], valorMock: 20.0 },
  taxa_administrativa: { rotulo: 'Taxa administrativa', palavrasChave: ['taxa_administrativa', 'taxa-administrativa', 'taxaadm'], valorMock: 15.9 },
  juros: { rotulo: 'Juros/encargos', palavrasChave: ['juros'], valorMock: 10.0 },
  iof: { rotulo: 'IOF', palavrasChave: ['iof'], valorMock: 3.2 },
  desconto_per_capita: { rotulo: 'Desconto per capita', palavrasChave: ['per_capita', 'per-capita', 'percapita'], valorMock: 12.5 },
  taxa_5_titular: { rotulo: 'Taxa de R$ 5,00 embutida no valor do titular', palavrasChave: ['taxa5', 'taxa_5'], valorMock: 5.0 },
  taxa_associativa: { rotulo: 'Taxa associativa embutida no boleto', palavrasChave: ['taxa_associativa', 'taxa-associativa'], valorMock: 18.0 },
};

export const situacaoNaoReembolsavelLabels: Record<SituacaoNaoReembolsavel, string> = Object.fromEntries(
  Object.entries(EXCECOES_NAO_REEMBOLSAVEIS).map(([k, v]) => [k, v.rotulo]),
) as Record<SituacaoNaoReembolsavel, string>;

/**
 * Um item financeiro (linha) identificado dentro de um documento — a elegibilidade ao Pró-Saúde
 * é avaliada por item, não pelo documento inteiro: um mesmo boleto pode ter uma linha de
 * mensalidade (reembolsável) e uma linha de odontológico (não reembolsável) ao mesmo tempo.
 * Ver `getElegibilidade`/`getDecomposicaoValor`, `comprovante-status.ts`.
 */
export interface ItemFinanceiro {
  descricao: string;
  valor: number;
  reembolsavel: boolean;
  /** Presente só quando `reembolsavel` é `false`. */
  situacaoNaoReembolsavel?: SituacaoNaoReembolsavel;
}

/** Valores fixos ilustrativos para os itens não reembolsáveis do mock — não é um cálculo real
 *  (ex: não é percentual do valor cadastrado), é só um valor determinístico para o protótipo. */
export const valorMockItemNaoReembolsavel: Record<SituacaoNaoReembolsavel, number> = Object.fromEntries(
  Object.entries(EXCECOES_NAO_REEMBOLSAVEIS).map(([k, v]) => [k, v.valorMock]),
) as Record<SituacaoNaoReembolsavel, number>;

/** Tipos documentais que um arquivo anexado pode representar — um mesmo arquivo pode
 *  conter mais de um (ex: fatura técnica que já inclui o comprovante de pagamento). */
export type TipoDocumentoArquivo =
  | 'fatura_tecnica'
  | 'comprovante_pagamento'
  | 'boleto'
  | 'recibo'
  | 'demonstrativo';

export const tipoDocumentoArquivoLabels: Record<TipoDocumentoArquivo, string> = {
  fatura_tecnica: 'Fatura Técnica',
  comprovante_pagamento: 'Comprovante de Pagamento',
  boleto: 'Boleto',
  recibo: 'Recibo',
  demonstrativo: 'Demonstrativo de Pagamento',
};

/** Um tipo documental detectado dentro de um arquivo, com os beneficiários que ele cobre.
 *  `beneficiarioIds` ausente = cobre todos os beneficiários selecionados no envio. Nenhum tipo
 *  documental é obrigatoriamente individual — Recibo e Demonstrativo também podem listar mais
 *  de 1 beneficiário, dependendo do que o documento real traz (ver `getCoberturaDocumental`). */
export interface DocumentoDetectado {
  tipo: TipoDocumentoArquivo;
  beneficiarioIds?: string[];
}

/** Um arquivo anexado a um envio — pode conter mais de um documento/tipo (ex: um único PDF
 *  que é ao mesmo tempo Fatura Técnica e Comprovante de Pagamento), cada um com sua própria
 *  cobertura de beneficiários. */
export interface ArquivoAnexado {
  nome: string;
  documentos: DocumentoDetectado[];
}

/** Lista simples dos tipos marcados num arquivo — para exibição, sem cobertura por beneficiário.
 *  `?? []` protege contra `Comprovante`s persistidos em `localStorage` antes da renomeação de
 *  `ArquivoAnexado.tipos` para `documentos` (Etapa 3) — sem esse fallback, um comprovante salvo
 *  no formato antigo (`documentos` ausente) quebra a tela inteira em vez de só não exibir tipos. */
export function tiposDoArquivo(arquivo: { documentos?: DocumentoDetectado[] }): TipoDocumentoArquivo[] {
  return (arquivo.documentos ?? []).map((d) => d.tipo);
}

/**
 * Fallback usado apenas antes de qualquer beneficiário ser selecionado no wizard de envio
 * (`servidor.pagamentos.enviar.tsx`). A partir da seleção, a modalidade de plano que restringe
 * os tipos de documento vem do grupo de beneficiários escolhido (`BeneficiarioPagamento.modalidadePlano`),
 * não mais de um valor único e global do sistema — ver seção 6 de docs/MODULO_PAGAMENTO.md.
 */
/** Vocabulário compartilhado de modalidade de plano — usado pelo Módulo de Pagamento
 *  (`BeneficiarioPagamento.modalidadePlano`) e também pelo módulo de Requerimentos (Inclusão de
 *  Dependente / Mudança de Plano, ver `docs/PORTAL_SERVIDOR_NAVEGACAO_E_CADASTRO.md`, seção 6) —
 *  os dois módulos continuam com cenários de dados isolados (Carlos/Marina/Pedro vs. João/Ana),
 *  só o tipo/rótulo é reaproveitado, para que uma futura integração não precise traduzir valores. */
export type ModalidadePlano = 'empresarial' | 'individual_familiar';

export const tipoPlanoPagamentoPadrao: ModalidadePlano = 'individual_familiar';

export const tiposDocumentoPorPlano: Record<ModalidadePlano, TipoDocumentoArquivo[]> = {
  empresarial: ['fatura_tecnica', 'comprovante_pagamento'],
  individual_familiar: ['boleto', 'recibo', 'demonstrativo', 'comprovante_pagamento'],
};

export const modalidadePlanoLabels: Record<ModalidadePlano, string> = {
  empresarial: 'Empresarial',
  individual_familiar: 'Individual/Familiar',
};

/** Registro de uma ação tomada sobre o comprovante (ou sobre um beneficiário específico dele). */
export interface AcaoComprovante {
  etapa: 'servidor' | 'analista' | 'gerencia';
  acao:
    | 'aprovado'
    | 'aprovado_com_ressalva'
    | 'correcao_solicitada'
    | 'recusado'
    | 'documento_substituido'
    | 'reenviado'
    | 'devolvido_analista'
    | 'documento_complementar_solicitado'
    | 'requerimento_solicitado'
    | 'valor_cadastral_atualizado'
    /** Fase 1 (24/11/2026) — exclusivas da Gerência. */
    | 'aprovado_por_excecao'
    | 'campos_corrigidos_gerdab'
    /** Servidor confirmou a conferência após a leitura da IA em segundo plano. */
    | 'conferencia_confirmada';
  aprovadoPor: string;
  /** Matrícula de quem decidiu — obrigatória nas ações exclusivas da Gerência. */
  matricula?: string;
  data: string;
  motivo?: string;
  comentario?: string;
  /** Presente quando a ação se refere a apenas 1 beneficiário de um comprovante multi-beneficiário. */
  beneficiarioId?: string;
  /** Presentes só em `acao: 'valor_cadastral_atualizado'` — registram a mudança de
   *  `BeneficiarioPagamento.valorCadastrado` decidida pelo Analista/Gerência ao resolver uma
   *  divergência cadastral (ver seção 3.25, docs/MODULO_PAGAMENTO.md). */
  valorAnterior?: number;
  valorNovo?: number;
  /** Presente só em `acao: 'campos_corrigidos_gerdab'` — campos alterados pela Gerência. */
  camposAlterados?: { chave: CampoExtraido['chave']; antes: string; depois: string }[];
  /** Status anterior à aprovação por exceção (ex.: 'recusado'), para o relatório separado. */
  statusAnterior?: StatusComprovante;
}

/** Pedido do Analista/Gerência por um documento adicional (não uma correção do documento
 *  atual) — ex: solicitação de documento complementar pela GERDAB. Não altera o `status`. */
export interface SolicitacaoComplementar {
  motivo: string;
  solicitadoPor: string;
  data: string;
}

export type TipoRequerimento = 'mudanca_plano' | 'inclusao_dependente';

export const tipoRequerimentoLabels: Record<TipoRequerimento, string> = {
  mudanca_plano: 'Mudança de Plano',
  inclusao_dependente: 'Inclusão de Dependente',
};

/** Pedido do Analista/Gerência para que o Servidor abra um requerimento em outro módulo (ex:
 *  mudança de plano, após ver que a operadora do documento diverge do cadastro). Generaliza o
 *  mesmo padrão de `SolicitacaoComplementar`, mas aponta para um requerimento fora do Módulo de
 *  Pagamento — não há hoje uma ponte automática que "resolva" este pedido quando o requerimento
 *  correspondente é aberto, fica só registrado no histórico. */
export interface SolicitacaoRequerimento {
  tipo: TipoRequerimento;
  motivo: string;
  solicitadoPor: string;
  data: string;
  /** Presente só quando o pedido se refere a 1 beneficiário específico de um comprovante multi-beneficiário. */
  beneficiarioId?: string;
}

/** Status individual de cada beneficiário dentro de um comprovante multi-beneficiário (fatura técnica). */
export interface StatusBeneficiarioComprovante {
  beneficiarioId: string;
  status: StatusComprovante;
  comentario?: string;
}

export interface Comprovante {
  id: string;
  /** Um envio pode ter mais de um arquivo complementar (ex: fatura técnica + comprovante de pagamento). */
  arquivos: ArquivoAnexado[];
  beneficiarioIds: string[];
  competencia: string;
  isRetroativo: boolean;
  justificativaAtraso?: string;
  /** Campos extraídos do documento — usado quando há 1 único beneficiário. */
  camposExtraidos: CampoExtraido[];
  /** Usado quando `beneficiarioIds.length > 1` (ex: fatura técnica) — 1 conjunto de campos por beneficiário. */
  gruposExtraidos?: { beneficiarioId: string; campos: CampoExtraido[] }[];
  /** Justificativas do Servidor quando o valor extraído diverge do valor cadastrado — 1 por
   *  beneficiário divergente, obrigatória (≥3 palavras) antes de confirmar aquele beneficiário. */
  justificativasDivergencia?: { beneficiarioId: string; texto: string }[];
  /** `true` quando o Servidor optou por "Continuar mesmo assim" após ver que a operadora
   *  identificada no documento diverge do cadastro de algum beneficiário — sinaliza para o
   *  Analista/Gerência que pode valer a pena solicitar um requerimento de mudança de plano. */
  operadoraDivergenteCadastro?: boolean;
  /** Status geral do comprovante (fila, badges). Em comprovantes multi-beneficiário, é derivado de `statusPorBeneficiario`. */
  status: StatusComprovante;
  /** Usado quando `beneficiarioIds.length > 1` — permite aprovar/corrigir cada beneficiário individualmente. */
  statusPorBeneficiario?: StatusBeneficiarioComprovante[];
  /** Versões anteriores do arquivo — preservadas ao substituir (ilegível) ou reenviar (correção solicitada). */
  versoesAnteriores?: { arquivo: string; dataEnvio: string; status: StatusComprovante }[];
  /** Pedido ativo do Analista/Gerência por um documento complementar — não altera `status`;
   *  removido automaticamente quando um novo documento chega para o beneficiário/competência. */
  solicitacaoComplementar?: SolicitacaoComplementar;
  /** Pedido ativo do Analista/Gerência para que o Servidor abra um requerimento (mudança de
   *  plano ou inclusão de dependente) em outro módulo — não altera `status`. */
  solicitacaoRequerimento?: SolicitacaoRequerimento;
  aprovacoes: AcaoComprovante[];
  dataEnvio: string;
  /** Fase 1 — leitura da IA em segundo plano: ISO de quando a leitura simulada termina
   *  (`em_leitura_ia` → `aguardando_conferencia`, ver `resolverLeiturasConcluidas`). */
  leituraConcluiEm?: string;
}

export const statusComprovanteLabels: Record<StatusComprovante, string> = {
  'processando': 'Processando',
  'ilegivel': 'Documento Ilegível',
  'revisao': 'Em Revisão',
  'em_analise': 'Em Análise',
  'correcao_solicitada': 'Correção Solicitada',
  'aprovado': 'Aprovado',
  'aprovado_com_ressalva': 'Aprovado com Ressalva',
  'recusado': 'Recusado',
  'retroativo_aguardando_aprovacao': 'Retroativo — Aguardando Aprovação',
  // Sem "(legado)" — são a mesma pendência que "Aguardando Aprovação", acionável por qualquer um
  // dos dois papéis (ver `statusComAcaoDisponivel`, admin.comprovantes.tsx); só o nome do status
  // é antigo (anterior à Etapa 1), não o comportamento.
  'retroativo_aguardando_analista': 'Retroativo — Aguardando Aprovação',
  'retroativo_aguardando_gerencia': 'Retroativo — Aguardando Aprovação',
  'retroativo_devolvido': 'Retroativo — Devolvido (legado)',
  'retroativo_aprovado': 'Retroativo Aprovado',
  'retroativo_recusado': 'Retroativo Recusado',
  'em_leitura_ia': 'Em Análise',
  'aguardando_conferencia': 'Aguardando sua Conferência',
  'aprovado_pelo_gerente': 'Aprovado pelo Gerente',
};

export const statusComprovanteCore: Record<StatusComprovante, { bg: string; fg: string }> = {
  'processando': { bg: '#fef3c7', fg: '#b45309' },
  'ilegivel': { bg: '#fee2e2', fg: '#dc2626' },
  'revisao': { bg: '#fef3c7', fg: '#b45309' },
  'em_analise': { bg: '#fef3c7', fg: '#b45309' },
  'correcao_solicitada': { bg: '#fef3c7', fg: '#b45309' },
  'aprovado': { bg: '#dcfce7', fg: '#166534' },
  'aprovado_com_ressalva': { bg: '#fef3c7', fg: '#b45309' },
  'recusado': { bg: '#fee2e2', fg: '#dc2626' },
  'retroativo_aguardando_aprovacao': { bg: '#ede9fe', fg: '#6d28d9' },
  'retroativo_aguardando_analista': { bg: '#ede9fe', fg: '#6d28d9' },
  'retroativo_aguardando_gerencia': { bg: '#ede9fe', fg: '#6d28d9' },
  'retroativo_devolvido': { bg: '#ede9fe', fg: '#6d28d9' },
  'retroativo_aprovado': { bg: '#dcfce7', fg: '#166534' },
  'retroativo_recusado': { bg: '#fee2e2', fg: '#dc2626' },
  'em_leitura_ia': { bg: '#fef3c7', fg: '#b45309' },
  'aguardando_conferencia': { bg: '#dbeafe', fg: '#1d4ed8' },
  'aprovado_pelo_gerente': { bg: '#e0f2fe', fg: '#075985' },
};

/**
 * Cenário de referência do Módulo de Pagamento (Carlos Eduardo Ramos e grupo familiar).
 * Independente de `servidorAtual`/`dependentes` (usados no Módulo de Cadastro) — mantém
 * o escopo do pagamento isolado, sem alterar dados de outros módulos.
 */
export interface BeneficiarioPagamento {
  id: string;
  nome: string;
  parentesco: 'Titular' | 'Cônjuge' | 'Filho';
  /** Só presente no `Titular` do grupo — é a unidade de classificação do Fechamento de
   *  Pagamento (`fechamento-pagamento.ts`): o Fechamento classifica **servidores** (titulares),
   *  não cada dependente isoladamente. Identificador ilustrativo deste cenário do Módulo de
   *  Pagamento, propositalmente isolado do cenário de `servidoresList` (mesma decisão de
   *  cenários de dados isolados já registrada acima — "Carlos/Marina/Pedro vs. João/Ana") —
   *  não corresponde a nenhuma matrícula de `servidoresList`. */
  matricula?: string;
  /** Idem `matricula` — só presente no Titular, ilustrativo, isolado de `servidorAtual.cpf`.
   *  Usado no cabeçalho do Comprovante de Rendimentos (`fechamento-pagamento.ts`). */
  cpf?: string;
  operadora: string;
  valorCadastrado: number;
  situacao: 'ativo' | 'pendente_documentacao' | 'inativo';
  /** Modalidade do plano deste beneficiário — determina a exigência documental do grupo de
   *  envio que ele integra (Etapa 3). Não é mais um valor único e global do sistema. */
  modalidadePlano: ModalidadePlano;
  /** Quando presente, este beneficiário tem comprovação coletiva feita pela associação —
   *  não participa de envio individual, não entra em checklist de pendência, e não aparece
   *  no alerta de "competência incompleta". Independente de `servidorAtual.associacao`
   *  (Módulo de Cadastro), que cobre o titular inteiro; aqui é por beneficiário. */
  associacao?: string;
  /** Fase 2 — PROPOSTA EM AVALIAÇÃO (GERDAB), DADO DEMONSTRATIVO: valor coberto estimado a partir da
   *  leitura do contrato no cadastro. Usado só para o alerta informativo "Difere da estimativa do
   *  contrato" no comprovante; nunca altera o cadastro nem a divergência cadastral (RN014). */
  valorContratoEstimado?: number;
  /** Fase 3 (HU01) — e-mail cadastrado (fictício), só no Titular: destino do "Enviar para meu e-mail"
   *  do Comprovante de Rendimentos. Ausente = opção desabilitada com orientação para Meus Dados. */
  email?: string;
}

/**
 * Cenário de referência "de fábrica": Carlos e Marina compartilham operadora e modalidade
 * (formam 1 grupo de envio); Pedro está vinculado a uma associação (comprovação coletiva,
 * excluído do envio individual sem bloquear Carlos/Marina). Demonstra automaticamente o
 * padrão "titular em operadora normal + dependente em associação" — ver docs/MODULO_PAGAMENTO.md
 * para como editar estes registros e demonstrar os outros 2 padrões descritos pelo stakeholder.
 */
export const beneficiariosPagamento: BeneficiarioPagamento[] = [
  { id: 'ben-titular', nome: 'Carlos Eduardo Ramos', matricula: '50001', cpf: '111.222.333-44', parentesco: 'Titular', operadora: 'Assefaz', valorCadastrado: 420, situacao: 'ativo', modalidadePlano: 'individual_familiar', valorContratoEstimado: 420, email: 'carlos.ramos@email-demo.gov.br' },
  { id: 'ben-conjuge', nome: 'Marina Ramos', parentesco: 'Cônjuge', operadora: 'Assefaz', valorCadastrado: 310, situacao: 'ativo', modalidadePlano: 'individual_familiar', valorContratoEstimado: 300 },
  { id: 'ben-filho', nome: 'Pedro Ramos', parentesco: 'Filho', operadora: 'Assefaz', valorCadastrado: 310, situacao: 'ativo', modalidadePlano: 'individual_familiar', associacao: 'Assetran' },
];

export const analistaReferencia = "Sarah Santos";
export const gerenteReferencia = "Francisco";
/** Matrícula ilustrativa do gerente de referência (dados demonstrativos) — registrada nas ações
 *  exclusivas da Gerência (aprovação por exceção, correção de valores). */
export const gerenteMatriculaReferencia = "70010";

export const competenciaAtual = "2026-07";
export const competenciaRetroativa = "2026-05";

/** Competências já fechadas (anteriores à atual) elegíveis para envio retroativo. */
export const competenciasFechadas = ["2026-04", "2026-05", "2026-06"];

/** Registro de que o servidor concluiu a montagem do envio daquela competência. */
export interface ConclusaoCompetencia {
  competencia: string;
  concluidoEm: string;
}

/** Observação excepcional e manual da GERDAB para o NURFI sobre um servidor inadimplente em uma
 *  competência — complementa (nunca substitui) os campos estruturados Situação/Motivo. */
export interface ObservacaoNurfi {
  beneficiarioId: string;
  competencia: string;
  texto: string;
  registradoPor: string;
  data: string;
}

/** Registro de que o servidor optou conscientemente por seguir sem o comprovante de um beneficiário. */
export interface BeneficiarioDispensado {
  beneficiarioId: string;
  competencia: string;
  motivo: "continuar_sem_comprovante";
  data: string;
}

const nomesMeses = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export function formatCompetencia(competencia: string): string {
  const [ano, mes] = competencia.split("-");
  const nome = nomesMeses[Number(mes) - 1] ?? mes;
  return `${nome}/${ano}`;
}

export const comprovantes: Comprovante[] = [
  // Exemplo 1: individual aprovado
  {
    id: "comp001",
    arquivos: [{ nome: "boleto_julho_carlos.pdf", documentos: [{ tipo: "boleto" }] }],
    beneficiarioIds: ["ben-titular"],
    competencia: competenciaAtual,
    isRetroativo: false,
    camposExtraidos: [
      { chave: 'nome', valor: 'Carlos Eduardo Ramos', origem: 'ocr', confianca: 'alta' },
      { chave: 'cpf', valor: '123.456.789-00', origem: 'ocr', confianca: 'alta' },
      { chave: 'operadora', valor: 'Assefaz', origem: 'ocr', confianca: 'alta' },
      { chave: 'competencia', valor: '2026-07', origem: 'ocr', confianca: 'alta' },
      { chave: 'valor', valor: '420.00', origem: 'ocr', confianca: 'alta' },
      { chave: 'vencimento', valor: '10/07/2026', origem: 'ocr', confianca: 'media' },
    ],
    status: 'aprovado',
    aprovacoes: [
      { etapa: 'analista', acao: 'aprovado', aprovadoPor: 'Sarah Santos', data: '2026-08-01', comentario: 'Campos conferidos' }
    ],
    dataEnvio: '2026-08-01T09:30:00Z',
  },
  // Exemplo 2: em análise
  {
    id: "comp002",
    arquivos: [{ nome: "recibo_julho_marina.pdf", documentos: [{ tipo: "recibo" }] }],
    beneficiarioIds: ["ben-conjuge"],
    competencia: competenciaAtual,
    isRetroativo: false,
    camposExtraidos: [
      { chave: 'nome', valor: 'Marina Ramos', origem: 'ocr', confianca: 'alta' },
      { chave: 'cpf', valor: '234.567.890-11', origem: 'ocr', confianca: 'alta' },
      { chave: 'competencia', valor: '2026-07', origem: 'ocr', confianca: 'alta' },
      { chave: 'valor', valor: '310.00', origem: 'ocr', confianca: 'alta' },
      { chave: 'vencimento', valor: '08/07/2026', origem: 'ocr', confianca: 'media' },
    ],
    status: 'em_analise',
    aprovacoes: [],
    dataEnvio: '2026-08-02T14:15:00Z',
  },
  // Exemplo 3: ilegível com opção de reenvio
  {
    id: "comp003",
    arquivos: [{ nome: "boleto_julho_pedro_ilegivel.pdf", documentos: [{ tipo: "boleto" }] }],
    beneficiarioIds: ["ben-filho"],
    competencia: competenciaAtual,
    isRetroativo: false,
    camposExtraidos: [],
    status: 'ilegivel',
    aprovacoes: [],
    dataEnvio: '2026-08-03T11:00:00Z',
  },
  // Exemplo 4: retroativo aguardando analista — retroativo leve LEGADO, mantido só como referência
  // histórica simulada (o legado não recebe mais envios novos; competências passadas passam a ser
  // tratadas pelo Ressarcimento Retroativo, módulo novo — ver `ressarcimento-retroativo.ts`). Dado
  // mockado: o status não foi alterado por causa da reorganização de telas/abas.
  {
    id: "comp004",
    arquivos: [{ nome: "recibo_maio_carlos_retroativo.pdf", documentos: [{ tipo: "recibo" }] }],
    beneficiarioIds: ["ben-titular"],
    competencia: competenciaRetroativa,
    isRetroativo: true,
    justificativaAtraso: 'Comprovante foi enviado pelo banco com atraso no mês anterior',
    camposExtraidos: [
      { chave: 'nome', valor: 'Carlos Eduardo Ramos', origem: 'ocr', confianca: 'alta' },
      { chave: 'cpf', valor: '123.456.789-00', origem: 'ocr', confianca: 'alta' },
      { chave: 'competencia', valor: '2026-05', origem: 'ocr', confianca: 'alta' },
      { chave: 'valor', valor: '420.00', origem: 'ocr', confianca: 'alta' },
      { chave: 'vencimento', valor: '08/05/2026', origem: 'ocr', confianca: 'media' },
    ],
    status: 'retroativo_aguardando_aprovacao',
    aprovacoes: [],
    dataEnvio: '2026-08-04T10:00:00Z',
  },
  // Exemplo 5: retroativo com divergência de valor
  {
    id: "comp005",
    arquivos: [{ nome: "demonstrativo_julho_carlos_divergente.pdf", documentos: [{ tipo: "demonstrativo" }] }],
    beneficiarioIds: ["ben-titular"],
    competencia: competenciaAtual,
    isRetroativo: false,
    camposExtraidos: [
      { chave: 'nome', valor: 'Carlos Eduardo Ramos', origem: 'ocr', confianca: 'alta' },
      { chave: 'cpf', valor: '123.456.789-00', origem: 'ocr', confianca: 'alta' },
      { chave: 'competencia', valor: '2026-07', origem: 'ocr', confianca: 'alta' },
      { chave: 'valor', valor: '520.00', origem: 'ocr', confianca: 'alta' }, // Divergente do cadastrado (420)
      { chave: 'vencimento', valor: '10/07/2026', origem: 'ocr', confianca: 'media' },
    ],
    status: 'em_analise',
    aprovacoes: [],
    dataEnvio: '2026-08-05T09:45:00Z',
  },
];
