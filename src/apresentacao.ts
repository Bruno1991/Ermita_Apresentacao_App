import { type Esquema, ID, INVALIDO, lista, montar, texto } from 'kit-campo/esquema';
import type { CabecalhoDoTurno, TurnoCompartilhado } from 'kit-campo/turno';

/** A Apresentação de Equipe: o formulário, o cadastro de eletricistas e o texto do início de turno. Sem DOM. */

export const VEICULOS = {
  CAMINHAO: '🚚 Caminhão',
  SAVEIRO: '🚗 Saveiro',
  HILUX_BOX: '🛻 Hilux Box',
  HILUX_MAGIRUS: '🛻 Hilux Magirus',
  MOTO: '🛵 Moto',
} as const;
export type Veiculo = keyof typeof VEICULOS;

export const CHECKLISTS = {
  checklistVeicular: 'Checklist Veicular',
  checklistFerramental: 'Checklist Ferramental',
  testeLuvas: 'Teste de luvas',
} as const;
export type Checklist = keyof typeof CHECKLISTS;

/** Campos que podem vir do cabeçalho da Folha de Produção (no hub). */
export const CAMPOS_DA_FOLHA = ['horaInicio', 'horaFim', 'equipe', 'bodycam', 'frota', 'nome1', 'nome2'] as const;
export type CampoDaFolha = (typeof CAMPOS_DA_FOLHA)[number];

export interface Apresentacao {
  dupla: boolean;
  /** HH:MM. */
  horaInicio: string;
  horaFim: string;
  equipe: string;
  pda: string;
  telefonePda: string;
  bodycam: string;
  localidade: string;
  /** '' = não escolhido. */
  veiculo: Veiculo | '';
  frota: string;
  nome1: string;
  telefone1: string;
  nome2: string;
  telefone2: string;
  checklistVeicular: boolean;
  checklistFerramental: boolean;
  testeLuvas: boolean;
  /** Dia (AAAA-MM-DD) em que um checklist foi marcado: em outro dia eles abrem desmarcados. */
  checklistsEm: string;
  /** Frase livre do eletricista, no fim do texto. */
  frase: string;
  /**
   * O que veio sozinho da Folha, por campo: enquanto o campo tiver esse valor (não foi mexido), ele acompanha o turno
   * da Folha; digitado à mão, fica.
   */
  daFolha: Partial<Record<CampoDaFolha | 'dupla', string>>;
}

/**
 * Último telefone digitado para um eletricista: volta sozinho quando o nome aparece de novo (sem tela de cadastro: os
 * nomes vêm da Folha ou são digitados).
 */
export interface Eletricista {
  id: string;
  nome: string;
  telefone: string;
}

export interface Estado {
  versao: 1;
  form: Apresentacao;
  /** Os telefones lembrados (`Eletricista`), o mais recente primeiro, até TELEFONES_LEMBRADOS. */
  eletricistas: Eletricista[];
}

export const TELEFONES_LEMBRADOS = 30;

export function apresentacaoVazia(): Apresentacao {
  return {
    dupla: true,
    horaInicio: '',
    horaFim: '',
    equipe: '',
    pda: '',
    telefonePda: '',
    bodycam: '',
    localidade: '',
    veiculo: '',
    frota: '',
    nome1: '',
    telefone1: '',
    nome2: '',
    telefone2: '',
    checklistVeicular: false,
    checklistFerramental: false,
    testeLuvas: false,
    checklistsEm: '',
    frase: '',
    daFolha: {},
  };
}

export const estadoVazio = (): Estado => ({ versao: 1, form: apresentacaoVazia(), eletricistas: [] });

// --- Leitura do gravado -------------------------------------------------------------------------------------------

const marcado = (v: unknown): boolean => v === true;

function lerDaFolha(v: unknown): Apresentacao['daFolha'] {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  return Object.fromEntries([...CAMPOS_DA_FOLHA, 'dupla'].flatMap((k) => (typeof o[k] === 'string' ? [[k, o[k]]] : [])));
}

const APRESENTACAO: Esquema<Apresentacao> = {
  dupla: (v) => v !== false,
  horaInicio: texto,
  horaFim: texto,
  equipe: texto,
  pda: texto,
  telefonePda: texto,
  bodycam: texto,
  localidade: texto,
  veiculo: (v) => (typeof v === 'string' && v in VEICULOS ? (v as Veiculo) : ''),
  frota: texto,
  nome1: texto,
  telefone1: texto,
  nome2: texto,
  telefone2: texto,
  checklistVeicular: marcado,
  checklistFerramental: marcado,
  testeLuvas: marcado,
  checklistsEm: texto,
  frase: texto,
  daFolha: lerDaFolha,
};

const ELETRICISTA: Esquema<Eletricista> = { id: ID, nome: (v) => texto(v).trim() || INVALIDO, telefone: texto };

export const ESTADO: Esquema<Estado> = {
  versao: (v) => (v === 1 ? 1 : INVALIDO),
  // Nenhum leitor do formulário invalida: campo ilegível volta vazio e o resto fica.
  form: (v) => montar(APRESENTACAO, v) ?? apresentacaoVazia(),
  eletricistas: (v) => lista(ELETRICISTA, v).slice(0, TELEFONES_LEMBRADOS),
};

// --- Regras --------------------------------------------------------------------------------------------------------

/** AAAA-MM-DD no fuso do aparelho. */
export function hojeISO(agora = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
}

/** Checklists marcados em outro dia abrem desmarcados (são de cada turno). */
export function checklistsDoDia(f: Apresentacao, hoje: string): Apresentacao {
  if (f.checklistsEm === hoje) return f;
  return { ...f, checklistVeicular: false, checklistFerramental: false, testeLuvas: false, checklistsEm: '' };
}

/** O que a Folha manda, campo a campo. */
function valoresDaFolha(turno: TurnoCompartilhado): Partial<Record<CampoDaFolha | 'dupla', string>> {
  const c: CabecalhoDoTurno | undefined = turno.cabecalho;
  const v: Partial<Record<CampoDaFolha | 'dupla', string>> = { equipe: turno.equipe };
  if (c) {
    Object.assign(v, { horaInicio: c.horaInicio, horaFim: c.horaFim, frota: c.viatura, bodycam: c.bodycams.join(' / '), nome1: c.eletricistas[0] ?? '' });
    if (c.eletricistas.length) {
      v.dupla = c.eletricistas.length > 1 ? 'dupla' : 'solo';
      v.nome2 = c.eletricistas[1] ?? '';
    }
  }
  return v;
}

/**
 * Ao abrir no hub: cada campo que a Folha tem recebe o valor dela, se estiver vazio ou ainda com o que veio da Folha
 * antes (o digitado à mão fica). O telefone do eletricista que mudou vem do cadastro. Devolve um formulário novo.
 */
export function receberDaFolha(f: Apresentacao, turno: TurnoCompartilhado | null, eletricistas: readonly Eletricista[]): Apresentacao {
  if (!turno) return f;
  const novo: Apresentacao = { ...f, daFolha: { ...f.daFolha } };
  for (const [campo, valor] of Object.entries(valoresDaFolha(turno)) as [CampoDaFolha | 'dupla', string][]) {
    if (!valor) continue;
    if (campo === 'dupla') {
      const atual = novo.dupla ? 'dupla' : 'solo';
      if (novo.daFolha.dupla === undefined || novo.daFolha.dupla === atual) novo.dupla = valor === 'dupla';
      novo.daFolha.dupla = valor;
      continue;
    }
    const atual = novo[campo].trim();
    if (atual !== '' && atual !== novo.daFolha[campo]) continue;
    if (atual !== valor && (campo === 'nome1' || campo === 'nome2')) {
      const tel = campo === 'nome1' ? 'telefone1' : 'telefone2';
      novo[tel] = telefoneDe(valor, eletricistas) || (atual ? '' : novo[tel]);
    }
    novo[campo] = valor;
    novo.daFolha[campo] = valor;
  }
  return novo;
}

/**
 * Lembra o telefone digitado para o nome (o mais recente primeiro; telefone apagado esquece o nome). Devolve a lista nova.
 */
export function lembrarTelefone(lembrados: readonly Eletricista[], nome: string, telefone: string, id: string): Eletricista[] {
  const n = nome.trim();
  if (!n) return [...lembrados];
  const outros = lembrados.filter((e) => e.nome.toLocaleUpperCase('pt-BR') !== n.toLocaleUpperCase('pt-BR'));
  return (telefone.trim() ? [{ id, nome: n, telefone: telefone.trim() }, ...outros] : outros).slice(0, TELEFONES_LEMBRADOS);
}

/** Telefone lembrado para este nome ('' se não houver). */
export function telefoneDe(nome: string, cadastro: readonly Eletricista[]): string {
  const n = nome.trim().toLocaleUpperCase('pt-BR');
  return n ? (cadastro.find((e) => e.nome.toLocaleUpperCase('pt-BR') === n)?.telefone ?? '') : '';
}

/** "(69) 9 9999-9999" com 11 dígitos, "(69) 9999-9999" com 10; outro tamanho fica como foi digitado. */
export function formatarTelefone(t: string): string {
  const d = t.replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d[2]} ${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return t.trim();
}

/** Campos sem os quais o texto não sai, na ordem da tela. */
export type Falta = 'horaInicio' | 'horaFim' | 'equipe' | 'nome1' | 'nome2';

export function faltas(f: Apresentacao): Falta[] {
  const out: Falta[] = [];
  if (!f.horaInicio) out.push('horaInicio');
  if (!f.horaFim) out.push('horaFim');
  if (!f.equipe.trim()) out.push('equipe');
  if (!f.nome1.trim()) out.push('nome1');
  if (f.dupla && !f.nome2.trim()) out.push('nome2');
  return out;
}

/** "09:00" → "09:00h". */
const hora = (h: string) => (h ? `${h}h` : '');

/**
 * O texto do Copiar e do Compartilhar (WhatsApp: *negrito*). Linha de campo vazio não sai; os checklists só saem
 * marcados; o eletricista 2 só na dupla.
 */
export function textoApresentacao(f: Apresentacao): string {
  const linha = (rotulo: string, valor: string) => (valor.trim() ? [`${rotulo}: ${valor.trim()}`] : []);
  const bloco = (...linhas: string[][]) => linhas.flat();
  // O nome na linha de baixo: nome comprido não quebra no meio da linha do rótulo.
  const eletricista = (n: 1 | 2, nome: string, tel: string) => bloco(nome.trim() ? [`👷🏼‍♂️ Eletricista ${n}:`, nome.trim()] : [], linha('📱 Telefone', tel));
  const blocos = [
    bloco(
      linha('⌚ Horário', [hora(f.horaInicio), hora(f.horaFim)].filter(Boolean).join(' às ')),
      linha('⚡ Equipe', f.equipe),
      linha('🤖 PDA', f.pda),
      linha('📱 Telefone', f.telefonePda),
      linha('📷 BODYCAM', f.bodycam),
    ),
    bloco(linha('📍 Localidade', f.localidade), linha('Tipo Veículo', f.veiculo ? VEICULOS[f.veiculo] : ''), linha('FROTA', f.frota)),
    eletricista(1, f.nome1, f.telefone1),
    f.dupla ? eletricista(2, f.nome2, f.telefone2) : [],
    (Object.keys(CHECKLISTS) as Checklist[]).flatMap((c) => (f[c] ? [`📝 ${CHECKLISTS[c]}: FEITO`] : [])),
    f.frase.trim() ? [f.frase.trim()] : [],
  ].filter((b) => b.length);
  return ['*Início de Turno*', ...blocos.map((b) => b.join('\n'))].join('\n\n');
}
