import type { Client } from '@libsql/client';

export type Banco = Client;

// Variáveis que o middleware de identidade deixa disponíveis para as rotas.
export type Ambiente = {
  Variables: {
    userId: number;
  };
};
