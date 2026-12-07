import { z } from 'zod';

export const TIPOS_DE_DIABETES = ['tipo1', 'tipo2', 'gestacional', 'outro'] as const;

export const CONTEXTOS_DA_MEDICAO = [
  'fasting',
  'before_meal',
  'after_meal',
  'snack',
  'before_bed',
  'after_exercise',
] as const;

export const GLICEMIA_MINIMA = 20;
export const GLICEMIA_MAXIMA = 600;

const UM_DIA_EM_MS = 24 * 60 * 60 * 1000;
const PRIMEIRO_ANO_ACEITO = new Date('1900-01-01T00:00:00.000Z').getTime();
const PRIMEIRO_ANO_DE_MEDICAO = new Date('2000-01-01T00:00:00.000Z').getTime();

const textoObrigatorio = (maximo: number) =>
  z.string().trim().min(1, 'Campo obrigatório.').max(maximo, `Use no máximo ${maximo} caracteres.`);

const email = z.string().trim().email('E-mail inválido.').max(254, 'E-mail muito longo.');

// Data ISO 8601 (o app envia `toISOString()`), que não pode ser futura nem anterior a 1900.
const dataDeNascimento = z
  .string()
  .datetime({ offset: true, message: 'Data inválida.' })
  .refine((valor) => {
    const tempo = new Date(valor).getTime();
    return tempo >= PRIMEIRO_ANO_ACEITO && tempo <= Date.now() + UM_DIA_EM_MS;
  }, 'Data de nascimento fora do intervalo permitido.');

// Data ISO 8601 da medição: aceita até 1 dia no futuro por causa de fuso horário.
const dataDaMedicao = z
  .string()
  .datetime({ offset: true, message: 'Data inválida.' })
  .refine((valor) => {
    const tempo = new Date(valor).getTime();
    return tempo >= PRIMEIRO_ANO_DE_MEDICAO && tempo <= Date.now() + UM_DIA_EM_MS;
  }, 'Data da medição fora do intervalo permitido.');

const tipoDeDiabetes = z.enum(TIPOS_DE_DIABETES, {
  errorMap: () => ({ message: 'Tipo de diabetes inválido.' }),
});

const dadosDoPerfil = {
  first_name: textoObrigatorio(60),
  last_name: textoObrigatorio(60),
  email,
  birth_date: dataDeNascimento,
  diabetes_type: tipoDeDiabetes,
  notifications_enabled: z.boolean().optional(),
};

export const cadastroSchema = z.object({
  ...dadosDoPerfil,
  password: z.string().min(6, 'A senha precisa ter pelo menos 6 caracteres.').max(128, 'Senha muito longa.'),
});

export const atualizacaoDeUsuarioSchema = z.object(dadosDoPerfil);

export const loginSchema = z.object({
  email: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
});

export const medicaoSchema = z.object({
  glucose_level: z
    .number({ invalid_type_error: 'Glicemia inválida.' })
    .int('A glicemia deve ser um número inteiro.')
    .min(GLICEMIA_MINIMA, `A glicemia deve ser de pelo menos ${GLICEMIA_MINIMA} mg/dL.`)
    .max(GLICEMIA_MAXIMA, `A glicemia deve ser de no máximo ${GLICEMIA_MAXIMA} mg/dL.`),
  measurement_context: z.enum(CONTEXTOS_DA_MEDICAO, {
    errorMap: () => ({ message: 'Contexto da medição inválido.' }),
  }),
  measured_at: dataDaMedicao,
  mood_id: z.number().int().positive().nullish(),
  notes: z.string().trim().max(1000, 'Use no máximo 1000 caracteres.').nullish(),
});

export const idSchema = z.coerce.number().int().positive();

export const exclusaoEmLoteSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(100),
});

export const periodoDoGraficoSchema = z.enum(['7', '90', '180']).transform(Number);
