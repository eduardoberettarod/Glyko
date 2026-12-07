import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { respostaDeErro, tratarErro } from './erros.js';
import { identificarUsuario } from './identidade.js';
import { rotasDeHumores } from './rotas/humores.js';
import { rotasDeMedicoes } from './rotas/medicoes.js';
import { rotasDeUsuarioLogado, rotasPublicasDeUsuarios } from './rotas/usuarios.js';
import type { Ambiente, Banco } from './tipos.js';

/**
 * Monta a API. Recebe o banco já criado para funcionar igual em Node,
 * Vercel, Render ou Cloudflare Workers (cada plataforma só precisa
 * de um arquivo de entrada que crie o cliente do Turso e chame esta função).
 */
export function criarApp(banco: Banco) {
  const app = new Hono<Ambiente>();

  app.use(secureHeaders());

  app.use(
    bodyLimit({
      maxSize: 50 * 1024,
      onError: (c) =>
        respostaDeErro(c, 413, 'corpo_muito_grande', 'Requisição grande demais.'),
    })
  );

  app.onError(tratarErro);
  app.notFound((c) => respostaDeErro(c, 404, 'rota_nao_encontrada', 'Rota não encontrada.'));

  app.get('/saude', (c) => c.json({ ok: true }));

  // Rotas públicas.
  app.route('/', rotasPublicasDeUsuarios(banco));
  app.route('/', rotasDeHumores(banco));

  // Rotas protegidas: o middleware de identidade é o único ponto que define o userId.
  const identificar = identificarUsuario(banco);
  app.use('/usuarios/me', identificar);
  app.use('/medicoes/*', identificar);
  app.use('/medicoes', identificar);

  app.route('/', rotasDeUsuarioLogado(banco));
  app.route('/', rotasDeMedicoes(banco));

  return app;
}
