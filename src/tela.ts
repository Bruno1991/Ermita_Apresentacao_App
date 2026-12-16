import { formatarTelefone, hojeISO } from 'kit-campo/texto';
import { CheckCircle2, Circle, ClipboardCheck, Clock, Crosshair, LoaderCircle, MessageSquareText, Users } from 'lucide';
import { acoesTexto } from 'kit-campo/acoes';
import { compartilharTexto } from 'kit-campo/compartilhar';
import { copiarTexto } from 'kit-campo/copiar';
import { btn, BTN_CHOICE, BTN_CHOICE_VARIAS, byId, h, icon, inputAttrs, marcarEscolha, PAINEL, secao, substituirQuandoEscondido } from 'kit-campo/dom';
import { avisarFaltando, showToast } from 'kit-campo/feedback';
import { androidBridge } from 'kit-campo/platform';
import { type Apresentacao, type Checklist, CHECKLISTS, type Eletricista, type Falta, faltas, telefoneDe, textoApresentacao, type Veiculo, VEICULOS } from './apresentacao';
import { ErroDeConfiguracao, pegarPosicao } from 'kit-campo/gps';

export interface TelaProps {
  inicial: Apresentacao;
  /** Nomes do cabeçalho da Folha (no hub): a lista dos eletricistas; o resto entra por "Outro". */
  nomesDaFolha: readonly string[];
  /** Telefones lembrados por nome. */
  telefones: () => readonly Eletricista[];
  /** Telefone digitado para um eletricista: volta quando o nome aparecer de novo. */
  lembrarTelefone: (nome: string, telefone: string) => void;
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
  /** O que marcar quando falta: a lista, ou o campo do Outro se ele estiver aberto. */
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
   * Lista dos nomes da Folha com "Outro" no fim, que abre o campo para digitar. Trocar o nome traz o telefone lembrado
   * para ele; o telefone de quem saiu não fica para o próximo.
   */
  function escolhaComOutro(o: { id: string; nomeK: CampoTexto; telK: CampoTexto; nomes: readonly string[]; vazio: string; placeholderOutro: string }): Escolha {
    const lista = h('select', { id: `${o.id}-lista`, class: 'field' });
    const outro = campo(o.nomeK, `${o.id}-nome`, { placeholder: o.placeholderOutro, 'aria-label': o.placeholderOutro });
    const tel = telefone(o.telK, `${o.id}-telefone`);
    // Depois do ouvinte que formata o número (registrado antes, em `campo`).
    tel.addEventListener('change', () => p.lembrarTelefone(f[o.nomeK], tel.value));
    const opcoes = () => semRepetir(o.nomes);

    /** Telefone para o nome novo: o lembrado; sem ele, apaga só se era o do anterior. */
    function trocarTelefone(anterior: string): void {
      const lembrado = telefoneDe(f[o.nomeK], p.telefones());
      if (lembrado) tel.value = lembrado;
      else if (tel.value && tel.value === telefoneDe(anterior, p.telefones())) tel.value = '';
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
    substituirQuandoEscondido(outro, lista); // faltando com o campo escondido: a lista fica vermelha
    return { lista, outro, telefone: tel };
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

  // --- Eletricistas -------------------------------------------------------------------------------------------------

  const eletricistas = ([1, 2] as const).map((n) =>
    escolhaComOutro({
      id: `eletricista${n}`,
      nomeK: n === 1 ? 'nome1' : 'nome2',
      telK: n === 1 ? 'telefone1' : 'telefone2',
      nomes: p.nomesDaFolha,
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

  // --- Localidade pelo GPS ----------------------------------------------------------------------------------------

  const localidade = campo('localidade', 'localidade', { placeholder: 'Cidade-UF' });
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
      const [{ lat, lon }, { municipioMaisProximo, rotuloMunicipio }] = await Promise.all([pegarPosicao(busca.signal, { precisaoBoa: 1000, maximumAge: 5 * 60_000, oQueDigitar: 'a localidade' }), import('./localidade')]);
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
  // Prefixo e id do veículo: cabem uns 8 caracteres; teclado de texto, que tem a barra.
  const frota = campo('frota', 'frota', { placeholder: 'XXX/XXXX' });
  frota.classList.add('w-[calc(9ch+1.75rem)]', 'px-3'); // estreito: o tipo de veículo fica com o resto da linha

  // --- Checklists: escolhas do kit (marcado/desmarcado), sem caixa nativa -------------------------------------------

  const checklists = (Object.keys(CHECKLISTS) as Checklist[]).map((c) => {
    const b = h('button', { type: 'button', id: `check-${c}`, class: `${BTN_CHOICE_VARIAS} w-full min-h-12 px-4 text-sm justify-start`, onClick: () => marcar(!f[c]) });
    const desenhar = () => {
      b.replaceChildren(icon(f[c] ? CheckCircle2 : Circle, 'icone-marcado w-5 h-5 shrink-0'), `📝 ${CHECKLISTS[c]}`, h('span', { class: 'ml-auto' }, f[c] ? 'FEITO' : ''));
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
    k === 'nome1' || k === 'nome2' ? eletricistas[k === 'nome1' ? 0 : 1]!.outro : byId({ horaInicio: 'hora-inicio', horaFim: 'hora-fim', equipe: 'equipe' }[k]);

  function validar(): boolean {
    const falta = faltas(f);
    return avisarFaltando(falta.map(campoDaFalta), `Preencha: ${falta.map((k) => ROTULO_FALTA[k]).join(', ')}.`);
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
      bloco(rotulo('equipe', '⚡ Equipe'), campo('equipe', 'equipe', { placeholder: 'XXXXXXX' })),
      bloco(rotulo('pda', '🤖 PDA'), campo('pda', 'pda', { inputmode: 'numeric', placeholder: 'XXXXX' })),
      bloco(rotulo('pda-telefone', '📱 Telefone do PDA'), telefone('telefonePda', 'pda-telefone')),
      bloco(rotulo('bodycam', '📷 Bodycam'), campo('bodycam', 'bodycam', { placeholder: 'XXXXXXXX' })),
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
