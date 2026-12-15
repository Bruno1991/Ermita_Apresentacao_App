import { CheckCircle2, Circle, ClipboardCheck, Clock, Crosshair, LoaderCircle, MessageSquareText, Trash2, UserCog, Users } from 'lucide';
import { acoesTexto } from 'kit-campo/acoes';
import { compartilharTexto } from 'kit-campo/compartilhar';
import { copiarTexto } from 'kit-campo/copiar';
import { btn, BTN_CHOICE, BTN_LINK, byId, h, icon, inputAttrs, marcarEscolha, marcarFaltando, onEnter, PAINEL, secao } from 'kit-campo/dom';
import { closeModal, openModal, showToast } from 'kit-campo/feedback';
import { androidBridge } from 'kit-campo/platform';
import {
  type Apresentacao,
  type Cadastrado,
  type Checklist,
  CHECKLISTS,
  type Falta,
  faltas,
  formatarTelefone,
  hojeISO,
  telefoneDe,
  textoApresentacao,
  type Veiculo,
  VEICULOS,
} from './apresentacao';
import { ErroDeConfiguracao, pegarPosicao } from './gps';

/** Um cadastro do aparelho (eletricistas, PDAs): a tela não é redesenhada ao mudar (o que foi digitado fica). */
export interface CadastroProps {
  get: () => readonly Cadastrado[];
  add: (nome: string, telefone: string) => void;
  remove: (id: string) => void;
}

export interface TelaProps {
  inicial: Apresentacao;
  /** Nomes do cabeçalho da Folha (no hub), oferecidos na lista junto com os cadastrados. */
  nomesDaFolha: readonly string[];
  eletricistas: CadastroProps;
  pdas: CadastroProps;
  /** A cada alteração, com o formulário inteiro. */
  onChange: (f: Apresentacao) => void;
}

type CampoTexto = Exclude<{ [K in keyof Apresentacao]: Apresentacao[K] extends string ? K : never }[keyof Apresentacao], 'veiculo' | 'checklistsEm'>;

const ROTULO_FALTA: Record<Falta, string> = { horaInicio: 'início do horário', horaFim: 'fim do horário', equipe: 'equipe', nome1: 'Eletricista 1', nome2: 'Eletricista 2' };
const PLACEHOLDER_TELEFONE = '(DD) 9 XXXX-XXXX';
/** Valor da opção "Outro" das listas: digitar à mão. */
const OUTRO = '\u0000outro';

const rotulo = (id: string, texto: string) => h('label', { for: id, class: 'lbl' }, texto);
const bloco = (...filhos: HTMLElement[]) => h('div', null, ...filhos);
const chave = (s: string) => s.trim().toLocaleUpperCase('pt-BR');

/** Sem repetir (maiúsculas e minúsculas contam iguais) e sem vazio. */
function semRepetir(valores: readonly string[]): string[] {
  const vistos = new Set<string>();
  return valores.filter((v) => {
    const k = chave(v);
    if (!k || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

/** O que a lista "com Outro" entrega à tela. */
interface Escolha {
  lista: HTMLSelectElement;
  /** Só aparece com "Outro" escolhido. */
  outro: HTMLInputElement;
  telefone: HTMLInputElement;
  /** Refaz as opções (o cadastro mudou), mantendo o valor. */
  atualizar: () => void;
  /** O que marcar quando falta: a lista, ou o campo do Outro se ele estiver aberto. */
  campoVisivel: () => HTMLElement;
}

export function apresentacaoScreen(p: TelaProps): HTMLElement {
  const f: Apresentacao = structuredClone(p.inicial);
  const previa = h('pre', { id: 'apresentacao-texto', class: `${PAINEL} p-4 text-sm text-fg whitespace-pre-wrap break-words font-sans` });

  function mudou(): void {
    previa.textContent = textoApresentacao(f);
    p.onChange(structuredClone(f));
  }

  /** Campo de texto ligado ao formulário; `aoSair` acerta o texto (telefone) quando o campo perde o foco. */
  function campo(chaveF: CampoTexto, id: string, attrs: Record<string, string> = {}, aoSair?: (v: string) => string): HTMLInputElement {
    const el = h('input', { id, class: 'field', autocomplete: 'off', ...inputAttrs('text'), ...attrs, value: f[chaveF] });
    el.addEventListener('input', () => {
      f[chaveF] = el.value;
      mudou();
    });
    if (aoSair)
      el.addEventListener('change', () => {
        const v = aoSair(el.value);
        if (v === el.value) return;
        el.value = v;
        f[chaveF] = v;
        mudou();
      });
    return el;
  }
  const telefone = (chaveF: CampoTexto, id: string) => campo(chaveF, id, { inputmode: 'tel', placeholder: PLACEHOLDER_TELEFONE }, formatarTelefone);

  /**
   * Lista dos cadastrados (e, nos eletricistas, os da Folha) com "Outro" no fim, que abre o campo para digitar. Escolher
   * da lista traz o telefone do cadastro; o telefone de quem saiu não fica para o próximo.
   */
  function escolhaComOutro(o: {
    id: string;
    nomeK: CampoTexto;
    telK: CampoTexto;
    cadastro: CadastroProps;
    extras?: readonly string[];
    vazio: string;
    placeholderOutro: string;
    inputmode?: string;
  }): Escolha {
    const lista = h('select', { id: `${o.id}-lista`, class: 'field' });
    const outro = campo(o.nomeK, `${o.id}-nome`, { placeholder: o.placeholderOutro, 'aria-label': o.placeholderOutro, ...(o.inputmode ? { inputmode: o.inputmode } : {}) });
    const tel = telefone(o.telK, `${o.id}-telefone`);
    const opcoes = () => semRepetir([...(o.extras ?? []), ...o.cadastro.get().map((c) => c.nome)]);

    /** Telefone para o nome novo: o do cadastro; sem cadastro, apaga só se era o do anterior. */
    function trocarTelefone(anterior: string): void {
      const doCadastro = telefoneDe(f[o.nomeK], o.cadastro.get());
      if (doCadastro) tel.value = doCadastro;
      else if (tel.value && tel.value === telefoneDe(anterior, o.cadastro.get())) tel.value = '';
      else return;
      f[o.telK] = tel.value;
    }

    function mostrarOutro(on: boolean): void {
      outro.classList.toggle('hidden', !on);
    }

    function atualizar(): void {
      const valores = opcoes();
      lista.replaceChildren(h('option', { value: '' }, o.vazio), ...valores.map((v) => h('option', { value: v }, v)), h('option', { value: OUTRO }, 'Outro (digitar)'));
      const atual = chave(f[o.nomeK]);
      const naLista = valores.find((v) => chave(v) === atual);
      lista.value = !atual ? (lista.value === OUTRO && !outro.classList.contains('hidden') ? OUTRO : '') : (naLista ?? OUTRO);
      mostrarOutro(lista.value === OUTRO);
    }

    lista.addEventListener('change', () => {
      const anterior = f[o.nomeK];
      if (lista.value === OUTRO) {
        mostrarOutro(true);
        // Quem estava escolhido na lista não vira o "digitado": o campo abre vazio.
        if (opcoes().some((v) => chave(v) === chave(anterior))) f[o.nomeK] = outro.value = '';
        outro.focus();
      } else {
        mostrarOutro(false);
        f[o.nomeK] = outro.value = lista.value;
      }
      trocarTelefone(anterior);
      mudou();
    });
    let antes = outro.value;
    outro.addEventListener('focus', () => (antes = outro.value));
    outro.addEventListener('change', () => {
      trocarTelefone(antes);
      antes = outro.value;
      mudou();
    });
    atualizar();
    return { lista, outro, telefone: tel, atualizar, campoVisivel: () => (outro.classList.contains('hidden') ? lista : outro) };
  }

  // --- Solo / Dupla ----------------------------------------------------------------------------------------------

  const grupo2 = h('div', { class: 'space-y-3 border-t border-fg/10 pt-4' });
  const modos = (['Solo', 'Dupla'] as const).map((m) =>
    h('button', { type: 'button', 'data-modo': m, class: `${BTN_CHOICE} flex-1 min-h-12 text-sm`, onClick: () => { setDupla(m === 'Dupla'); mudou(); } }, m),
  );
  function setDupla(d: boolean): void {
    f.dupla = d;
    grupo2.classList.toggle('hidden', !d);
    for (const b of modos) marcarEscolha(b, (b.dataset.modo === 'Dupla') === d);
  }

  // --- Eletricistas e PDA -------------------------------------------------------------------------------------------

  const eletricistas = ([1, 2] as const).map((n) =>
    escolhaComOutro({
      id: `eletricista${n}`,
      nomeK: n === 1 ? 'nome1' : 'nome2',
      telK: n === 1 ? 'telefone1' : 'telefone2',
      cadastro: p.eletricistas,
      extras: p.nomesDaFolha,
      vazio: 'Escolher eletricista…',
      placeholderOutro: 'Nome do eletricista',
    }),
  );
  const blocoEletricista = (n: 1 | 2) => {
    const e = eletricistas[n - 1]!;
    return h(
      'div',
      { class: 'space-y-2' },
      rotulo(`eletricista${n}-lista`, `👷 Eletricista ${n}`),
      e.lista,
      e.outro,
      bloco(rotulo(`eletricista${n}-telefone`, '📱 Telefone'), e.telefone),
    );
  };
  grupo2.append(blocoEletricista(2));

  const pda = escolhaComOutro({ id: 'pda', nomeK: 'pda', telK: 'telefonePda', cadastro: p.pdas, vazio: 'Escolher…', placeholderOutro: 'Número do PDA', inputmode: 'numeric' });

  // --- Localidade pelo GPS ----------------------------------------------------------------------------------------

  const localidade = campo('localidade', 'localidade', { placeholder: 'Ex.: Cacoal-RO' });
  let busca: AbortController | null = null;
  const botaoGps = h(
    'button',
    { type: 'button', id: 'btn-gps', class: `${btn('outline', 'icon')} text-brand-fg`, 'aria-label': 'Pegar a localidade pelo GPS', title: 'Pegar a localidade pelo GPS', onClick: () => void pegarLocalidade() },
    icon(Crosshair, 'w-5 h-5'),
  );

  async function pegarLocalidade(): Promise<void> {
    if (busca) return;
    busca = new AbortController();
    botaoGps.replaceChildren(icon(LoaderCircle, 'w-5 h-5 animate-spin'));
    botaoGps.setAttribute('aria-busy', 'true');
    showToast('Procurando a posição pelo GPS...', 'info');
    try {
      const [{ lat, lon }, { municipioMaisProximo, rotuloMunicipio }] = await Promise.all([pegarPosicao(busca.signal), import('./localidade')]);
      const m = municipioMaisProximo(lat, lon);
      if (!m) {
        showToast('Não encontrei um município perto desta posição: digite a localidade.', 'warning');
        return;
      }
      localidade.value = rotuloMunicipio(m);
      f.localidade = localidade.value;
      mudou();
      showToast(`Localidade: ${localidade.value}.`, 'success');
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      showToast((e as Error).message, 'warning');
      if (e instanceof ErroDeConfiguracao) androidBridge?.openSettings(e.tela);
    } finally {
      busca = null;
      botaoGps.replaceChildren(icon(Crosshair, 'w-5 h-5'));
      botaoGps.removeAttribute('aria-busy');
    }
  }

  // --- Veículo e frota --------------------------------------------------------------------------------------------

  const veiculo = h(
    'select',
    {
      id: 'veiculo',
      class: 'field',
      onChange: () => {
        f.veiculo = veiculo.value as Veiculo | '';
        mudou();
      },
    },
    h('option', { value: '' }, 'Escolher…'),
    (Object.keys(VEICULOS) as Veiculo[]).map((v) => h('option', { value: v, selected: v === f.veiculo }, VEICULOS[v])),
  );
  // Cabem uns 8 caracteres ("229/3132"); teclado de texto, que tem a barra.
  const frota = campo('frota', 'frota', { placeholder: '229/3132' });
  frota.classList.add('w-[calc(8ch+2.75rem)]');

  // --- Checklists: escolhas do kit (marcado/desmarcado), sem caixa nativa -------------------------------------------

  const checklists = (Object.keys(CHECKLISTS) as Checklist[]).map((c) => {
    const b = h('button', { type: 'button', id: `check-${c}`, class: `${BTN_CHOICE} w-full min-h-12 px-4 text-sm justify-start`, onClick: () => marcar(!f[c]) });
    const desenhar = () => {
      b.replaceChildren(icon(f[c] ? CheckCircle2 : Circle, 'w-5 h-5 shrink-0'), `📝 ${CHECKLISTS[c]}`, h('span', { class: 'ml-auto' }, f[c] ? 'FEITO' : ''));
      marcarEscolha(b, f[c]);
    };
    function marcar(on: boolean): void {
      f[c] = on;
      f.checklistsEm = hojeISO();
      desenhar();
      mudou();
    }
    desenhar();
    return b;
  });

  const frase = h('textarea', { id: 'frase', class: 'field', ...inputAttrs('longo'), rows: '3', placeholder: 'Uma frase para o grupo (opcional)' });
  frase.value = f.frase;
  frase.addEventListener('input', () => {
    f.frase = frase.value;
    mudou();
  });

  // --- Ações ------------------------------------------------------------------------------------------------------

  const campoDaFalta = (k: Falta): HTMLElement =>
    k === 'nome1' || k === 'nome2' ? eletricistas[k === 'nome1' ? 0 : 1]!.campoVisivel() : byId({ horaInicio: 'hora-inicio', horaFim: 'hora-fim', equipe: 'equipe' }[k]);

  function validar(): boolean {
    const falta = faltas(f);
    if (!falta.length) return true;
    for (const k of falta) marcarFaltando(campoDaFalta(k));
    campoDaFalta(falta[0]!).scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast(`Preencha: ${falta.map((k) => ROTULO_FALTA[k]).join(', ')}.`, 'warning');
    return false;
  }

  setDupla(f.dupla);
  previa.textContent = textoApresentacao(f);

  const linkCadastro = (id: string, texto: string, abrir: () => void) =>
    h('button', { type: 'button', id, class: BTN_LINK, onClick: abrir }, icon(UserCog, 'w-4 h-4 shrink-0'), texto);

  return h(
    'section',
    { id: 'screen-apresentacao', class: 'space-y-6' },
    secao(
      'Apresentação de Equipe',
      Users,
      h('div', { class: 'flex gap-3', role: 'group', 'aria-label': 'Solo ou dupla' }, modos),
      linkCadastro('btn-cadastro', 'Adicionar / excluir eletricistas', () =>
        abrirCadastro(CADASTRO_ELETRICISTAS, p.eletricistas, () => eletricistas.forEach((e) => e.atualizar())),
      ),
    ),
    secao(
      'Início de Turno',
      Clock,
      h(
        'div',
        { class: 'grid grid-cols-2 gap-3' },
        bloco(rotulo('hora-inicio', '⌚ Início'), campo('horaInicio', 'hora-inicio', inputAttrs('time'))),
        bloco(rotulo('hora-fim', '⌚ Fim'), campo('horaFim', 'hora-fim', inputAttrs('time'))),
      ),
      bloco(rotulo('equipe', '⚡ Equipe'), campo('equipe', 'equipe', { placeholder: 'Ex.: CACPL84' })),
      h(
        'div',
        { class: 'grid grid-cols-2 gap-3' },
        h('div', { class: 'space-y-2' }, rotulo('pda-lista', '🤖 PDA'), pda.lista, pda.outro),
        bloco(rotulo('pda-telefone', '📱 Telefone'), pda.telefone),
      ),
      linkCadastro('btn-cadastro-pda', 'Adicionar / excluir PDAs', () => abrirCadastro(CADASTRO_PDAS, p.pdas, pda.atualizar)),
      bloco(rotulo('bodycam', '📷 Bodycam'), campo('bodycam', 'bodycam', { inputmode: 'numeric' })),
      bloco(rotulo('localidade', '📍 Localidade'), h('div', { class: 'flex gap-2' }, localidade, botaoGps)),
      h('div', { class: 'flex gap-3 items-end' }, h('div', { class: 'flex-1 min-w-0' }, rotulo('veiculo', 'Tipo Veículo'), veiculo), bloco(rotulo('frota', 'Frota'), frota)),
    ),
    secao('Eletricistas', Users, blocoEletricista(1), grupo2),
    secao('Checklists', ClipboardCheck, h('div', { class: 'space-y-3' }, checklists), h('p', { class: 'text-xs text-muted' }, 'Só os marcados vão no texto. No dia seguinte eles abrem desmarcados.')),
    secao('Mensagem', MessageSquareText, bloco(rotulo('frase', 'Frase (opcional)'), frase), h('p', { class: 'lbl' }, 'Texto que vai ser enviado'), previa),
    acoesTexto({
      validar,
      onCopiar: () => void copiarTexto(textoApresentacao(f), 'Apresentação copiada.'),
      onCompartilhar: () => void compartilharTexto(textoApresentacao(f)),
    }),
  );
}

// --- Cadastros ------------------------------------------------------------------------------------------------------

interface TextosCadastro {
  titulo: string;
  /** Prefixo dos ids ("cadastro", "cadastro-pda"). */
  id: string;
  /** "eletricista", "PDA". */
  item: string;
  nome: { rotulo: string; placeholder: string; inputmode?: string; faltando: string };
}

const CADASTRO_ELETRICISTAS: TextosCadastro = {
  titulo: 'Eletricistas',
  id: 'cadastro',
  item: 'eletricista',
  nome: { rotulo: 'Nome', placeholder: 'Nome completo', faltando: 'Digite o nome do eletricista.' },
};
const CADASTRO_PDAS: TextosCadastro = {
  titulo: 'PDAs',
  id: 'cadastro-pda',
  item: 'PDA',
  nome: { rotulo: 'Número do PDA', placeholder: 'Ex.: 23537', inputmode: 'numeric', faltando: 'Digite o número do PDA.' },
};

/** Janela com os cadastrados (excluir) e o formulário para cadastrar outro. `mudou`: a lista mudou. */
function abrirCadastro(t: TextosCadastro, c: CadastroProps, mudou: () => void): void {
  const lista = h('ul', { class: 'space-y-2', 'data-testid': `${t.id}-itens` });
  const desenhar = () => {
    const itens = c.get();
    lista.replaceChildren(
      ...(itens.length === 0
        ? [h('li', { class: 'text-sm text-muted' }, `Nenhum ${t.item} cadastrado.`)]
        : itens.map((e) =>
            h(
              'li',
              { class: `${PAINEL} painel flex items-center justify-between gap-3 p-3` },
              h('div', { class: 'min-w-0' }, h('p', { class: 'text-sm font-bold text-fg break-words' }, e.nome), e.telefone && h('p', { class: 'text-xs text-muted' }, e.telefone)),
              h(
                'button',
                {
                  type: 'button',
                  class: btn('perigo', 'icon'),
                  'aria-label': `Excluir ${t.item} ${e.nome}`,
                  onClick: () => {
                    c.remove(e.id);
                    mudou();
                    desenhar();
                  },
                },
                icon(Trash2, 'w-5 h-5'),
              ),
            ),
          )),
    );
  };
  const adicionar = () => {
    if (!nome.value.trim()) {
      showToast(t.nome.faltando, 'warning');
      marcarFaltando(nome);
      nome.focus();
      return;
    }
    c.add(nome.value.trim().toLocaleUpperCase('pt-BR'), formatarTelefone(tel.value));
    mudou();
    nome.value = '';
    tel.value = '';
    desenhar();
    nome.focus();
  };
  const nome = h('input', { id: `${t.id}-nome`, class: 'field', autocomplete: 'off', placeholder: t.nome.placeholder, inputmode: t.nome.inputmode ?? null });
  const tel = h('input', { id: `${t.id}-telefone`, class: 'field', autocomplete: 'off', inputmode: 'tel', placeholder: PLACEHOLDER_TELEFONE, onKeydown: onEnter(adicionar) });
  desenhar();
  openModal(
    t.titulo,
    h(
      'div',
      { class: 'space-y-4' },
      lista,
      h(
        'div',
        { class: 'space-y-3 pt-3 border-t border-fg/10' },
        h('p', { class: 'lbl' }, `Cadastrar ${t.item}`),
        bloco(rotulo(`${t.id}-nome`, t.nome.rotulo), nome),
        bloco(rotulo(`${t.id}-telefone`, 'Telefone'), tel),
        h('button', { type: 'button', id: `btn-${t.id}-adicionar`, class: `${btn('primary')} w-full`, onClick: adicionar }, `Adicionar ${t.item}`),
      ),
    ),
    [{ label: 'Fechar', variant: 'neutral', onClick: closeModal }],
  );
}
