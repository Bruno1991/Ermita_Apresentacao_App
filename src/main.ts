import { byId } from 'kit-campo/dom';
import { lerEspelho } from 'kit-campo/espelho';
import { novoId } from 'kit-campo/id';
import { iniciar } from 'kit-campo/iniciar';
import { criarPersistencia } from 'kit-campo/persistir';
import { prenderVoltar } from 'kit-campo/voltar';
import { lerTurno } from 'kit-campo/turno';
import { checklistsDoDia, hojeISO, receberDaFolha } from './apresentacao';
import { armazem, STORAGE_KEY } from './storage';
import { apresentacaoScreen } from './tela';

/**
 * Um formulário só, sem histórico nem PDF: o texto do início de turno é copiado ou compartilhado. Tudo fica gravado
 * para o próximo turno (os checklists, só no mesmo dia). No hub, o que a Folha tem no cabeçalho entra sozinho.
 */
iniciar(async () => {
  const store = window.localStorage;
  const data = armazem.loadData(store, await lerEspelho(STORAGE_KEY));
  const turno = lerTurno();
  data.form = receberDaFolha(checklistsDoDia(data.form, hojeISO()), turno, data.eletricistas);
  const persist = criarPersistencia(() => armazem.saveData(store, data));
  persist(true);
  prenderVoltar();
  byId('badge-status').textContent = 'Apresentação de equipe';
  byId('app').replaceChildren(
    apresentacaoScreen({
      inicial: data.form,
      nomesDaFolha: turno?.cabecalho?.eletricistas ?? [],
      getEletricistas: () => data.eletricistas,
      onAddEletricista: (nome, telefone) => {
        data.eletricistas = [...data.eletricistas.filter((e) => e.nome !== nome), { id: novoId(), nome, telefone }].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        persist();
      },
      onRemoveEletricista: (id) => {
        data.eletricistas = data.eletricistas.filter((e) => e.id !== id);
        persist();
      },
      onChange: (f) => {
        data.form = f;
        persist(true);
      },
    }),
  );
});
