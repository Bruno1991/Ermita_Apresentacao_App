// Gera src/municipios-dados.ts (sede de cada município do Brasil, UF e DDD) a partir dos CSVs de
// github.com/kelvins/municipios-brasileiros (dados do IBGE, licença MIT): baixe municipios.csv e estados.csv e rode
// `pnpm municipios <pasta dos CSVs>`. Uma linha por município: "Nome;UF;lat·10⁴;lon·10⁴;DDD".
import { readFileSync, writeFileSync } from 'node:fs';

const pasta = process.argv[2];
if (!pasta) throw new Error('Uso: pnpm municipios <pasta com municipios.csv e estados.csv>');
const linhas = (arquivo) => readFileSync(`${pasta}/${arquivo}`, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map((l) => l.split(','));
const [cabE, ...estados] = linhas('estados.csv');
const [cabM, ...municipios] = linhas('municipios.csv');
const col = (cab, nome) => {
  const i = cab.indexOf(nome);
  if (i < 0) throw new Error(`Coluna ${nome} não encontrada`);
  return i;
};
const uf = new Map(estados.map((e) => [e[col(cabE, 'codigo_uf')], e[col(cabE, 'uf')]]));
const [nome, lat, lon, cuf, ddd] = ['nome', 'latitude', 'longitude', 'codigo_uf', 'ddd'].map((c) => col(cabM, c));
const saida = municipios
  .map((m) => {
    const sigla = uf.get(m[cuf]);
    if (!sigla || m.length !== cabM.length || m[nome].includes(';')) throw new Error(`Linha inesperada: ${m.join(',')}`);
    return [m[nome], sigla, Math.round(Number(m[lat]) * 1e4), Math.round(Number(m[lon]) * 1e4), m[ddd]].join(';');
  })
  .sort();
writeFileSync(
  'src/municipios-dados.ts',
  `// Gerado por scripts/municipios.mjs (IBGE, via github.com/kelvins/municipios-brasileiros, MIT). Não edite.\n` +
    `// Uma linha por município: "Nome;UF;latitude·10⁴;longitude·10⁴;DDD" (a sede).\n` +
    `export const MUNICIPIOS = ${JSON.stringify(saida.join('\n'))};\n`,
);
console.log(`${saida.length} municípios`);
