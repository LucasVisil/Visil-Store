import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { conferirSenha } from '../lib/hash.js';
import { naoAutorizado } from '../lib/erros.js';

const corpoLogin = z.object({
  email: z.string().email(),
  senha: z.string().min(6),
});

export async function rotasAdminAuth(app: FastifyInstance) {
  app.post(
    '/admin/login',
    // Limite apertado: rota de login é alvo natural de força bruta.
    { config: { rateLimit: { max: 5, timeWindow: '5 minutes' } } },
    async (req) => {
      const { email, senha } = corpoLogin.parse(req.body);

      const admin = await prisma.admin.findUnique({ where: { email: email.toLowerCase() } });
      // Mesma mensagem para e-mail inexistente e senha errada.
      if (!admin || !(await conferirSenha(senha, admin.senhaHash))) {
        throw naoAutorizado('E-mail ou senha incorretos.');
      }

      const tokens = app.emitirTokens({ sub: admin.id, papel: 'admin', nome: admin.nome });

      return { ...tokens, admin: { id: admin.id, nome: admin.nome, email: admin.email } };
    },
  );

  app.post('/admin/refresh', async (req) => {
    const { refreshToken } = z.object({ refreshToken: z.string().min(10) }).parse(req.body);

    let payload;
    try {
      payload = app.lerRefresh(refreshToken);
    } catch {
      throw naoAutorizado('Sessão expirada. Entre novamente.');
    }
    if (payload.papel !== 'admin') throw naoAutorizado();

    const admin = await prisma.admin.findUnique({ where: { id: payload.sub } });
    if (!admin) throw naoAutorizado();

    return app.emitirTokens({ sub: admin.id, papel: 'admin', nome: admin.nome });
  });

  app.get('/admin/me', { onRequest: [app.exigirAdmin] }, async (req) => {
    const admin = await prisma.admin.findUnique({
      where: { id: req.user.sub },
      select: { id: true, nome: true, email: true },
    });
    if (!admin) throw naoAutorizado();
    return admin;
  });
}
