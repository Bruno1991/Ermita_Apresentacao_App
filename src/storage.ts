import { criarArmazem } from 'kit-campo/armazem';
import { montar } from 'kit-campo/esquema';
import { ESTADO, type Estado, estadoVazio } from './apresentacao';

/** Um JSON no localStorage e o espelho no IndexedDB (kit-campo/armazem); a mesma chave no hub e no APK separado. */
export const STORAGE_KEY = 'ferramentas:apresentacao:v1';

export const armazem = criarArmazem<Estado>(STORAGE_KEY, (raw) => montar(ESTADO, raw), estadoVazio);
