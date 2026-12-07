import { createMiddleware } from 'hono/factory';
import { ErroApi } from './erros.js';
import type { Ambiente, Banco } from './tipos.js';

/**
 * ÚNICO PONTO onde o backend descobre quem é o usuário da requisição.
 *
 * Todas as rotas protegidas leem `c.get('userId')`; nenhuma rota aceita
 * user_id vindo de parâmetro de URL, query string ou corpo da requisição.
 *
 * ⚠️ MECANISMO PROVISÓRIO (Prompt 1): o app envia o id no header `X-User-Id`.
 * Isso NÃO é autenticação: qualquer pessoa que conheça um id consegue agir
 * como aquele usuário. Não publique este backend com dados reais antes de
 * trocar este middleware por token de sessão (Prompt 2). Só este arquivo
 * (e o cliente em src/services/api.ts) precisa mudar.
 */
export function identificarUsuario(banco: Banco) {
  return createMiddleware<Ambiente>(async (c, proximo) => {
    const bruto = c.req.header('X-User-Id');

    if (!bruto || !/^\d{1,15}$/.test(bruto)) {
      throw new ErroApi(401, 'nao_autenticado', 'Sessão inválida. Entre novamente.');
    }

    const userId = Number(bruto);

    // Garante que o usuário ainda existe (conta excluída não continua "logada").
    const resultado = await banco.execute({
      sql: 'SELECT id FROM users WHERE id = ?',
      args: [userId],
    });

    if (resultado.rows.length === 0) {
      throw new ErroApi(401, 'nao_autenticado', 'Sessão inválida. Entre novamente.');
    }

    c.set('userId', userId);
    await proximo();
  });
}
