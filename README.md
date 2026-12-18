# Apresentação de Equipe

App Android para montar a **apresentação de início de turno** da equipe e mandar pelo WhatsApp. Funciona sem internet.

**Instalar:** baixe o `Apresentacao_de_Equipe-X.Y.Z.apk` em [Releases](https://github.com/Bruno1991/Ermita_Apresentacao_App/releases/latest).
Na primeira vez, o Android pede para permitir "instalar apps desconhecidos". Depois, o próprio app avisa quando sair versão nova.

## Como funciona

Escolha **Solo** ou **Dupla** e preencha o horário, a equipe, o PDA, a bodycam, a localidade (o botão do GPS acha a
cidade sem internet), o tipo de veículo, a frota e os eletricistas. Os eletricistas vêm da Folha de
Produção (na lista) ou entram por **Outro (digitar)**, no fim da lista; o PDA é sempre digitado. O telefone digitado para
um eletricista volta sozinho quando o mesmo nome aparece de novo. Marque os checklists feitos e, se quiser,
escreva uma frase.

Dentro do Ferramentas de Campo, o que já está no cabeçalho da Folha de Produção (horário, equipe, frota, bodycam e
eletricistas) entra sozinho; o que você digitar por cima fica.

No fim, **Copiar** copia o texto e **Compartilhar** abre a lista do Android para mandar no WhatsApp. Só vão no texto os
checklists marcados; no dia seguinte eles abrem desmarcados. O resto fica salvo para o próximo turno.

Nada sai do celular a não ser o que você compartilhar. A internet só é usada para procurar atualização.

## Desenvolvimento

Node 24, pnpm 11, Chrome (testes de tela) e, para o APK, JDK 17 e Android SDK 35.

```bash
pnpm install
pnpm dev      # no navegador
pnpm check    # tipos, testes, build e testes de tela
pnpm apk      # release/Apresentacao_de_Equipe-X.Y.Z.apk
```

Este repositório é a origem do app. Ele também aparece dentro do Ferramentas de Campo, que lê a última Release daqui.

## Créditos

© Ermita App(https://github.com/ermitajunior). Desenvolvimento: Elias Bruno Silva e Claude Code. Municípios: IBGE, via
[kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (MIT). Fontes dos temas: Inter, PT Sans e
Selawik (SIL OFL 1.1). Ícones: Lucide (ISC).
