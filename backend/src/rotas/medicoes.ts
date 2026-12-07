import { Hono } from 'hono';
import { ErroApi } from '../erros.js';
import { classificarGlicemia } from '../glicemia.js';
import { lerJson } from '../http.js';
import {
  exclusaoEmLoteSchema,
  idSchema,
  medicaoSchema,
  periodoDoGraficoSchema,
} from '../schemas.js';
import type { Ambiente, Banco } from '../tipos.js';

/**
 * Os nomes seguem exatamente os nomes das colunas
 * existentes no banco de dados.
 */
interface LinhaDaTabelaGlucose {
  id: number;
  user_id: number;
  glucose_level: number;
  classification: string;
  measurement_context: string;
  measured_at: string;
  mood_id: number | null;
  notes: string | null;
}

// Converte uma linha do banco para o formato utilizado pelo aplicativo.
function converterLinhaParaMedicao(linha: LinhaDaTabelaGlucose) {
  return {
    id: Number(linha.id),
    user_id: Number(linha.user_id),
    glucose_level: Number(linha.glucose_level),
    classification: linha.classification,
    measurement_context: linha.measurement_context,
    measured_at: linha.measured_at,
    mood_id: linha.mood_id === null ? null : Number(linha.mood_id),
    notes: linha.notes,
  };
}

function medicaoNaoEncontrada() {
  return new ErroApi(404, 'medicao_nao_encontrada', 'Medição não encontrada.');
}

// Garante que o humor informado existe (evita erro de chave estrangeira virar 500).
async function validarHumor(banco: Banco, moodId: number | null | undefined) {
  if (moodId === null || moodId === undefined) {
    return;
  }

  const resultado = await banco.execute({
    sql: 'SELECT id FROM moods WHERE id = ?',
    args: [moodId],
  });

  if (resultado.rows.length === 0) {
    throw new ErroApi(400, 'dados_invalidos', 'Os dados enviados são inválidos.', [
      { campo: 'mood_id', mensagem: 'Humor inexistente.' },
    ]);
  }
}

// Todas as rotas daqui exigem o middleware de identidade e SEMPRE filtram por user_id.
export function rotasDeMedicoes(banco: Banco) {
  const rotas = new Hono<Ambiente>();

  // Lista as medições do usuário, das mais recentes para as mais antigas.
  rotas.get('/medicoes', async (c) => {
    const resultado = await banco.execute({
      sql: `
        SELECT *
        FROM glucose_measurements
        WHERE user_id = ?
        ORDER BY measured_at DESC
      `,
      args: [c.get('userId')],
    });

    const linhas = resultado.rows as unknown as LinhaDaTabelaGlucose[];
    return c.json({ medicoes: linhas.map(converterLinhaParaMedicao) });
  });

  // Última, maior, menor e média das medições do dia.
  rotas.get('/medicoes/metricas-do-dia', async (c) => {
    const userId = c.get('userId');

    const resumo = await banco.execute({
      sql: `
        SELECT
          ROUND(AVG(glucose_level), 0) AS average,
          MAX(glucose_level) AS highest,
          MIN(glucose_level) AS lowest
        FROM glucose_measurements
        WHERE user_id = ?
          AND date(measured_at) = date('now')
      `,
      args: [userId],
    });

    const ultima = await banco.execute({
      sql: `
        SELECT glucose_level
        FROM glucose_measurements
        WHERE user_id = ?
          AND date(measured_at) = date('now')
        ORDER BY measured_at DESC
        LIMIT 1
      `,
      args: [userId],
    });

    const linha = resumo.rows[0] as unknown as {
      average: number | null;
      highest: number | null;
      lowest: number | null;
    };

    const paraNumero = (valor: number | null | undefined) =>
      valor === null || valor === undefined ? null : Number(valor);

    return c.json({
      metricas: {
        average: paraNumero(linha.average),
        highest: paraNumero(linha.highest),
        lowest: paraNumero(linha.lowest),
        latest: ultima.rows.length > 0 ? Number(ultima.rows[0]?.glucose_level) : null,
      },
    });
  });

  // Medições do período escolhido (7, 90 ou 180 dias), em ordem crescente, para o gráfico.
  rotas.get('/medicoes/grafico', async (c) => {
    const periodo = periodoDoGraficoSchema.parse(c.req.query('periodo'));

    const resultado = await banco.execute({
      sql: `
        SELECT *
        FROM glucose_measurements
        WHERE user_id = ?
          AND measured_at >= datetime('now', '-' || ? || ' days')
        ORDER BY measured_at ASC
      `,
      args: [c.get('userId'), periodo],
    });

    const linhas = resultado.rows as unknown as LinhaDaTabelaGlucose[];
    return c.json({ medicoes: linhas.map(converterLinhaParaMedicao) });
  });

  // Exclui várias medições de uma vez (somente as do próprio usuário).
  rotas.post('/medicoes/excluir-lote', async (c) => {
    const { ids } = exclusaoEmLoteSchema.parse(await lerJson(c.req));
    const marcadores = ids.map(() => '?').join(', ');

    const resultado = await banco.execute({
      sql: `
        DELETE FROM glucose_measurements
        WHERE user_id = ?
          AND id IN (${marcadores})
      `,
      args: [c.get('userId'), ...ids],
    });

    return c.json({ excluidas: resultado.rowsAffected });
  });

  // Cria uma medição. A classificação é calculada aqui; qualquer user_id no corpo é ignorado.
  rotas.post('/medicoes', async (c) => {
    const dados = medicaoSchema.parse(await lerJson(c.req));
    await validarHumor(banco, dados.mood_id);

    const resultado = await banco.execute({
      sql: `
        INSERT INTO glucose_measurements
        (user_id, glucose_level, classification, measurement_context, measured_at, mood_id, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        RETURNING *
      `,
      args: [
        c.get('userId'),
        dados.glucose_level,
        classificarGlicemia(dados.glucose_level),
        dados.measurement_context,
        dados.measured_at,
        dados.mood_id ?? null,
        dados.notes ?? null,
      ],
    });

    const linha = resultado.rows[0] as unknown as LinhaDaTabelaGlucose;
    return c.json({ medicao: converterLinhaParaMedicao(linha) }, 201);
  });

  rotas.get('/medicoes/:id', async (c) => {
    const id = idSchema.parse(c.req.param('id'));

    const resultado = await banco.execute({
      sql: `
        SELECT *
        FROM glucose_measurements
        WHERE id = ?
          AND user_id = ?
      `,
      args: [id, c.get('userId')],
    });

    const linha = resultado.rows[0] as unknown as LinhaDaTabelaGlucose | undefined;

    if (!linha) {
      throw medicaoNaoEncontrada();
    }

    return c.json({ medicao: converterLinhaParaMedicao(linha) });
  });

  // Atualiza uma medição existente e recalcula a classificação.
  rotas.put('/medicoes/:id', async (c) => {
    const id = idSchema.parse(c.req.param('id'));
    const dados = medicaoSchema.parse(await lerJson(c.req));
    await validarHumor(banco, dados.mood_id);

    const resultado = await banco.execute({
      sql: `
        UPDATE glucose_measurements
        SET
          glucose_level = ?,
          classification = ?,
          measurement_context = ?,
          measured_at = ?,
          mood_id = ?,
          notes = ?
        WHERE id = ?
          AND user_id = ?
        RETURNING *
      `,
      args: [
        dados.glucose_level,
        classificarGlicemia(dados.glucose_level),
        dados.measurement_context,
        dados.measured_at,
        dados.mood_id ?? null,
        dados.notes ?? null,
        id,
        c.get('userId'),
      ],
    });

    const linha = resultado.rows[0] as unknown as LinhaDaTabelaGlucose | undefined;

    if (!linha) {
      throw medicaoNaoEncontrada();
    }

    return c.json({ medicao: converterLinhaParaMedicao(linha) });
  });

  // Exclui definitivamente uma medição do usuário.
  rotas.delete('/medicoes/:id', async (c) => {
    const id = idSchema.parse(c.req.param('id'));

    const resultado = await banco.execute({
      sql: `
        DELETE FROM glucose_measurements
        WHERE id = ?
          AND user_id = ?
      `,
      args: [id, c.get('userId')],
    });

    return c.json({ excluidas: resultado.rowsAffected });
  });

  return rotas;
}
