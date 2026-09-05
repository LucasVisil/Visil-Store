import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),

  MP_ACCESS_TOKEN: z.string().default(''),
  MP_PUBLIC_KEY: z.string().default(''),
  MP_WEBHOOK_SECRET: z.string().default(''),

  MELHOR_ENVIO_TOKEN: z.string().default(''),
  MELHOR_ENVIO_AMBIENTE: z.enum(['sandbox', 'producao']).default('sandbox'),
  MELHOR_ENVIO_CEP_ORIGEM: z.string().default('01001000'),
  MELHOR_ENVIO_USER_AGENT: z.string().default('Loja Visil (contato@visil.com.br)'),

  CLOUDINARY_URL: z.string().default(''),

  EMAIL_API_KEY: z.string().default(''),
  EMAIL_REMETENTE: z.string().default('pedidos@localhost'),

  FRONTEND_URL: z.string().default('http://localhost:5173'),
  // URL pública desta API, exigida pelo webhook do Mercado Pago (use um túnel em dev).
  API_PUBLIC_URL: z.string().default(''),
  PORT: z.coerce.number().default(3333),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

// O SDK do Cloudinary lê CLOUDINARY_URL sozinho, já no import, e lança se o valor
// estiver malformado — derrubando a loja inteira por causa de um typo numa variável
// de ambiente. Neutralizamos antes disso: sem upload é ruim, fora do ar é pior.
const urlCloudinary = process.env.CLOUDINARY_URL;
if (urlCloudinary && !urlCloudinary.startsWith('cloudinary://')) {
  console.warn(
    'CLOUDINARY_URL ignorada: o valor precisa começar com "cloudinary://". ' +
      'A loja sobe normalmente, mas o envio de imagens fica indisponível.',
  );
  delete process.env.CLOUDINARY_URL;
}

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Variáveis de ambiente inválidas:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

/** Minutos que uma reserva de estoque sobrevive sem pagamento confirmado. */
export const MINUTOS_RESERVA = 15;
