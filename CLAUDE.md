# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

App Android "Apresentação de Equipe" (dono: Ermita App): o início de turno da equipe num texto para copiar ou compartilhar
(WhatsApp). **Este repositório é a origem do app**: daqui sai o APK separado e também o módulo que aparece no hub
Ferramentas de Campo (`../s_HFC_App`). Textos, docs e commits em pt-BR. **Publicar (push, Release) só com OK do usuário**:
uma Release chega a todos os celulares, pelo app separado e pelo hub. Modelo do dono: `../s_Design/Ermita/modelo-apresentacao.md`.

## Comandos

```
pnpm dev
pnpm check                            # tipos, testes, build e telas
pnpm test apresentacao                # um arquivo de teste
pnpm exec playwright test -g "..."    # telas: rodam contra o dist/, faça o build antes
pnpm apk                              # release/Apresentacao_de_Equipe-X.Y.Z.apk
pnpm exec kit publicacao              # depois do apk: o módulo para o hub e o publicacao.json assinado
pnpm release "o que mudou"            # sobe a versão, confere, commit, push e Release com os três arquivos
pnpm municipios <pasta>               # regenera src/municipios-dados.ts dos CSVs do kelvins/municipios-brasileiros
```

## Estrutura

- `src/apresentacao.ts`: regras puras (sem DOM): o formulário, o esquema do gravado, o que vem da Folha
  (`receberDaFolha`), o que falta (`faltas`) e o texto (`textoApresentacao`). `src/tela.ts` só monta a tela; `src/main.ts`
  lê o gravado (com o espelho), aplica a Folha e o dia dos checklists, e grava a cada alteração.
- Sem histórico, PDF nem fotos (não usa `app-registros`): um formulário só, guardado em `ferramentas:apresentacao:v1`
  para o próximo turno. Por isso o topo tem só tema e dia/noite. As ações são `acoesTexto` do kit (Copiar, Compartilhar).
- Tela, botões, temas, ponte e o projeto Android vêm do `kit-campo` (`vendor/`), cuja origem é `../s_HFC_App/kit`: mude lá e
  rode `pnpm kit:enviar apresentacao` no hub, nunca em `vendor/` ou `node_modules/`. `android/` é gerado a cada `pnpm apk`.
- Localidade pelo GPS, sem internet: `src/gps.ts` (até 1 km de precisão basta) e `src/localidade.ts`, a sede municipal mais
  próxima em `src/municipios-dados.ts` (IBGE, 5.571 sedes, ~200 KB, carregado só no toque). Perto da divisa pode sair o
  vizinho; o campo continua digitável. A 150 km de qualquer sede não chuta.

## Regras

- **Dados da Folha** (só no hub, `kit-campo/turno`): equipe sempre; horário, viatura (FROTA), bodycams e nomes dos
  eletricistas (que decidem Solo/Dupla) só com a Folha 1.4.33 em diante (`cabecalho`, opcional no contrato). Cada campo
  guarda em `daFolha` o que veio dela: só recebe valor novo se estiver vazio ou ainda igual ao que veio (o digitado à mão fica).
- Eletricistas: uma lista só (`escolhaComOutro` em `src/tela.ts`, sobre a `listaComOutro` do kit) com os nomes da Folha e "Outro (digitar)" no fim, que
  abre o campo de texto; valor que não está na lista volta com "Outro" e o campo aberto. Sem tela de cadastro (pedido do
  dono): os dados vêm da Folha ou são digitados. O telefone digitado fica lembrado por nome (`eletricistas` no estado, os
  30 mais recentes, `lembrarTelefone`; a Folha não guarda telefone) e volta quando o nome volta. O PDA é sempre digitado.
- Exemplos nos campos são genéricos (`XXXXXXX`, `Cidade-UF`, `XXX/XXXX`), nunca dados reais. No texto, o nome do
  eletricista vai na linha de baixo do rótulo.
- Checklists só vão no texto marcados, e abrem desmarcados em outro dia (`checklistsEm`). Obrigatórios: horário, equipe e
  os eletricistas (o 2 só na dupla); linha de campo vazio não sai no texto.
- Compartilhar no APK usa `compartilharTexto` da ponte (lista do Android, hub 1.0.7+); num hub antigo cai no link `wa.me`,
  que sem o WhatsApp instalado vira a página web dele e troca os emojis por "�". O A23 de teste não tem WhatsApp: o envio
  é testado pelo Bruno no celular dele.
- O hub pode voltar sozinho à versão anterior deste módulo: formato gravado novo tem de ser legível pela anterior.

Assinatura: variáveis `ERMITA_APRESENTACAO_*` em `C:\dev\.env`, chave em `C:\dev\.secrets`; as publicações usam a chave do
hub. **Perder a chave impede atualizar os celulares.**
