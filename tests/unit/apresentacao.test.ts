import { formatarTelefone } from 'kit-campo/texto';
import { montar } from 'kit-campo/esquema';
import type { TurnoCompartilhado } from 'kit-campo/turno';
import { describe, expect, it } from 'vitest';
import { type Apresentacao, apresentacaoVazia, checklistsDoDia, ESTADO, faltas, lembrarTelefone, receberDaFolha, telefoneDe, textoApresentacao } from '../../src/apresentacao';

const cheia = (mudar: Partial<Apresentacao> = {}): Apresentacao => ({
  ...apresentacaoVazia(),
  horaInicio: '09:00',
  horaFim: '18:00',
  equipe: 'CACPL84',
  pda: '23537',
  telefonePda: '(69) 9 9999-0000',
  bodycam: '77',
  localidade: 'Cacoal-RO',
  veiculo: 'SAVEIRO',
  frota: '3152',
  nome1: 'JOÃO SILVA',
  telefone1: '(69) 9 9999-1111',
  nome2: 'PEDRO SOUZA',
  telefone2: '(69) 9 9999-2222',
  ...mudar,
});

const turno = (cab?: TurnoCompartilhado['cabecalho']): TurnoCompartilhado => ({ equipe: 'CACPL84', oss: [], ...(cab ? { cabecalho: cab } : {}) });
const CAB = { eletricistas: ['JOÃO SILVA', 'PEDRO SOUZA'], horaInicio: '07:00', horaFim: '16:00', viatura: '3152', bodycams: ['77', '78'] };

describe('texto da apresentação', () => {
  it('no formato do modelo, com os checklists marcados e a frase', () => {
    expect(textoApresentacao(cheia({ checklistVeicular: true, testeLuvas: true, frase: 'Bom dia, equipe!' }))).toBe(
      [
        '*Início de Turno*',
        '',
        '⌚ Horário: 09:00h às 18:00h',
        '⚡ Equipe: CACPL84',
        '🤖 PDA: 23537',
        '📱 Telefone: (69) 9 9999-0000',
        '📷 BODYCAM: 77',
        '',
        '📍 Localidade: Cacoal-RO',
        'Tipo Veículo: 🚗 Saveiro',
        'FROTA: 3152',
        '',
        '👷🏼‍♂️ Eletricista 1:',
        'JOÃO SILVA',
        '📱 Telefone: (69) 9 9999-1111',
        '',
        '👷🏼‍♂️ Eletricista 2:',
        'PEDRO SOUZA',
        '📱 Telefone: (69) 9 9999-2222',
        '',
        '📝 Checklist Veicular: FEITO',
        '📝 Teste de luvas: FEITO',
        '',
        'Bom dia, equipe!',
      ].join('\n'),
    );
  });

  it('solo não leva o eletricista 2; vazio e checklist desmarcado não saem', () => {
    const t = textoApresentacao(cheia({ dupla: false, pda: '', telefonePda: '', bodycam: '', veiculo: '' }));
    expect(t).not.toContain('Eletricista 2');
    expect(t).not.toContain('PDA');
    expect(t).not.toContain('BODYCAM');
    expect(t).not.toContain('Veículo');
    expect(t).not.toContain('📝');
  });

  it('o que falta: horário, equipe e os eletricistas (o 2 só na dupla)', () => {
    expect(faltas(apresentacaoVazia())).toEqual(['horaInicio', 'horaFim', 'equipe', 'nome1', 'nome2']);
    expect(faltas({ ...apresentacaoVazia(), dupla: false })).not.toContain('nome2');
    expect(faltas(cheia())).toEqual([]);
  });
});

describe('dados da Folha (hub)', () => {
  it('formulário vazio recebe o cabeçalho; telefone vem do cadastro', () => {
    const f = receberDaFolha(apresentacaoVazia(), turno(CAB), [{ id: 'a', nome: 'JOÃO SILVA', telefone: '(69) 9 1111-1111' }]);
    expect(f).toMatchObject({ dupla: true, equipe: 'CACPL84', horaInicio: '07:00', horaFim: '16:00', frota: '3152', bodycam: '77 / 78', nome1: 'JOÃO SILVA', telefone1: '(69) 9 1111-1111', nome2: 'PEDRO SOUZA', telefone2: '' });
  });

  it('digitado à mão fica; o que veio da Folha acompanha o turno novo', () => {
    let f = receberDaFolha(apresentacaoVazia(), turno(CAB), []);
    f = { ...f, frota: '9999' };
    f = receberDaFolha(f, turno({ ...CAB, viatura: '4000', horaInicio: '08:00', eletricistas: ['MARIA'] }), []);
    expect(f.frota).toBe('9999');
    expect(f.horaInicio).toBe('08:00');
    expect(f.nome1).toBe('MARIA');
    expect(f.dupla).toBe(false);
  });

  it('Solo/Dupla escolhido à mão fica até a Folha mudar de novo', () => {
    let f = receberDaFolha(apresentacaoVazia(), turno(CAB), []);
    f = { ...f, dupla: false };
    expect(receberDaFolha(f, turno(CAB), []).dupla).toBe(false);
  });

  it('Folha antiga (sem cabeçalho) só traz a equipe; fora do hub nada muda', () => {
    expect(receberDaFolha(apresentacaoVazia(), turno(), [])).toMatchObject({ equipe: 'CACPL84', nome1: '', horaInicio: '' });
    const f = cheia();
    expect(receberDaFolha(f, null, [])).toBe(f);
  });
});

describe('regras', () => {
  it('checklists de outro dia abrem desmarcados', () => {
    const f = cheia({ checklistVeicular: true, checklistsEm: '2026-12-14' });
    expect(checklistsDoDia(f, '2026-12-14').checklistVeicular).toBe(true);
    expect(checklistsDoDia(f, '2026-12-15').checklistVeicular).toBe(false);
  });

  it('telefone lembrado por nome: o mais recente primeiro, sem repetir; apagado esquece', () => {
    let l = lembrarTelefone([], 'JOÃO', '(69) 1', 'a');
    l = lembrarTelefone(l, 'MARIA', '(69) 2', 'b');
    l = lembrarTelefone(l, 'joão', '(69) 3', 'c');
    expect(l.map((e) => [e.nome, e.telefone])).toEqual([['joão', '(69) 3'], ['MARIA', '(69) 2']]);
    expect(telefoneDe('JOÃO', l)).toBe('(69) 3');
    expect(telefoneDe('MARIA', lembrarTelefone(l, 'MARIA', '', 'd'))).toBe('');
  });

  it('telefone formatado com 10 ou 11 dígitos', () => {
    expect(formatarTelefone('69999991111')).toBe('(69) 9 9999-1111');
    expect(formatarTelefone('(69) 3441-1234')).toBe('(69) 3441-1234');
    expect(formatarTelefone(' 123 ')).toBe('123');
  });

  it('gravado ilegível: campo ruim volta vazio, eletricista sem nome sai', () => {
    const e = montar(ESTADO, { versao: 1, form: { equipe: 'EQ', veiculo: 'CARRO', checklistVeicular: 'sim', daFolha: { equipe: 'EQ', x: 'y' } }, eletricistas: [{ id: 'a', nome: 'ANA', telefone: '1' }, { id: 'b', nome: ' ' }] });
    expect(e?.form).toMatchObject({ equipe: 'EQ', veiculo: '', checklistVeicular: false, dupla: true, daFolha: { equipe: 'EQ' } });
    expect(e?.form.daFolha).not.toHaveProperty('x');
    expect(e?.eletricistas.map((x) => x.nome)).toEqual(['ANA']);
    expect(montar(ESTADO, { versao: 2 })).toBeUndefined();
  });
});
