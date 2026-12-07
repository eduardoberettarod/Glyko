# Glyko

Glyko é um aplicativo mobile desenvolvido com React Native e Expo para auxiliar pessoas com diabetes no acompanhamento da glicemia no dia a dia. O objetivo principal é substituir o caderno de anotações por um histórico organizado, acessível e fácil de interpretar, com métricas, gráficos e lembretes que ajudam o usuário a manter um controle mais consciente da sua saúde.

## O que o projeto faz

O app permite que o usuário:

- cadastre sua conta e configure o tipo de diabetes;
- registre medições de glicemia em mg/dL;
- associe o humor ou o estado do momento da medição;
- acompanhe métricas do dia, como última, menor, maior e média das leituras;
- visualize um painel com a evolução dos dados em gráficos;
- consulte o histórico completo de medições;
- edite ou exclua registros antigos;
- exporte um relatório em PDF com os dados do paciente;
- receba lembretes para registrar a glicemia em horários definidos.

Em resumo, o Glyko funciona como um diário inteligente de glicemia, com foco em praticidade, organização e apoio ao autocuidado.

## Como o app funciona

O fluxo principal do aplicativo segue esta lógica:

1. O usuário cria uma conta e informa dados pessoais e o tipo de diabetes.
2. Na tela de registro, ele insere o valor da glicemia e seleciona como está se sentindo naquele momento.
3. O sistema classifica a leitura como baixa, normal ou alta, com base na faixa de referência da glicemia.
4. A dashboard apresenta os indicadores do dia e um gráfico visual resumindo a distribuição dos dados.
5. O usuário pode acessar o histórico para revisar registros passados, editar informações ou excluir entradas.
6. O perfil guarda preferências do usuário, como notificações ativas e tipo de diabetes.
7. O aplicativo agenda lembretes automáticos para incentivar a medição em horários regulares.

## Principais funcionalidades

- Login e persistência de sessão do usuário
- Cadastro e atualização de perfil
- Registro de glicemia com validação de dados
- Classificação de glicemia por faixa
- Histórico de registros com filtros e consultas
- Dashboard com indicadores de desempenho
- Gráficos e análise visual
- Exportação de relatório em PDF
- Notificações de lembrete

## Tecnologias utilizadas

- React Native
- Expo
- Expo Router
- TypeScript
- Hono + Zod (backend em `backend/`)
- LibSQL / Turso (acessado somente pelo backend)
- AsyncStorage
- Expo Notifications
- react-native-gifted-charts
- react-native-svg
- expo-print
- expo-sharing
- react-native-safe-area-context
- react-native-reanimated
- Expo Linear Gradient
- @expo/vector-icons

## Estrutura do projeto

```text
Glyko/
├── backend/                  # API (Hono + TypeScript) que acessa o Turso
│   ├── src/                  # rotas, validação (Zod) e middleware de identidade
│   └── test/                 # testes do backend (Vitest)
├── src/
│   ├── app/                  # telas e fluxo de navegação
│   ├── components/          # componentes reutilizáveis
│   ├── contexts/            # contextos de autenticação e fluxo de cadastro
│   ├── database/            # funções de dados que chamam a API
│   ├── services/            # cliente HTTP (api.ts), exportação e notificações
│   ├── theme/               # tokens visuais e cores
│   └── utils/               # utilitários
├── android/                 # projeto Android
├── assets/                  # imagens e ícones
├── app.json                 # configuração do Expo
├── package.json             # dependências e scripts
├── tsconfig.json            # configuração do TypeScript
├── README.md                # documentação do projeto
└── patches/                # correções aplicadas via patch-package
```

## Pré-requisitos

Antes de rodar o projeto, certifique-se de ter instalado:

- Node.js
- npm ou yarn
- Expo CLI
- Android Studio (para Android) ou Xcode (para iOS)

## Como rodar localmente

1. Clone o repositório:

```bash
git clone <url-do-repositorio>
cd Glyko
```

2. Instale as dependências:

```bash
npm install
```

3. Configure e rode o backend (veja a seção [Backend](#backend)).

4. Configure a URL da API do app. Copie `.env.example` para `.env` na raiz e ajuste:

```env
EXPO_PUBLIC_API_URL=http://192.168.0.10:3000
```

> Use o IP do computador na rede local (celular físico) ou `http://10.0.2.2:3000` (emulador Android). Em produção a URL precisa ser `https://`. **Nunca** coloque credenciais do banco no app: variáveis `EXPO_PUBLIC_*` são incluídas no APK.

5. Inicie o app:

```bash
npm start
```

6. Para rodar no Android:

```bash
npm run android
```

> O app depende do backend. A versão web (`npm run web`) não é suportada nesta versão, pois o backend ainda não configura CORS.

## Backend

O app não acessa o banco diretamente. Todo o acesso ao Turso passa pela API da pasta `backend/` (Hono + TypeScript), e o token do Turso existe **somente** nas variáveis de ambiente do backend.

### Rodar em desenvolvimento (backend e app juntos)

Requer Node.js 20.6 ou superior.

1. Em um terminal, prepare e inicie o backend:

```bash
cd backend
npm install
cp .env.example .env   # preencha TURSO_URL e TURSO_AUTH_TOKEN
npm run dev
```

O servidor sobe em `http://localhost:3000` (confira em `http://localhost:3000/saude`).

2. Em outro terminal, na raiz do projeto, inicie o app (passos 4 a 6 acima) com `EXPO_PUBLIC_API_URL` apontando para o backend.

### Scripts do backend

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Inicia com recarregamento automático |
| `npm run build` | Compila para `backend/dist` |
| `npm start` | Executa a versão compilada |
| `npm run typecheck` | Verifica os tipos |
| `npm test` | Roda os testes (Vitest) |

### Endpoints

| Método e rota | Descrição |
| --- | --- |
| `POST /usuarios` | Cadastro |
| `POST /login` | Login |
| `GET` e `PUT /usuarios/me` | Buscar e atualizar o perfil |
| `GET` e `POST /medicoes` | Listar e criar medições |
| `GET`, `PUT` e `DELETE /medicoes/:id` | Buscar, editar e excluir uma medição |
| `POST /medicoes/excluir-lote` | Excluir várias medições (até 100 por chamada) |
| `GET /medicoes/metricas-do-dia` | Métricas do dia |
| `GET /medicoes/grafico?periodo=7\|90\|180` | Dados do gráfico |
| `GET /humores` | Lista de humores |

### ⚠️ Identificação do usuário provisória

Nesta versão, o app informa o usuário pelo header `X-User-Id`. Isso é **provisório e inseguro**: quem souber o id de outro usuário consegue acessar os dados dele. Por isso, **não publique o backend com dados reais** antes da próxima etapa (token de sessão). O ponto único de identificação no servidor é `backend/src/identidade.ts` (e `src/services/api.ts` no app), e é só ele que será trocado.

As senhas continuam em SHA-256 sem sal (compatível com os usuários existentes) e trafegam do app ao servidor em texto, por isso o backend publicado precisa usar HTTPS. A migração para hash com sal também fica para a próxima etapa.

### Publicar

`backend/src/app.ts` exporta `criarApp(banco)`, independente de plataforma; `backend/src/index.ts` é a entrada para Node (Render, Railway, etc.). Defina `TURSO_URL` e `TURSO_AUTH_TOKEN` nas variáveis de ambiente da plataforma. Para Vercel ou Cloudflare Workers é preciso criar uma entrada fina que monte o cliente do Turso e chame `criarApp`.

## Observações

Este projeto foi pensado para uso pessoal e de acompanhamento de saúde, com foco em praticidade, autonomia e organização dos registros de glicemia. A interface é voltada para uma experiência simples e acessível, mantendo o usuário informado sobre seu histórico e tendências de saúde.

## Licença

Este projeto não possui uma licença definida no repositório até o momento.
