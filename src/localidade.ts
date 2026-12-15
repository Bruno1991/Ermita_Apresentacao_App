import { MUNICIPIOS } from './municipios-dados';

/** Município pela posição, sem internet: a sede mais próxima (municipios-dados.ts). Sem DOM. */

export interface Municipio {
  nome: string;
  uf: string;
  ddd: string;
  /** Distância até a sede, em km. */
  km: number;
}

interface Sede {
  nome: string;
  uf: string;
  lat: number;
  lon: number;
  ddd: string;
}

let sedes: Sede[] | undefined;

function lerSedes(): Sede[] {
  sedes ??= MUNICIPIOS.split('\n').map((l) => {
    const [nome = '', uf = '', lat = '0', lon = '0', ddd = ''] = l.split(';');
    return { nome, uf, lat: Number(lat) / 1e4, lon: Number(lon) / 1e4, ddd };
  });
  return sedes;
}

/** Longe de qualquer sede (fora do Brasil): não chuta um município. */
const ALCANCE_KM = 150;

/** Distância em km (haversine). */
function distancia(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/**
 * O município da sede mais próxima. Perto da divisa, ou em zona rural longe da sede, pode sair o vizinho: o campo
 * continua digitável.
 */
export function municipioMaisProximo(lat: number, lon: number): Municipio | null {
  let melhor: Municipio | null = null;
  for (const s of lerSedes()) {
    const km = distancia(lat, lon, s.lat, s.lon);
    if (!melhor || km < melhor.km) melhor = { nome: s.nome, uf: s.uf, ddd: s.ddd, km };
  }
  return melhor && melhor.km <= ALCANCE_KM ? melhor : null;
}

/** "Cacoal-RO". */
export const rotuloMunicipio = (m: Pick<Municipio, 'nome' | 'uf'>): string => `${m.nome}-${m.uf}`;
