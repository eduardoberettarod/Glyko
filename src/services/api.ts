/**
 * LOCALIZAÇÃO: src/services/api.ts
 *
 * PROPÓSITO:
 * Cliente HTTP do aplicativo. É o ÚNICO lugar que fala com o backend
 * (EXPO_PUBLIC_API_URL) e que transforma falhas de rede em mensagens
 * claras para o usuário. O app não possui nenhuma credencial do banco.
 */

const TEMPO_LIMITE_EM_MS = 15000;

const MENSAGEM_PADRAO = 'Tente novamente em instantes.';

export type TipoDeErroDaApi =
  | 'configuracao'
  | 'sem_conexao'
  | 'timeout'
  | 'resposta_invalida'
  | 'http';

/**
 * Erro padronizado da API. A propriedade `message` já é uma frase
 * amigável, pronta para ser mostrada ao usuário em um Alert.
 */
export class ApiError extends Error {
  constructor(
    public tipo: TipoDeErroDaApi,
    mensagem: string,
    public status?: number,
    public codigo?: string
  ) {
    super(mensagem);
    this.name = 'ApiError';
  }
}

// Retorna a mensagem amigável de um erro da API, ou o texto padrão para qualquer outro erro.
export function mensagemDeErro(erro: unknown, padrao: string = MENSAGEM_PADRAO): string {
  return erro instanceof ApiError ? erro.message : padrao;
}

interface OpcoesDaRequisicao {
  metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  corpo?: unknown;
  query?: Record<string, string | number>;
  /** Id do usuário logado. Necessário nas rotas protegidas. */
  userId?: number;
}

// Lê e valida a URL base. Em produção só aceita HTTPS (a senha trafega no cadastro e no login).
function obterUrlBase(): string {
  const url = process.env.EXPO_PUBLIC_API_URL?.trim();

  if (!url) {
    throw new ApiError(
      'configuracao',
      'O aplicativo não está configurado corretamente. Avise o suporte.'
    );
  }

  if (!__DEV__ && !url.startsWith('https://')) {
    throw new ApiError(
      'configuracao',
      'O aplicativo não está configurado corretamente. Avise o suporte.'
    );
  }

  return url.replace(/\/+$/, '');
}

/**
 * ⚠️ PROVISÓRIO (Prompt 1): identifica o usuário pelo header X-User-Id.
 * Não é autenticação de verdade. O Prompt 2 troca este trecho por
 * `Authorization: Bearer <token de sessão>`; nenhuma tela precisa mudar.
 */
function montarCabecalhos(opcoes: OpcoesDaRequisicao): Record<string, string> {
  const cabecalhos: Record<string, string> = { Accept: 'application/json' };

  if (opcoes.corpo !== undefined) {
    cabecalhos['Content-Type'] = 'application/json';
  }

  if (opcoes.userId !== undefined) {
    cabecalhos['X-User-Id'] = String(opcoes.userId);
  }

  return cabecalhos;
}

function mensagemPorStatus(status: number): string {
  if (status >= 500) {
    return 'O servidor está com problemas no momento. Tente novamente mais tarde.';
  }

  if (status === 401) {
    return 'Sessão inválida. Entre novamente.';
  }

  if (status === 404) {
    return 'Não encontramos o que você procurava.';
  }

  return MENSAGEM_PADRAO;
}

// Converte uma resposta de erro do backend ({ erro: { codigo, mensagem, campos } }) em ApiError.
function criarErroHttp(status: number, corpo: unknown): ApiError {
  const erro = (corpo as { erro?: any } | undefined)?.erro;

  const codigo: string | undefined = typeof erro?.codigo === 'string' ? erro.codigo : undefined;

  const mensagemDoCampo: string | undefined =
    codigo === 'dados_invalidos' && typeof erro?.campos?.[0]?.mensagem === 'string'
      ? erro.campos[0].mensagem
      : undefined;

  const mensagem =
    status >= 500
      ? mensagemPorStatus(status)
      : mensagemDoCampo ??
        (typeof erro?.mensagem === 'string' ? erro.mensagem : mensagemPorStatus(status));

  return new ApiError('http', mensagem, status, codigo);
}

/**
 * Faz uma requisição ao backend e devolve o JSON da resposta.
 *
 * Erros possíveis (sempre ApiError):
 * - configuracao: URL da API ausente ou insegura;
 * - sem_conexao: sem internet ou servidor inacessível;
 * - timeout: o servidor demorou mais de 15 segundos;
 * - resposta_invalida: o servidor respondeu algo que não é JSON;
 * - http: o servidor respondeu com erro (400, 401, 404, 409, 5xx...).
 */
export async function requisicao<T>(
  caminho: string,
  opcoes: OpcoesDaRequisicao = {}
): Promise<T> {
  const urlBase = obterUrlBase();

  const parametros = opcoes.query
    ? '?' +
      Object.entries(opcoes.query)
        .map(([chave, valor]) => `${encodeURIComponent(chave)}=${encodeURIComponent(String(valor))}`)
        .join('&')
    : '';

  const controlador = new AbortController();
  let estourouOTempo = false;

  const temporizador = setTimeout(() => {
    estourouOTempo = true;
    controlador.abort();
  }, TEMPO_LIMITE_EM_MS);

  let resposta: Response;
  let texto: string;

  try {
    resposta = await fetch(`${urlBase}${caminho}${parametros}`, {
      method: opcoes.metodo ?? 'GET',
      headers: montarCabecalhos(opcoes),
      body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined,
      signal: controlador.signal,
    });

    texto = await resposta.text();
  } catch {
    if (estourouOTempo) {
      throw new ApiError(
        'timeout',
        'O servidor demorou para responder. Tente novamente.'
      );
    }

    throw new ApiError(
      'sem_conexao',
      'Sem conexão com a internet. Verifique sua rede e tente novamente.'
    );
  } finally {
    clearTimeout(temporizador);
  }

  let json: unknown;

  try {
    json = texto.length > 0 ? JSON.parse(texto) : undefined;
  } catch {
    // Corpo que não é JSON: se já era um erro HTTP, usa a mensagem do status.
    if (!resposta.ok) {
      throw criarErroHttp(resposta.status, undefined);
    }

    throw new ApiError(
      'resposta_invalida',
      'Recebemos uma resposta inesperada do servidor. Tente novamente mais tarde.'
    );
  }

  if (!resposta.ok) {
    throw criarErroHttp(resposta.status, json);
  }

  if (json === null || typeof json !== 'object') {
    throw new ApiError(
      'resposta_invalida',
      'Recebemos uma resposta inesperada do servidor. Tente novamente mais tarde.'
    );
  }

  return json as T;
}
