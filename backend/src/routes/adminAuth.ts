import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { conferirSenha, gerarHash } from '../lib/hash.js';
import { naoAutorizado, requisicaoInvalida } from '../lib/erros.js';

const corpoLogin = z.object({
  email: z.string().email(),
  senha: z.string().min(6),
});

const corpoTrocaSenha = z.object({
  senhaAtual: z.string().min(1, 'Informe a senha atual.'),
  senhaNova: z.string().min(8, 'A nova senha precisa de pelo menos 8 caracteres.'),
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

  /**
   * Troca de senha do próprio administrador logado.
   *
   * Pede a senha atual de propósito: só o token não basta, senão um painel deixado
   * aberto numa máquina emprestada trocaria a senha e tomaria a loja. O limite é
   * apertado porque a rota também serve para adivinhar a senha atual.
   */
  app.put(
    '/admin/senha',
    { onRequest: [app.exigirAdmin], config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (req) => {
      const { senhaAtual, senhaNova } = corpoTrocaSenha.parse(req.body);

      const admin = await prisma.admin.findUnique({ where: { id: req.user.sub } });
      if (!admin) throw naoAutorizado();

      if (!(await conferirSenha(senhaAtual, admin.senhaHash))) {
        throw naoAutorizado('Senha atual incorreta.');
      }
      if (senhaAtual === senhaNova) {
        throw requisicaoInvalida('A nova senha precisa ser diferente da atual.');
      }

      await prisma.admin.update({
        where: { id: admin.id },
        data: { senhaHash: await gerarHash(senhaNova) },
      });

      // A sessão atual continua valendo: os tokens já emitidos não carregam a senha.
      return { ok: true };
    },
  );

  app.get('/admin/me', { onRequest: [app.exigirAdmin] }, async (req) => {
    const admin = await prisma.admin.findUnique({
      where: { id: req.user.sub },
      select: { id: true, nome: true, email: true },
    });
    if (!admin) throw naoAutorizado();
    return admin;
  });
}
