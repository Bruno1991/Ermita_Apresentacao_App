import { describe, expect, it } from 'vitest';
import { municipioMaisProximo, rotuloMunicipio } from '../../src/localidade';

describe('localidade pelo GPS', () => {
  it('a sede mais próxima, com UF e DDD', () => {
    const m = municipioMaisProximo(-11.43, -61.45)!;
    expect(rotuloMunicipio(m)).toBe('Cacoal-RO');
    expect(m.ddd).toBe('69');
    expect(rotuloMunicipio(municipioMaisProximo(-8.76, -63.9)!)).toBe('Porto Velho-RO');
  });

  it('no meio do oceano não chuta', () => {
    expect(municipioMaisProximo(-20, -20)).toBeNull();
  });
});
