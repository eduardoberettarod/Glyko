import { Hono } from 'hono';
import { ErroApi } from '../erros.js';
import { lerJson } from '../http.js';
import { gerarHashSenha, iguaisEmTempoConstante } from '../seguranca.js';
import {
  atualizacaoDeUsuarioSchema,
  cadastroSchema,
  loginSchema,
} from '../schemas.js';
import type { Ambiente, Banco } from '../tipos.js';

/**
 * Os nomes seguem exatamente os nomes das colunas
 * existentes no banco de dados.
 */
interface LinhaDaTabelaUsers {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  birth_date: string;
  diabetes_type: string;
  notifications_enabled: number;
  created_at: string;
}

// Converte uma linha do banco para o formato público do usuário (a senha NUNCA é retornada).
function converterLinhaParaUsuario(linha: LinhaDaTabelaUsers) {
  return {
    id: Number(linha.id),
    first_name: linha.first_name,
    last_name: linha.last_name,
    email: linha.email,
    birth_date: linha.birth_date,
    diabetes_type: linha.diabetes_type,
    notifications_enabled: Number(linha.notifications_enabled) === 1,
    created_at: linha.created_at,
  };
}

// Verifica se já existe outro usuário com o e-mail (sem diferenciar maiúsculas de minúsculas).
async function emailEmUso(banco: Banco, email: string, ignorarId?: number): Promise<boolean> {
  const resultado = await banco.execute({
    sql: 'SELECT id FROM users WHERE lower(email) = lower(?) AND id != ?',
    args: [email, ignorarId ?? -1],
  });

  return resultado.rows.length > 0;
}

function erroDeEmailEmUso() {
  return new ErroApi(409, 'email_em_uso', 'Este e-mail já está cadastrado.');
}

function ehViolacaoDeUnicidade(erro: unknown): boolean {
  return erro instanceof Error && /UNIQUE constraint failed/i.test(erro.message);
}

// Rotas públicas: cadastro e login (não dependem do middleware de identidade).
export function rotasPublicasDeUsuarios(banco: Banco) {
  const rotas = new Hono<Ambiente>();

  // Cria o usuário; a senha vira hash antes de ser salva.
  rotas.post('/usuarios', async (c) => {
    const dados = cadastroSchema.parse(await lerJson(c.req));

    if (await emailEmUso(banco, dados.email)) {
      throw erroDeEmailEmUso();
    }

    try {
      const resultado = await banco.execute({
        sql: `
          INSERT INTO users
          (first_name, last_name, email, password, birth_date, diabetes_type, notifications_enabled)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          RETURNING *
        `,
        args: [
          dados.first_name,
          dados.last_name,
          dados.email,
          await gerarHashSenha(dados.password),
          dados.birth_date,
          dados.diabetes_type,
          dados.notifications_enabled === false ? 0 : 1,
        ],
      });

      const linha = resultado.rows[0] as unknown as LinhaDaTabelaUsers;
      return c.json({ usuario: converterLinhaParaUsuario(linha) }, 201);
    } catch (erro) {
      if (ehViolacaoDeUnicidade(erro)) {
        throw erroDeEmailEmUso();
      }

      throw erro;
    }
  });

  // Confere e-mail e senha. A resposta é a mesma para "e-mail não existe" e "senha errada".
  rotas.post('/login', async (c) => {
    const dados = loginSchema.parse(await lerJson(c.req));

    const resultado = await banco.execute({
      sql: 'SELECT * FROM users WHERE lower(email) = lower(?)',
      args: [dados.email],
    });

    const linha = resultado.rows[0] as unknown as LinhaDaTabelaUsers | undefined;

    // O hash é calculado mesmo quando o e-mail não existe, para o tempo de resposta não revelar isso.
    const hashInformado = await gerarHashSenha(dados.password);
    const hashEsperado = linha?.password ?? '';

    if (!linha || !iguaisEmTempoConstante(hashInformado, hashEsperado)) {
      throw new ErroApi(401, 'credenciais_invalidas', 'E-mail ou senha incorretos.');
    }

    return c.json({ usuario: converterLinhaParaUsuario(linha) });
  });

  return rotas;
}

// Rotas protegidas: sempre operam sobre o usuário identificado pelo middleware.
export function rotasDeUsuarioLogado(banco: Banco) {
  const rotas = new Hono<Ambiente>();

  rotas.get('/usuarios/me', async (c) => {
    const resultado = await banco.execute({
      sql: 'SELECT * FROM users WHERE id = ?',
      args: [c.get('userId')],
    });

    const linha = resultado.rows[0] as unknown as LinhaDaTabelaUsers | undefined;

    if (!linha) {
      throw new ErroApi(404, 'usuario_nao_encontrado', 'Usuário não encontrado.');
    }

    return c.json({ usuario: converterLinhaParaUsuario(linha) });
  });

  // Atualiza o perfil. A senha não é alterada por esta rota.
  rotas.put('/usuarios/me', async (c) => {
    const userId = c.get('userId');
    const dados = atualizacaoDeUsuarioSchema.parse(await lerJson(c.req));

    if (await emailEmUso(banco, dados.email, userId)) {
      throw erroDeEmailEmUso();
    }

    try {
      const resultado = await banco.execute({
        sql: `
          UPDATE users
          SET
            first_name = ?,
            last_name = ?,
            email = ?,
            birth_date = ?,
            diabetes_type = ?,
            notifications_enabled = COALESCE(?, notifications_enabled)
          WHERE id = ?
          RETURNING *
        `,
        args: [
          dados.first_name,
          dados.last_name,
          dados.email,
          dados.birth_date,
          dados.diabetes_type,
          dados.notifications_enabled === undefined ? null : dados.notifications_enabled ? 1 : 0,
          userId,
        ],
      });

      const linha = resultado.rows[0] as unknown as LinhaDaTabelaUsers | undefined;

      if (!linha) {
        throw new ErroApi(404, 'usuario_nao_encontrado', 'Usuário não encontrado.');
      }

      return c.json({ usuario: converterLinhaParaUsuario(linha) });
    } catch (erro) {
      if (ehViolacaoDeUnicidade(erro)) {
        throw erroDeEmailEmUso();
      }

      throw erro;
    }
  });

  return rotas;
}
