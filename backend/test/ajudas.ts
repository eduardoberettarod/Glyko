import { createClient } from '@libsql/client';
import { criarApp } from '../src/app.js';

// Schema deduzido das queries do app (o schema real do Turso não está no repositório).
export async function criarAmbienteDeTeste() {
  const banco = createClient({ url: ':memory:' });

  await banco.batch([
    `CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL,
      password TEXT NOT NULL,
      birth_date TEXT NOT NULL,
      diabetes_type TEXT NOT NULL,
      notifications_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE moods (id INTEGER PRIMARY KEY, name TEXT NOT NULL)`,
    `CREATE TABLE glucose_measurements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      glucose_level INTEGER NOT NULL,
      classification TEXT NOT NULL,
      measurement_context TEXT NOT NULL,
      measured_at TEXT NOT NULL,
      mood_id INTEGER REFERENCES moods(id),
      notes TEXT
    )`,
    `INSERT INTO moods (id, name) VALUES (1, 'happy'), (2, 'sad')`,
  ]);

  const app = criarApp(banco);

  async function chamar(
    metodo: string,
    caminho: string,
    opcoes: { corpo?: unknown; userId?: number | string } = {}
  ) {
    const cabecalhos: Record<string, string> = {};

    if (opcoes.corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
    if (opcoes.userId !== undefined) cabecalhos['X-User-Id'] = String(opcoes.userId);

    const resposta = await app.request(caminho, {
      method: metodo,
      headers: cabecalhos,
      body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
    });

    return { status: resposta.status, json: (await resposta.json()) as any };
  }

  async function cadastrar(email: string, senha = 'senha123') {
    const { json } = await chamar('POST', '/usuarios', {
      corpo: {
        first_name: 'Ana',
        last_name: 'Silva',
        email,
        password: senha,
        birth_date: '1990-05-10T00:00:00.000Z',
        diabetes_type: 'tipo2',
      },
    });

    return json.usuario.id as number;
  }

  return { banco, app, chamar, cadastrar };
}

export function medicaoValida(sobrescrever: Record<string, unknown> = {}) {
  return {
    glucose_level: 110,
    measurement_context: 'fasting',
    measured_at: new Date().toISOString(),
    ...sobrescrever,
  };
}
