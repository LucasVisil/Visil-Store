import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import fp from 'fastify-plugin';
import { env } from '../env.js';

export type PapelUsuario = 'admin' | 'cliente';

export interface PayloadToken {
  sub: number;
  papel: PapelUsuario;
  nome: string;
}

declare module 'fastify' {
  interface FastifyInstance {
    exigirAdmin: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    exigirCliente: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    /** Access token curto (30 min) + refresh token longo (7 dias). */
    emitirTokens: (payload: PayloadToken) => { token: string; refreshToken: string };
    lerRefresh: (refreshToken: string) => PayloadToken;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: PayloadToken;
    user: PayloadToken;
  }
}

async function plugin(app: FastifyInstance) {
  // Access token: assinado com JWT_SECRET, expira rapido.
  await app.register(fastifyJwt, {
    secret: env.JWT_SECRET,
    sign: { expiresIn: '30m' },
  });

  // Refresh token: segredo separado, para que vazar um não comprometa o outro.
  await app.register(fastifyJwt, {
    secret: env.JWT_REFRESH_SECRET,
    namespace: 'refresh',
    sign: { expiresIn: '7d' },
  });

  const exigirPapel = (papel: PapelUsuario) => async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      return reply.status(401).send({ mensagem: 'Sessao expirada ou token invalido.' });
    }
    if (req.user.papel !== papel) {
      return reply.status(403).send({ mensagem: 'Acesso negado.' });
    }
  };

  app.decorate('exigirAdmin', exigirPapel('admin'));
  app.decorate('exigirCliente', exigirPapel('cliente'));

  app.decorate('emitirTokens', (payload: PayloadToken) => ({
    token: app.jwt.sign(payload),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    refreshToken: (app.jwt as any).refresh.sign(payload) as string,
  }));

  app.decorate('lerRefresh', (refreshToken: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (app.jwt as any).refresh.verify(refreshToken) as PayloadToken;
  });
}

export const authPlugin = fp(plugin, { name: 'auth' });
