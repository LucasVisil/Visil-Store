import Fastify, { type FastifyError } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { ZodError } from 'zod';
import { env } from './env.js';
import { ErroHttp } from './lib/erros.js';
import { authPlugin } from './plugins/auth.js';
import { aplicarMensagensPtBr } from './lib/zodPtBr.js';

import { rotasConfig } from './routes/config.js';
import { rotasCategorias } from './routes/categorias.js';
import { rotasProdutos } from './routes/produtos.js';
import { rotasBanners } from './routes/banners.js';
import { rotasDashboard } from './routes/dashboard.js';
import { rotasFrete } from './routes/frete.js';
import { rotasPedidos } from './routes/pedidos.js';
import { rotasPagamentos } from './routes/pagamentos.js';
import { rotasWebhooks } from './routes/webhooks.js';
import { rotasPlanilhaProdutos } from './routes/planilhaProdutos.js';
import { rotasClientes } from './routes/clientes.js';
import { rotasAdminAuth } from './routes/adminAuth.js';
import { rotasUploads } from './routes/uploads.js';

// Faixas de IP privado (RFC 1918) mais o loopback, em qualquer porta. Usado só
// em desenvolvimento: em produção o CORS continua preso à FRONTEND_URL.
const REDE_LOCAL =
  /^http:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d{1,5})?$/;

export async function criarApp() {
  aplicarMensagensPtBr();

  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } }
          : undefined,
    },
    trustProxy: true,
  });

  // CORS restrito ao domínio da loja. Em desenvolvimento liberamos o Vite local.
  const origensPermitidas = [env.FRONTEND_URL];
  if (env.NODE_ENV === 'development') {
    origensPermitidas.push('http://localhost:5173', 'http://127.0.0.1:5173');
  }

  await app.register(cors, {
    origin: (origem, cb) => {
      // Sem cabeçalho Origin não é requisição cross-origin (curl, healthcheck).
      if (!origem) return cb(null, true);
      if (origensPermitidas.includes(origem)) return cb(null, true);
      // Em desenvolvimento vale qualquer máquina da rede local, para abrir a loja
      // no celular sem ter que reconfigurar o CORS a cada IP que o roteador dá.
      if (env.NODE_ENV === 'development' && REDE_LOCAL.test(origem)) return cb(null, true);
      // Sem o cabeçalho de liberação o navegador bloqueia sozinho — mesmo
      // comportamento de antes, sem transformar a recusa em erro 500.
      cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  });

  // Teto global generoso; login e checkout têm limites próprios, bem mais apertados.
  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
    // O webhook do Mercado Pago pode disparar em rajada e não deve ser barrado.
    allowList: (req) => req.url.startsWith('/api/webhooks/'),
  });

  // Só a planilha de produtos sobe arquivo pelo backend; imagem continua indo
  // direto para o Cloudinary, sem passar por aqui.
  await app.register(multipart, { limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

  await app.register(authPlugin);

  app.setErrorHandler((erro: FastifyError, req, reply) => {
    if (erro instanceof ZodError) {
      return reply.status(400).send({
        mensagem: 'Dados inválidos.',
        campos: erro.flatten().fieldErrors,
      });
    }
    if (erro instanceof ErroHttp) {
      return reply.status(erro.statusCode).send({ mensagem: erro.message });
    }
    // Erros do próprio Fastify (validação de rota, 404, rate limit) já trazem statusCode.
    if (erro.statusCode && erro.statusCode < 500) {
      return reply.status(erro.statusCode).send({ mensagem: erro.message });
    }

    req.log.error({ erro }, 'Erro não tratado');
    return reply.status(500).send({ mensagem: 'Erro interno. Tente novamente em instantes.' });
  });

  // Mesmo formato de erro do resto da API, para o frontend ler sempre `mensagem`.
  app.setNotFoundHandler((req, reply) =>
    reply.status(404).send({ mensagem: `Rota ${req.method} ${req.url} não existe.` }),
  );

  app.get('/health', async () => ({ ok: true, ambiente: env.NODE_ENV }));

  await app.register(
    async (api) => {
      await api.register(rotasConfig);
      await api.register(rotasCategorias);
      await api.register(rotasProdutos);
      await api.register(rotasPlanilhaProdutos);
      await api.register(rotasBanners);
      await api.register(rotasDashboard);
      await api.register(rotasFrete);
      await api.register(rotasPedidos);
      await api.register(rotasPagamentos);
      await api.register(rotasWebhooks);
      await api.register(rotasClientes);
      await api.register(rotasAdminAuth);
      await api.register(rotasUploads);
    },
    { prefix: '/api' },
  );

  return app;
}
