/**
 * Contrato entre os dados do Reino e a cena desenhada.
 * A cena só mostra o que chega por aqui: nenhum estado é inventado dentro dela.
 */
export const CARGOS = ["orquestrador", "desenvolvedor", "pesquisador", "revisor", "testador", "outro"] as const;
export type Cargo = (typeof CARGOS)[number];

/**
 * - ocioso: sem tarefa.
 * - trabalhando: executando uma tarefa.
 * - aguardando: esperando outra tarefa ou recurso.
 * - reuniao: em reunião com outros funcionários.
 * - erro: a última execução falhou.
 * - audiencia: pediu uma decisão humana; sobe a escadaria com papéis e espera diante do trono.
 */
export const ESTADOS = ["ocioso", "trabalhando", "aguardando", "reuniao", "erro", "audiencia"] as const;
export type EstadoFuncionario = (typeof ESTADOS)[number];

/** Aparência do personagem. Cores em hex (#rrggbb). O acessório vem do cargo, para o cargo ser reconhecível. */
export type Aparencia = {
  pele: string;
  roupa: string;
  detalhe: string;
  capuz: boolean;
  chifres: boolean;
};

export type FuncionarioNaCena = {
  id: string;
  nome: string;
  cargo: Cargo;
  estado: EstadoFuncionario;
  aparencia: Aparencia;
};

/** Para onde a câmera olha ao abrir. */
export type Foco = "geral" | "escritorio" | "trono" | "salao";

export type CenaProps = {
  funcionarios: FuncionarioNaCena[];
  dono: { nome: string; aparencia: Aparencia };
  foco?: Foco;
  selecionado?: string | null;
  onSelecionar?: (id: string | null) => void;
  className?: string;
};

export const APARENCIA_PADRAO_DONO: Aparencia = { pele: "#c9b8a0", roupa: "#0f1a13", detalhe: "#c9a24a", capuz: false, chifres: false };
