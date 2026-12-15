import { androidBridge, type TelaConfiguracao } from 'kit-campo/platform';

/** Posição do aparelho para achar o município: basta a precisão de uma cidade (não é a UTM da Folha). */

/** Até aqui (metros) a posição já serve; acima disso espera uma melhor até o prazo. */
const PRECISAO = 1000;
/** Sem internet o GPS pode levar dezenas de segundos para achar os satélites. */
const ESPERA_MS = 45_000;

const NAO_PERMITIDA = 'Localização não permitida: libere nas configurações do celular ou digite a localidade.';
const DESLIGADA = 'A localização do celular está desligada: ligue ou digite a localidade.';
const SEM_POSICAO = 'O GPS não achou a posição: vá para céu aberto ou digite a localidade.';

/** Falha que se resolve numa tela de configuração do Android (o APK abre). */
export class ErroDeConfiguracao extends Error {
  constructor(mensagem: string, readonly tela: TelaConfiguracao) {
    super(mensagem);
  }
}

export interface Posicao {
  lat: number;
  lon: number;
}

/** Rejeita com a mensagem para mostrar, ou com AbortError se `signal` cancelar. No APK a MainActivity pede a permissão. */
export function pegarPosicao(signal: AbortSignal): Promise<Posicao> {
  const geo = navigator.geolocation;
  let prazo: ReturnType<typeof setTimeout> | undefined;
  let escuta: number | undefined;
  return new Promise<Posicao>((resolve, reject) => {
    if (!geo) return reject(new Error(SEM_POSICAO));
    if (androidBridge && !androidBridge.isLocationEnabled()) return reject(new ErroDeConfiguracao(DESLIGADA, 'location'));
    let melhor: (Posicao & { precisao: number }) | undefined;
    prazo = setTimeout(() => (melhor ? resolve(melhor) : reject(new Error(SEM_POSICAO))), ESPERA_MS);
    signal.addEventListener('abort', () => reject(new DOMException('cancelado', 'AbortError')));
    escuta = geo.watchPosition(
      ({ coords }) => {
        if (!melhor || coords.accuracy < melhor.precisao) melhor = { lat: coords.latitude, lon: coords.longitude, precisao: coords.accuracy };
        if (coords.accuracy <= PRECISAO) resolve(melhor);
      },
      (e) => {
        if (e.code === 1) reject(new ErroDeConfiguracao(NAO_PERMITIDA, 'app'));
      },
      { enableHighAccuracy: true, maximumAge: 5 * 60_000 },
    );
  }).finally(() => {
    clearTimeout(prazo);
    if (escuta !== undefined) geo.clearWatch(escuta);
  });
}
