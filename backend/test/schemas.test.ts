import { describe, expect, it } from 'vitest';
import { cadastroSchema, medicaoSchema } from '../src/schemas.js';
import { gerarHashSenha, iguaisEmTempoConstante } from '../src/seguranca.js';
import { classificarGlicemia } from '../src/glicemia.js';
import { medicaoValida } from './ajudas.js';

const cadastroValido = {
  first_name: 'Ana',
  last_name: 'Silva',
  email: 'ana@exemplo.com',
  password: 'senha123',
  birth_date: '1990-05-10T00:00:00.000Z',
  diabetes_type: 'tipo1',
};

describe('validação de medições', () => {
  it('aceita uma medição válida', () => {
    expect(medicaoSchema.safeParse(medicaoValida()).success).toBe(true);
  });

  it.each([19, 601, 110.5, -5, Number.NaN])('rejeita glicemia %s', (valor) => {
    expect(medicaoSchema.safeParse(medicaoValida({ glucose_level: valor })).success).toBe(false);
  });

  it('rejeita glicemia em texto', () => {
    expect(medicaoSchema.safeParse(medicaoValida({ glucose_level: '110' })).success).toBe(false);
  });

  it('rejeita contexto desconhecido e datas inválidas ou muito futuras', () => {
    expect(medicaoSchema.safeParse(medicaoValida({ measurement_context: 'x' })).success).toBe(false);
    expect(medicaoSchema.safeParse(medicaoValida({ measured_at: 'ontem' })).success).toBe(false);

    const daquiAUmaSemana = new Date(Date.now() + 7 * 86400000).toISOString();
    expect(medicaoSchema.safeParse(medicaoValida({ measured_at: daquiAUmaSemana })).success).toBe(false);
  });
});

describe('validação de cadastro', () => {
  it('aceita um cadastro válido', () => {
    expect(cadastroSchema.safeParse(cadastroValido).success).toBe(true);
  });

  it('rejeita e-mail inválido, senha curta, tipo inválido e nascimento no futuro', () => {
    expect(cadastroSchema.safeParse({ ...cadastroValido, email: 'ana' }).success).toBe(false);
    expect(cadastroSchema.safeParse({ ...cadastroValido, password: '123' }).success).toBe(false);
    expect(cadastroSchema.safeParse({ ...cadastroValido, diabetes_type: 'Tipo 3' }).success).toBe(false);

    const futuro = new Date(Date.now() + 30 * 86400000).toISOString();
    expect(cadastroSchema.safeParse({ ...cadastroValido, birth_date: futuro }).success).toBe(false);
  });
});

describe('segurança e classificação', () => {
  it('gera SHA-256 hexadecimal compatível com o hash que o app já salvou', async () => {
    expect(await gerarHashSenha('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });

  it('compara textos em tempo constante', () => {
    expect(iguaisEmTempoConstante('abc', 'abc')).toBe(true);
    expect(iguaisEmTempoConstante('abc', 'abd')).toBe(false);
    expect(iguaisEmTempoConstante('abc', '')).toBe(false);
  });

  it('classifica a glicemia nas mesmas faixas do app', () => {
    expect(classificarGlicemia(69)).toBe('low');
    expect(classificarGlicemia(70)).toBe('normal');
    expect(classificarGlicemia(140)).toBe('normal');
    expect(classificarGlicemia(141)).toBe('high');
  });
});
