import { ErroApi } from './erros.js';

// Lê o corpo JSON; se não for JSON válido, responde 400 em vez de 500.
export async function lerJson(req: { json: () => Promise<unknown> }): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ErroApi(400, 'json_invalido', 'Corpo da requisição inválido.');
  }
}
