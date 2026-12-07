/**
 * Converte uma senha em um hash SHA-256 (hexadecimal, minúsculo).
 *
 * Mantém o MESMO formato que o app gerava com expo-crypto (SHA-256 sem sal),
 * para que os usuários já cadastrados continuem conseguindo entrar.
 * A migração para um hash com sal (bcrypt/argon2) fica para o Prompt 2.
 */
export async function gerarHashSenha(senha: string): Promise<string> {
  const bytes = new TextEncoder().encode(senha);
  const digest = await crypto.subtle.digest('SHA-256', bytes);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

// Compara dois textos sem parar no primeiro caractere diferente (evita vazar informação pelo tempo de resposta).
export function iguaisEmTempoConstante(a: string, b: string): boolean {
  const tamanho = Math.max(a.length, b.length);
  let diferenca = a.length ^ b.length;

  for (let i = 0; i < tamanho; i++) {
    diferenca |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }

  return diferenca === 0;
}
