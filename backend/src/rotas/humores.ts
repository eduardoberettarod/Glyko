import { Hono } from 'hono';
import type { Ambiente, Banco } from '../tipos.js';

// Humores são dados fixos do app (sem informação pessoal), por isso esta rota é pública.
export function rotasDeHumores(banco: Banco) {
  const rotas = new Hono<Ambiente>();

  // Todos os humores cadastrados na tabela "moods", ordenados por id.
  rotas.get('/humores', async (c) => {
    const resultado = await banco.execute({
      sql: 'SELECT id, name FROM moods ORDER BY id ASC',
      args: [],
    });

    const humores = resultado.rows.map((linha) => ({
      id: Number(linha.id),
      name: String(linha.name),
    }));

    return c.json({ humores });
  });

  return rotas;
}
