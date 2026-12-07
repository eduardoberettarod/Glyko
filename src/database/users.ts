import { ApiError, requisicao } from '@/services/api';

/**
 * Dados necessários para criar ou atualizar um usuário.
 */
export interface DadosDoUsuario {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  birth_date: string;
  diabetes_type: string;
  notifications_enabled?: boolean;
}

/**
 * Formato do usuário que será utilizado pelo aplicativo.
 *
 * A senha não é retornada para as telas.
 */
export interface Usuario {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  birth_date: string;
  diabetes_type: string;
  notifications_enabled: boolean;
  created_at: string;
}

interface RespostaDeUsuario {
  usuario: Usuario;
}

/**
 * 1) CRIAR USUÁRIO
 *
 * Cria um novo usuário através da API.
 *
 * A senha é enviada ao servidor, que gera o hash antes de salvar.
 *
 * USADA EM:
 * Tela de cadastro.
 */
export async function criarUsuario(
  dados: DadosDoUsuario
): Promise<Usuario> {

  const resposta = await requisicao<RespostaDeUsuario>('/usuarios', {
    metodo: 'POST',
    corpo: dados,
  });

  return resposta.usuario;
}


/**
 * 2) BUSCAR USUÁRIO POR ID
 *
 * Busca os dados do usuário logado.
 *
 * USADA EM:
 * Perfil e outras telas que precisam dos dados
 * do usuário atualmente logado.
 */
export async function buscarUsuarioPorId(
  id: number
): Promise<Usuario> {

  const resposta = await requisicao<RespostaDeUsuario>('/usuarios/me', {
    userId: id,
  });

  return resposta.usuario;
}


/**
 * 3) AUTENTICAR USUÁRIO
 *
 * Envia email e senha para a API, que confere se
 * correspondem a um usuário cadastrado.
 *
 * USADA EM:
 * Tela de login.
 *
 * Retorna o usuário caso os dados estejam corretos.
 * Retorna null caso email ou senha estejam incorretos.
 * Falhas de rede ou do servidor lançam ApiError.
 */
export async function autenticarUsuario(
  email: string,
  senha: string
): Promise<Usuario | null> {

  try {
    const resposta = await requisicao<RespostaDeUsuario>('/login', {
      metodo: 'POST',
      corpo: { email, password: senha },
    });

    return resposta.usuario;
  } catch (erro) {
    if (erro instanceof ApiError && erro.codigo === 'credenciais_invalidas') {
      return null;
    }

    throw erro;
  }
}


/**
 * 4) ATUALIZAR USUÁRIO
 *
 * Atualiza os dados do usuário.
 *
 * A senha não é alterada por esta função.
 *
 * USADA EM:
 * Tela de perfil.
 */
export async function atualizarUsuario(
  id: number,
  dados: Omit<DadosDoUsuario, 'password'>
): Promise<Usuario> {

  const resposta = await requisicao<RespostaDeUsuario>('/usuarios/me', {
    metodo: 'PUT',
    corpo: dados,
    userId: id,
  });

  return resposta.usuario;
}


/**
 * 5) ALTERAR SENHA
 *
 * Ainda não disponível: com a identificação provisória do Prompt 1,
 * qualquer pessoa conseguiria trocar a senha de outra conta.
 * Será liberada no Prompt 2, junto com o token de sessão.
 */
export async function alterarSenha(
  _id: number,
  _novaSenha: string
): Promise<void> {
  throw new Error('Alterar senha ainda não está disponível.');
}


/**
 * 6) EXCLUIR USUÁRIO
 *
 * Ainda não disponível, pelo mesmo motivo de alterarSenha().
 * Será liberada no Prompt 2, junto com o token de sessão.
 */
export async function excluirUsuario(
  _id: number
): Promise<void> {
  throw new Error('Excluir conta ainda não está disponível.');
}
