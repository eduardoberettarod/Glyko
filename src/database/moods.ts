/**
 * LOCALIZAÇÃO: src/database/moods.ts
 *
 * PROPÓSITO:
 * Funções relacionadas aos humores ("moods"), buscados pela API.
 *
 * Os humores são pré-definidos pelo aplicativo.
 */

import { requisicao } from '@/services/api';

export interface Humor {
  id: number;
  name: string;
}

// Busca na API todos os humores cadastrados, ordenados por id, e retorna a lista tipada.
export async function listarHumores(): Promise<Humor[]> {
  const resposta = await requisicao<{ humores: Humor[] }>('/humores');

  return resposta.humores;
}
