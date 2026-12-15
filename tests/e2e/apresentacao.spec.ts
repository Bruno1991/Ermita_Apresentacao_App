import { expect, test, type Page } from '@playwright/test';
import { APARENCIAS, ponte, semAnimacao, violacoes } from 'kit-campo/e2e';

const TURNO = {
  equipe: 'CACPL84',
  oss: [],
  cabecalho: { eletricistas: ['JOAO SILVA', 'PEDRO SOUZA'], horaInicio: '09:00', horaFim: '18:00', viatura: '3152', bodycams: ['77'] },
};
const comTurno = (page: Page, turno: object = TURNO) => page.addInitScript((t) => localStorage.setItem('ferramentas:turno', t), JSON.stringify(turno));
const chamadas = (page: Page) => page.evaluate(() => (window as unknown as { chamadas: unknown[][] }).chamadas);

async function preencher(page: Page): Promise<void> {
  await page.locator('#hora-inicio').fill('09:00');
  await page.locator('#hora-fim').fill('18:00');
  await page.locator('#equipe').fill('CACPL84');
  await page.locator('#eletricista1-lista').selectOption({ label: 'Outro (digitar)' });
  await page.locator('#eletricista1-nome').fill('JOAO SILVA');
  await page.locator('[data-modo="Solo"]').click();
}

test('fora do hub: preenche, marca checklist e o texto sai como o modelo; tudo fica gravado', async ({ page }) => {
  await page.goto('/');
  await preencher(page);
  await expect(page.locator('#localidade')).toHaveAttribute('placeholder', 'Cidade-UF'); // exemplo sem dado real
  await expect(page.locator('#frota')).toHaveAttribute('placeholder', 'XXX/XXXX');
  await page.locator('#pda').fill('23537');
  await page.locator('#pda-telefone').fill('69999990000');
  await page.locator('#pda-telefone').blur();
  await expect(page.locator('#pda-telefone')).toHaveValue('(69) 9 9999-0000');
  await page.locator('#localidade').fill('Cacoal-RO');
  await expect(page.locator('#veiculo option').nth(1)).toHaveText('🚚 Caminhão');
  await page.locator('#veiculo').selectOption('HILUX_BOX');
  await page.locator('#frota').fill('229/3132');
  await page.locator('#check-checklistVeicular').click();
  await expect(page.locator('#check-checklistVeicular')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#frase').fill('Bom dia!');
  const texto = page.locator('#apresentacao-texto');
  await expect(texto).toContainText('⌚ Horário: 09:00h às 18:00h');
  await expect(texto).toContainText('🤖 PDA: 23537\n📱 Telefone: (69) 9 9999-0000');
  await expect(texto).toContainText('FROTA: 229/3132');
  await expect(texto).toContainText('Tipo Veículo: 🛻 Hilux Box');
  await expect(texto).toContainText('📝 Checklist Veicular: FEITO');
  await expect(texto).not.toContainText('Ferramental');
  await expect(texto).not.toContainText('Eletricista 2');
  await page.reload();
  await expect(page.locator('#equipe')).toHaveValue('CACPL84');
  await expect(page.locator('#eletricista2-lista')).toBeHidden(); // solo
  await expect(page.locator('#eletricista1-lista')).toHaveValue(/outro/); // digitado à mão: volta com "Outro" e o campo aberto
  await expect(page.locator('#eletricista1-nome')).toHaveValue('JOAO SILVA');
  await expect(page.locator('#pda')).toHaveValue('23537');
  await expect(page.locator('#check-checklistVeicular')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#apresentacao-texto')).toContainText('Bom dia!');
});

test('sem horário, equipe ou eletricista não copia nem compartilha e marca o que falta', async ({ page }) => {
  await ponte(page);
  await page.goto('/');
  await page.locator('#btn-compartilhar').click();
  await expect(page.locator('#equipe')).toHaveClass(/faltando/);
  await expect(page.locator('#eletricista1-lista')).toHaveClass(/faltando/);
  await expect(page.locator('#eletricista2-lista')).toHaveClass(/faltando/); // começa em dupla
  await expect(page.locator('.balao').last()).toContainText('Preencha: início do horário, fim do horário, equipe, Eletricista 1, Eletricista 2.');
  expect((await chamadas(page)).filter((c) => c[0] === 'abrirWhatsApp' || c[0] === 'compartilharTexto')).toEqual([]);
});

test('Compartilhar no APK manda o texto pela lista de compartilhamento do Android', async ({ page }) => {
  await ponte(page);
  await page.goto('/');
  await preencher(page);
  await page.locator('#btn-compartilhar').click();
  const envio = (await chamadas(page)).find((c) => c[0] === 'compartilharTexto');
  expect(envio?.[1]).toContain('👷🏼‍♂️ Eletricista 1:\nJOAO SILVA');
});

test('num hub antigo (sem o método na ponte), Compartilhar cai no link do WhatsApp', async ({ page }) => {
  await ponte(page);
  await page.addInitScript(() => delete (window as unknown as { FerramentasAndroid: Record<string, unknown> }).FerramentasAndroid.compartilharTexto);
  await page.goto('/');
  await preencher(page);
  await page.locator('#btn-compartilhar').click();
  const envio = (await chamadas(page)).find((c) => c[0] === 'abrirWhatsApp');
  expect(envio?.[1]).toMatch(/^https:\/\/wa\.me\/\?text=\S+$/);
  expect(new URL(envio![1] as string).searchParams.get('text')).toContain('👷🏼‍♂️ Eletricista 1:\nJOAO SILVA');
});

test('o telefone digitado para um eletricista volta quando o nome volta; o de outro não fica', async ({ page }) => {
  await page.goto('/');
  await page.locator('#eletricista1-lista').selectOption({ label: 'Outro (digitar)' });
  await page.locator('#eletricista1-nome').fill('MARIA LIMA');
  await page.locator('#eletricista1-telefone').fill('69988887777');
  await page.locator('#eletricista1-telefone').blur();
  await expect(page.locator('#apresentacao-texto')).toContainText('👷🏼‍♂️ Eletricista 1:\nMARIA LIMA\n📱 Telefone: (69) 9 8888-7777');
  await page.locator('#eletricista1-nome').fill('JOSE');
  await page.locator('#eletricista1-nome').blur();
  await expect(page.locator('#eletricista1-telefone')).toHaveValue('');
  await page.locator('#eletricista1-nome').fill('MARIA LIMA');
  await page.locator('#eletricista1-nome').blur();
  await expect(page.locator('#eletricista1-telefone')).toHaveValue('(69) 9 8888-7777');
  await expect(page.locator('#btn-cadastro, #btn-cadastro-pda')).toHaveCount(0); // sem cadastro: Folha ou digitado
});

test('no hub: o cabeçalho da Folha preenche; o digitado à mão fica ao reabrir', async ({ page }) => {
  await ponte(page);
  await comTurno(page);
  await page.goto('/');
  await expect(page.locator('#equipe')).toHaveValue('CACPL84');
  await expect(page.locator('#hora-inicio')).toHaveValue('09:00');
  await expect(page.locator('#frota')).toHaveValue('3152');
  await expect(page.locator('#bodycam')).toHaveValue('77');
  await expect(page.locator('#eletricista2-lista')).toHaveValue('PEDRO SOUZA');
  await expect(page.locator('[data-modo="Dupla"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#eletricista1-lista option')).toHaveText(['Escolher eletricista…', 'JOAO SILVA', 'PEDRO SOUZA', 'Outro (digitar)']);
  await expect(page.locator('#apresentacao-texto')).toContainText('👷🏼‍♂️ Eletricista 2:\nPEDRO SOUZA');
  await page.locator('#frota').fill('9999');
  await page.reload();
  await expect(page.locator('#frota')).toHaveValue('9999');
  await expect(page.locator('#equipe')).toHaveValue('CACPL84');
});

test('fora do hub a Folha não entra', async ({ page }) => {
  await comTurno(page);
  await page.goto('/');
  await expect(page.locator('#equipe')).toHaveValue('');
});

for (const { estilo, tema, nome } of APARENCIAS) {
  test(`acessibilidade do tema ${nome}`, async ({ page }) => {
    await page.addInitScript(([e, t]) => {
      localStorage.setItem('ferramentas:estilo', e!);
      localStorage.setItem('ferramentas:theme', t!);
    }, [estilo, tema]);
    await page.goto('/');
    await semAnimacao(page);
    await preencher(page);
    await page.locator('#check-testeLuvas').click();
    expect(await violacoes(page, 'apresentação')).toEqual([]);
  });
}
