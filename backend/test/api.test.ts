import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { criarAmbienteDeTeste, medicaoValida } from './ajudas.js';

let amb: Awaited<ReturnType<typeof criarAmbienteDeTeste>>;

beforeEach(async () => {
  amb = await criarAmbienteDeTeste();
});

describe('identidade (middleware único)', () => {
  it.each([undefined, 'abc', '0', '-1', '1; DROP TABLE users', '99999'])(
    'recusa rota protegida com X-User-Id = %s',
    async (userId) => {
      const r = await amb.chamar('GET', '/medicoes', { userId });
      expect(r.status).toBe(401);
      expect(r.json.erro.codigo).toBe('nao_autenticado');
    }
  );

  it('não deixa user_id vir pelo corpo, pela URL ou pela query', async () => {
    const ana = await amb.cadastrar('ana@exemplo.com');
    const bia = await amb.cadastrar('bia@exemplo.com');

    const criada = await amb.chamar('POST', '/medicoes?user_id=' + bia, {
      userId: ana,
      corpo: medicaoValida({ user_id: bia }),
    });

    expect(criada.status).toBe(201);
    expect(criada.json.medicao.user_id).toBe(ana);

    const daBia = await amb.chamar('GET', '/medicoes?user_id=' + ana, { userId: bia });
    expect(daBia.json.medicoes).toHaveLength(0);
  });
});

describe('usuários', () => {
  it('cadastra, não devolve a senha e guarda só o hash', async () => {
    const id = await amb.cadastrar('ana@exemplo.com', 'abc123');
    const r = await amb.chamar('GET', '/usuarios/me', { userId: id });

    expect(r.status).toBe(200);
    expect(JSON.stringify(r.json)).not.toContain('password');

    const linha = await amb.banco.execute('SELECT password FROM users');
    expect(linha.rows[0]?.password).toBe(createHash('sha256').update('abc123').digest('hex'));
  });

  it('recusa e-mail repetido, mesmo com maiúsculas diferentes', async () => {
    await amb.cadastrar('ana@exemplo.com');

    const r = await amb.chamar('POST', '/usuarios', {
      corpo: {
        first_name: 'Outra',
        last_name: 'Pessoa',
        email: 'ANA@exemplo.com',
        password: 'senha123',
        birth_date: '1991-01-01T00:00:00.000Z',
        diabetes_type: 'outro',
      },
    });

    expect(r.status).toBe(409);
    expect(r.json.erro.codigo).toBe('email_em_uso');
  });

  it('faz login e dá a mesma resposta para e-mail inexistente e senha errada', async () => {
    await amb.cadastrar('ana@exemplo.com', 'senha123');

    const certo = await amb.chamar('POST', '/login', {
      corpo: { email: 'ana@exemplo.com', password: 'senha123' },
    });
    const senhaErrada = await amb.chamar('POST', '/login', {
      corpo: { email: 'ana@exemplo.com', password: 'errada' },
    });
    const semConta = await amb.chamar('POST', '/login', {
      corpo: { email: 'nao@existe.com', password: 'senha123' },
    });

    expect(certo.status).toBe(200);
    expect(senhaErrada.status).toBe(401);
    expect(semConta.status).toBe(401);
    expect(semConta.json).toEqual(senhaErrada.json);
  });

  it('atualiza só o perfil do usuário identificado e recusa e-mail de outro', async () => {
    const ana = await amb.cadastrar('ana@exemplo.com');
    await amb.cadastrar('bia@exemplo.com');

    const dados = {
      first_name: 'Ana',
      last_name: 'Souza',
      email: 'bia@exemplo.com',
      birth_date: '1990-05-10T00:00:00.000Z',
      diabetes_type: 'tipo2',
      notifications_enabled: false,
    };

    const conflito = await amb.chamar('PUT', '/usuarios/me', { userId: ana, corpo: dados });
    expect(conflito.status).toBe(409);

    const ok = await amb.chamar('PUT', '/usuarios/me', {
      userId: ana,
      corpo: { ...dados, email: 'ana@exemplo.com' },
    });

    expect(ok.status).toBe(200);
    expect(ok.json.usuario.last_name).toBe('Souza');
    expect(ok.json.usuario.notifications_enabled).toBe(false);
  });
});

describe('medições: isolamento entre usuários', () => {
  it('um usuário não lê, edita nem exclui medições de outro', async () => {
    const ana = await amb.cadastrar('ana@exemplo.com');
    const bia = await amb.cadastrar('bia@exemplo.com');

    const criada = await amb.chamar('POST', '/medicoes', { userId: ana, corpo: medicaoValida() });
    const id = criada.json.medicao.id;

    expect((await amb.chamar('GET', `/medicoes/${id}`, { userId: bia })).status).toBe(404);
    expect(
      (await amb.chamar('PUT', `/medicoes/${id}`, { userId: bia, corpo: medicaoValida({ glucose_level: 300 }) })).status
    ).toBe(404);

    await amb.chamar('DELETE', `/medicoes/${id}`, { userId: bia });
    await amb.chamar('POST', '/medicoes/excluir-lote', { userId: bia, corpo: { ids: [id] } });

    const aindaExiste = await amb.chamar('GET', `/medicoes/${id}`, { userId: ana });
    expect(aindaExiste.status).toBe(200);
    expect(aindaExiste.json.medicao.glucose_level).toBe(110);
  });

  it('classifica no servidor, recalcula ao editar e exclui em lote só as próprias', async () => {
    const ana = await amb.cadastrar('ana@exemplo.com');

    const baixa = await amb.chamar('POST', '/medicoes', { userId: ana, corpo: medicaoValida({ glucose_level: 60 }) });
    expect(baixa.json.medicao.classification).toBe('low');

    const editada = await amb.chamar('PUT', `/medicoes/${baixa.json.medicao.id}`, {
      userId: ana,
      corpo: medicaoValida({ glucose_level: 200, mood_id: 1, notes: 'depois do jantar' }),
    });
    expect(editada.json.medicao.classification).toBe('high');
    expect(editada.json.medicao.mood_id).toBe(1);

    const lote = await amb.chamar('POST', '/medicoes/excluir-lote', {
      userId: ana,
      corpo: { ids: [baixa.json.medicao.id] },
    });
    expect(lote.json.excluidas).toBe(1);
  });

  it('valida entradas: humor inexistente, glicemia fora da faixa e lote grande demais', async () => {
    const ana = await amb.cadastrar('ana@exemplo.com');

    const humor = await amb.chamar('POST', '/medicoes', { userId: ana, corpo: medicaoValida({ mood_id: 99 }) });
    expect(humor.status).toBe(400);

    const faixa = await amb.chamar('POST', '/medicoes', { userId: ana, corpo: medicaoValida({ glucose_level: 5000 }) });
    expect(faixa.status).toBe(400);
    expect(faixa.json.erro.codigo).toBe('dados_invalidos');

    const lote = await amb.chamar('POST', '/medicoes/excluir-lote', {
      userId: ana,
      corpo: { ids: Array.from({ length: 101 }, (_, i) => i + 1) },
    });
    expect(lote.status).toBe(400);
  });

  it('responde 400 para JSON inválido e 404 para id inexistente', async () => {
    const ana = await amb.cadastrar('ana@exemplo.com');

    const resposta = await amb.app.request('/medicoes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-User-Id': String(ana) },
      body: '{quebrado',
    });
    expect(resposta.status).toBe(400);

    expect((await amb.chamar('GET', '/medicoes/9999', { userId: ana })).status).toBe(404);
    expect((await amb.chamar('GET', '/medicoes/abc', { userId: ana })).status).toBe(400);
  });
});

describe('métricas, gráfico e humores', () => {
  it('calcula métricas do dia, filtra o gráfico por período e lista humores', async () => {
    const ana = await amb.cadastrar('ana@exemplo.com');
    const bia = await amb.cadastrar('bia@exemplo.com');

    await amb.chamar('POST', '/medicoes', { userId: ana, corpo: medicaoValida({ glucose_level: 100 }) });
    await amb.chamar('POST', '/medicoes', { userId: ana, corpo: medicaoValida({ glucose_level: 140 }) });
    await amb.chamar('POST', '/medicoes', { userId: bia, corpo: medicaoValida({ glucose_level: 300 }) });

    const metricas = await amb.chamar('GET', '/medicoes/metricas-do-dia', { userId: ana });
    expect(metricas.json.metricas).toMatchObject({ average: 120, highest: 140, lowest: 100 });

    const grafico = await amb.chamar('GET', '/medicoes/grafico?periodo=7', { userId: ana });
    expect(grafico.json.medicoes).toHaveLength(2);

    expect((await amb.chamar('GET', '/medicoes/grafico?periodo=30', { userId: ana })).status).toBe(400);

    const humores = await amb.chamar('GET', '/humores');
    expect(humores.json.humores).toEqual([
      { id: 1, name: 'happy' },
      { id: 2, name: 'sad' },
    ]);
  });
});

describe('erros inesperados', () => {
  it('não vazam detalhes internos para o cliente', async () => {
    const ana = await amb.cadastrar('ana@exemplo.com');
    await amb.banco.execute('DROP TABLE glucose_measurements');

    const silenciar = console.error;
    console.error = () => {};
    const r = await amb.chamar('GET', '/medicoes', { userId: ana });
    console.error = silenciar;

    expect(r.status).toBe(500);
    expect(r.json).toEqual({ erro: { codigo: 'erro_interno', mensagem: 'Erro interno do servidor.' } });
  });
});
