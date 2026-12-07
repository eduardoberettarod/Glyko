import { serve } from '@hono/node-server';
import { createClient } from '@libsql/client/web';
import { criarApp } from './app.js';

const urlDoTurso = process.env.TURSO_URL;
const tokenDoTurso = process.env.TURSO_AUTH_TOKEN;

if (!urlDoTurso || !tokenDoTurso) {
  throw new Error(
    'Variáveis de ambiente do Turso não configuradas. Verifique o arquivo backend/.env (TURSO_URL / TURSO_AUTH_TOKEN).'
  );
}

const banco = createClient({ url: urlDoTurso, authToken: tokenDoTurso });
const porta = Number(process.env.PORT ?? 3000);

serve({ fetch: criarApp(banco).fetch, port: porta }, () => {
  console.log(`Glyko backend rodando em http://localhost:${porta}`);
  console.warn(
    'ATENÇÃO: a identidade do usuário (header X-User-Id) é PROVISÓRIA e insegura. Não publique com dados reais antes do Prompt 2.'
  );
});
