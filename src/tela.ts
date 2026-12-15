import { CheckCircle2, Circle, ClipboardCheck, Clock, Crosshair, LoaderCircle, MessageSquareText, Trash2, UserCog, Users } from 'lucide';
import { acoesTexto } from 'kit-campo/acoes';
import { compartilharTexto } from 'kit-campo/compartilhar';
import { copiarTexto } from 'kit-campo/copiar';
import { btn, BTN_CHOICE, BTN_LINK, byId, h, icon, inputAttrs, marcarEscolha, marcarFaltando, onEnter, PAINEL, secao } from 'kit-campo/dom';
import { closeModal, openModal, showToast } from 'kit-campo/feedback';
import { androidBridge } from 'kit-campo/platform';
import {
  type Apresentacao,
  type Checklist,
  CHECKLISTS,
  type Eletricista,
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

export interface TelaProps {
  inicial: Apresentacao;
  /** Nomes do cabeçalho da Folha (no hub), oferecidos na lista junto com os cadastrados. */
  nomesDaFolha: readonly string[];
  getEletricistas: () => readonly Eletricista[];
  onAddEletricista: (nome: string, telefone: string) => void;
  onRemoveEletricista: (id: string) => void;
  /** A cada alteração, com o formulário inteiro. */
  onChange: (f: Apresentacao) => void;
}

type CampoTexto = Exclude<{ [K in keyof Apresentacao]: Apresentacao[K] extends string ? K : never }[keyof Apresentacao], 'veiculo' | 'checklistsEm'>;

const ROTULO_FALTA: Record<Falta, string> = { horaInicio: 'início do horário', horaFim: 'fim do horário', equipe: 'equipe', nome1: 'Eletricista 1', nome2: 'Eletricista 2' };
const PLACEHOLDER_TELEFONE = '(DD) 9 XXXX-XXXX';

const rotulo = (id: string, texto: string) => h('label', { for: id, class: 'lbl' }, texto);

export function apresentacaoScreen(p: TelaProps): HTMLElement {
  const f: Apresentacao = structuredClone(p.inicial);
  const previa = h('pre', { id: 'apresentacao-texto', class: `${PAINEL} p-4 text-sm text-fg whitespace-pre-wrap break-words font-sans` });

  function mudou(): void {
    previa.textContent = textoApresentacao(f);
    p.onChange(structuredClone(f));
  }

  /** Campo de texto ligado ao formulário; `aoSair` acerta o texto (telefone) quando o campo perde o foco. */
  function campo(chave: CampoTexto, id: string, attrs: Record<string, string> = {}, aoSair?: (v: string) => string): HTMLInputElement {
    const el = h('input', { id, class: 'field', autocomplete: 'off', ...inputAttrs('text'), ...attrs, value: f[chave] });
    el.addEventListener('input', () => {
      f[chave] = el.value;
      mudou();
    });
    if (aoSair)
      el.addEventListener('change', () => {
        const v = aoSair(el.value);
        if (v === el.value) return;
        el.value = v;
        f[chave] = v;
        mudou();
      });
    return el;
  }
  const telefone = (chave: CampoTexto, id: string) => campo(chave, id, { inputmode: 'tel', placeholder: PLACEHOLDER_TELEFONE }, formatarTelefone);
  // --- Solo / Dupla e cadastro ----------------------------------------------------------------------------------

  const grupo2 = h('div', { class: 'space-y-3 border-t border-fg/10 pt-4' });
  const modos = (['Solo', 'Dupla'] as const).map((m) =>
    h('button', { type: 'button', 'data-modo': m, class: `${BTN_CHOICE} flex-1 min-h-12 text-sm`, onClick: () => { setDupla(m === 'Dupla'); mudou(); } }, m),
  );
  function setDupla(d: boolean): void {
    f.dupla = d;
    grupo2.classList.toggle('hidden', !d);
    for (const b of modos) marcarEscolha(b, (b.dataset.modo === 'Dupla') === d);
  }

  // --- Eletricistas: lista (Folha + cadastro) acima do nome, que continua digitável ----------------------------------

  const escolhas: HTMLSelectElement[] = [];
  const nomes: HTMLInputElement[] = [];

  function opcoes(): string[] {
    const vistos = new Set<string>();
    return [...p.nomesDaFolha, ...p.getEletricistas().map((e) => e.nome)].filter((n) => {
      const k = n.trim().toLocaleUpperCase('pt-BR');
      if (!k || vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
  }

  function preencherListas(): void {
    const lista = opcoes();
    escolhas.forEach((sel, i) => {
      const atual = nomes[i]!.value.trim().toLocaleUpperCase('pt-BR');
      sel.replaceChildren(h('option', { value: '' }, 'Escolher eletricista…'), ...lista.map((n) => h('option', { value: n }, n)));
      sel.value = lista.find((n) => n.toLocaleUpperCase('pt-BR') === atual) ?? '';
    });
  }

  function eletricista(n: 1 | 2): HTMLElement {
    const nomeK = n === 1 ? 'nome1' : 'nome2';
    const telK = n === 1 ? 'telefone1' : 'telefone2';
    const nome = campo(nomeK, `eletricista${n}-nome`, { placeholder: 'Nome do eletricista' });
    const tel = telefone(telK, `eletricista${n}-telefone`);
    const sel = h('select', { id: `eletricista${n}-lista`, class: 'field', 'aria-label': `Escolher o Eletricista ${n}` });
    /** Nome novo: o telefone vem do cadastro, se houver; sem cadastro, o de outra pessoa não fica. */
    const trocarTelefone = (anterior: string) => {
      const doCadastro = telefoneDe(nome.value, p.getEletricistas());
      if (doCadastro) tel.value = doCadastro;
      else if (tel.value && tel.value === telefoneDe(anterior, p.getEletricistas())) tel.value = '';
      else return;
      f[telK] = tel.value;
    };
    sel.addEventListener('change', () => {
      if (!sel.value) return;
      const anterior = nome.value;
      nome.value = sel.value;
      f[nomeK] = sel.value;
      trocarTelefone(anterior);
      mudou();
    });
    let antes = nome.value;
    nome.addEventListener('focus', () => (antes = nome.value));
    nome.addEventListener('change', () => {
      trocarTelefone(antes);
      antes = nome.value;
      preencherListas();
      mudou();
    });
    escolhas.push(sel);
    nomes.push(nome);
    return h(
      'div',
      { class: 'space-y-2' },
      rotulo(`eletricista${n}-nome`, `👷 Eletricista ${n}`),
      sel,
      nome,
      bloco(rotulo(`eletricista${n}-telefone`, '📱 Telefone'), tel),
    );
  }

  const eletricista1 = eletricista(1);
  grupo2.append(eletricista(2));
  preencherListas();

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

  // --- Veículo ----------------------------------------------------------------------------------------------------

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

  const ID_FALTA: Record<Falta, string> = { horaInicio: 'hora-inicio', horaFim: 'hora-fim', equipe: 'equipe', nome1: 'eletricista1-nome', nome2: 'eletricista2-nome' };

  function validar(): boolean {
    const falta = faltas(f);
    if (!falta.length) return true;
    for (const k of falta) marcarFaltando(byId(ID_FALTA[k]));
    byId(ID_FALTA[falta[0]!]).scrollIntoView({ behavior: 'smooth', block: 'center' });
    showToast(`Preencha: ${falta.map((k) => ROTULO_FALTA[k]).join(', ')}.`, 'warning');
    return false;
  }

  setDupla(f.dupla);
  previa.textContent = textoApresentacao(f);

  return h(
    'section',
    { id: 'screen-apresentacao', class: 'space-y-6' },
    secao(
      'Apresentação de Equipe',
      Users,
      h('div', { class: 'flex gap-3', role: 'group', 'aria-label': 'Solo ou dupla' }, modos),
      h('button', { type: 'button', id: 'btn-cadastro', class: BTN_LINK, onClick: () => abrirCadastro(p, preencherListas) }, icon(UserCog, 'w-4 h-4 shrink-0'), 'Adicionar / excluir eletricistas'),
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
        bloco(rotulo('pda', '📱 PDA'), campo('pda', 'pda', { inputmode: 'numeric' })),
        bloco(rotulo('pda-telefone', 'Telefone do PDA'), telefone('telefonePda', 'pda-telefone')),
      ),
      bloco(rotulo('bodycam', '📷 Bodycam'), campo('bodycam', 'bodycam', { inputmode: 'numeric' })),
      bloco(rotulo('localidade', '📍 Localidade'), h('div', { class: 'flex gap-2' }, localidade, botaoGps)),
      h('div', { class: 'grid grid-cols-2 gap-3' }, bloco(rotulo('veiculo', 'Tipo Veículo'), veiculo), bloco(rotulo('frota', 'Frota'), campo('frota', 'frota', { inputmode: 'numeric' }))),
    ),
    secao('Eletricistas', Users, eletricista1, grupo2),
    secao('Checklists', ClipboardCheck, h('div', { class: 'space-y-3' }, checklists), h('p', { class: 'text-xs text-muted' }, 'Só os marcados vão no texto. No dia seguinte eles abrem desmarcados.')),
    secao('Mensagem', MessageSquareText, bloco(rotulo('frase', 'Frase (opcional)'), frase), h('p', { class: 'lbl' }, 'Texto que vai ser enviado'), previa),
    acoesTexto({
      validar,
      onCopiar: () => void copiarTexto(textoApresentacao(f), 'Apresentação copiada.'),
      onCompartilhar: () => void compartilharTexto(textoApresentacao(f)),
    }),
  );
}

/** Janela com os cadastrados (excluir) e o formulário para cadastrar outro. `mudou`: a lista mudou. */
function abrirCadastro(p: TelaProps, mudou: () => void): void {
  const lista = h('ul', { class: 'space-y-2', 'data-testid': 'eletricistas-cadastrados' });
  const desenhar = () => {
    const itens = p.getEletricistas();
    lista.replaceChildren(
      ...(itens.length === 0
        ? [h('li', { class: 'text-sm text-muted' }, 'Nenhum eletricista cadastrado.')]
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
                  'aria-label': `Excluir eletricista ${e.nome}`,
                  onClick: () => {
                    p.onRemoveEletricista(e.id);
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
      showToast('Digite o nome do eletricista.', 'warning');
      marcarFaltando(nome);
      nome.focus();
      return;
    }
    p.onAddEletricista(nome.value.trim().toLocaleUpperCase('pt-BR'), formatarTelefone(tel.value));
    mudou();
    nome.value = '';
    tel.value = '';
    desenhar();
    nome.focus();
  };
  const nome = h('input', { id: 'cadastro-nome', class: 'field', autocomplete: 'off', placeholder: 'Nome completo' });
  const tel = h('input', { id: 'cadastro-telefone', class: 'field', autocomplete: 'off', inputmode: 'tel', placeholder: PLACEHOLDER_TELEFONE, onKeydown: onEnter(adicionar) });
  desenhar();
  openModal(
    'Eletricistas',
    h(
      'div',
      { class: 'space-y-4' },
      lista,
      h(
        'div',
        { class: 'space-y-3 pt-3 border-t border-fg/10' },
        h('p', { class: 'lbl' }, 'Cadastrar eletricista'),
        bloco(rotulo('cadastro-nome', 'Nome'), nome),
        bloco(rotulo('cadastro-telefone', 'Telefone'), tel),
        h('button', { type: 'button', id: 'btn-cadastrar', class: `${btn('primary')} w-full`, onClick: adicionar }, 'Adicionar eletricista'),
      ),
    ),
    [{ label: 'Fechar', variant: 'neutral', onClick: closeModal }],
  );
}

const bloco = (...filhos: HTMLElement[]) => h('div', null, ...filhos);
