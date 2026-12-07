import type { Context } from 'hono';
import { ZodError } from 'zod';

/**
 * Erro "esperado" da API: já carrega o status HTTP, um código estável
 * (usado pelo app) e uma mensagem segura para mostrar ao usuário.
 */
export class ErroApi extends Error {
  constructor(
    public status: 400 | 401 | 404 | 409 | 413,
    public codigo: string,
    mensagem: string,
    public campos?: { campo: string; mensagem: string }[]
  ) {
    super(mensagem);
  }
}

export function respostaDeErro(
  c: Context,
  status: ErroApi['status'] | 404 | 500,
  codigo: string,
  mensagem: string,
  campos?: ErroApi['campos']
) {
  return c.json({ erro: { codigo, mensagem, ...(campos ? { campos } : {}) } }, status);
}

// Converte qualquer erro lançado nas rotas no formato padrão { erro: { codigo, mensagem } }.
export function tratarErro(erro: unknown, c: Context) {
  if (erro instanceof ErroApi) {
    return respostaDeErro(c, erro.status, erro.codigo, erro.message, erro.campos);
  }

  if (erro instanceof ZodError) {
    const campos = erro.issues.map((issue) => ({
      campo: issue.path.join('.'),
      mensagem: issue.message,
    }));

    return respostaDeErro(c, 400, 'dados_invalidos', 'Os dados enviados são inválidos.', campos);
  }

  // Detalhes do erro ficam só no log do servidor; o cliente nunca os recebe.
  console.error('Erro inesperado:', erro);
  return respostaDeErro(c, 500, 'erro_interno', 'Erro interno do servidor.');
}
