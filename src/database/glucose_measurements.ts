import { requisicao } from '@/services/api';

/**
 * Dados necessários para criar uma nova medição.
 *
 * A classificação não é recebida da tela.
 * Ela é calculada automaticamente pelo servidor.
 */
export interface DadosDaMedicao {
  user_id: number;
  glucose_level: number;
  measurement_context: string;
  measured_at: string;
  mood_id?: number | null;
  notes?: string | null;
}

/**
 * Formato da medição utilizado pelo aplicativo.
 */
export interface Medicao {
  id: number;
  user_id: number;
  glucose_level: number;
  classification: string;
  measurement_context: string;
  measured_at: string;
  mood_id: number | null;
  notes: string | null;
}

// Quantidade máxima de ids aceita pela API em uma única exclusão em lote.
const TAMANHO_DO_LOTE = 100;

interface RespostaDeMedicao {
  medicao: Medicao;
}

interface RespostaDeMedicoes {
  medicoes: Medicao[];
}

/**
 * 1) CRIAR MEDIÇÃO
 *
 * Salva uma nova medição de glicemia através da API.
 *
 * A classificação é definida automaticamente pelo servidor
 * de acordo com o valor da glicemia.
 *
 * USADA EM:
 * Tela de adicionar glicemia.
 */
export async function criarMedicao(
  dados: DadosDaMedicao
): Promise<Medicao> {
  const { user_id, ...corpo } = dados;

  const resposta = await requisicao<RespostaDeMedicao>('/medicoes', {
    metodo: 'POST',
    corpo,
    userId: user_id,
  });

  return resposta.medicao;
}

/**
 * 2) LISTAR MEDIÇÕES
 *
 * Busca as medições de um usuário.
 *
 * Retorna as medições mais recentes primeiro.
 *
 * USADA EM:
 * Tela de Histórico.
 */
export async function listarMedicoes(
  userId: number
): Promise<Medicao[]> {
  const resposta = await requisicao<RespostaDeMedicoes>('/medicoes', {
    userId,
  });

  return resposta.medicoes;
}

/**
 * 3) BUSCAR MEDIÇÃO POR ID
 *
 * Busca uma única medição através do seu ID.
 *
 * O servidor garante que o usuário só consiga acessar
 * uma medição pertencente à sua própria conta.
 *
 * USADA EM:
 * Futura página de detalhes da medição.
 */
export async function buscarMedicaoPorId(
  id: number,
  userId: number
): Promise<Medicao> {
  const resposta = await requisicao<RespostaDeMedicao>(`/medicoes/${id}`, {
    userId,
  });

  return resposta.medicao;
}

/**
 * 4) ATUALIZAR MEDIÇÃO
 *
 * Atualiza os dados de uma medição existente.
 *
 * A classificação é recalculada automaticamente
 * pelo servidor caso o valor da glicemia seja alterado.
 *
 * USADA EM:
 * Futura edição de uma medição.
 */
export async function atualizarMedicao(
  id: number,
  userId: number,
  dados: Omit<DadosDaMedicao, 'user_id'>
): Promise<Medicao> {
  const resposta = await requisicao<RespostaDeMedicao>(`/medicoes/${id}`, {
    metodo: 'PUT',
    corpo: dados,
    userId,
  });

  return resposta.medicao;
}

/**
 * 5) EXCLUIR UMA MEDIÇÃO
 *
 * Remove definitivamente uma medição.
 *
 * USADA EM:
 * Página de detalhes ou histórico.
 */
export async function excluirMedicao(
  id: number,
  userId: number
): Promise<void> {
  await requisicao(`/medicoes/${id}`, {
    metodo: 'DELETE',
    userId,
  });
}

/**
 * 6) EXCLUIR VÁRIAS MEDIÇÕES
 *
 * Remove várias medições selecionadas pelo usuário.
 * A API aceita até 100 ids por chamada, então listas
 * maiores são enviadas em lotes.
 *
 * USADA EM:
 * Histórico, quando o usuário seleciona vários cards
 * e confirma a exclusão.
 */
export async function excluirMedicoes(
  ids: number[],
  userId: number
): Promise<void> {
  for (let inicio = 0; inicio < ids.length; inicio += TAMANHO_DO_LOTE) {
    await requisicao('/medicoes/excluir-lote', {
      metodo: 'POST',
      corpo: { ids: ids.slice(inicio, inicio + TAMANHO_DO_LOTE) },
      userId,
    });
  }
}

/**
 * 7) BUSCAR MÉTRICAS DO DIA
 *
 * Retorna:
 * - última medição
 * - maior medição
 * - menor medição
 * - média do dia
 *
 * USADA EM:
 * Painel de métricas da Home.
 */
export async function buscarMetricasDoDia(
  userId: number
) {
  const resposta = await requisicao<{
    metricas: {
      average: number | null;
      highest: number | null;
      lowest: number | null;
      latest: number | null;
    };
  }>('/medicoes/metricas-do-dia', { userId });

  return resposta.metricas;
}

/**
 * 8) BUSCAR DADOS DO GRÁFICO
 *
 * Busca as medições de acordo com o período escolhido.
 *
 * Períodos disponíveis:
 * - 7 dias
 * - 3 meses
 * - 6 meses
 *
 * USADA EM:
 * Gráfico da tela de Histórico.
 */
export async function buscarDadosGrafico(
  userId: number,
  periodo: 7 | 90 | 180
): Promise<Medicao[]> {
  const resposta = await requisicao<RespostaDeMedicoes>('/medicoes/grafico', {
    query: { periodo },
    userId,
  });

  return resposta.medicoes;
}
