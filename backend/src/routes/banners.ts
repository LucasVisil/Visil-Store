import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { naoEncontrado } from '../lib/erros.js';
import { urlImagem } from '../lib/urlImagem.js';

const corpoBanner = z.object({
  imagemUrl: urlImagem,
  linkUrl: z.string().nullable().optional(),
  ordem: z.coerce.number().int().min(0).default(0),
  ativo: z.boolean().default(true),
});

export async function rotasBanners(app: FastifyInstance) {
  app.get('/banners', async () =>
    prisma.banner.findMany({
      where: { ativo: true },
      orderBy: { ordem: 'asc' },
      select: { id: true, imagemUrl: true, linkUrl: true },
    }),
  );

  app.get('/admin/banners', { onRequest: [app.exigirAdmin] }, async () =>
    prisma.banner.findMany({ orderBy: { ordem: 'asc' } }),
  );

  app.post('/admin/banners', { onRequest: [app.exigirAdmin] }, async (req, reply) => {
    const dados = corpoBanner.parse(req.body);
    const banner = await prisma.banner.create({ data: dados });
    return reply.status(201).send(banner);
  });

  app.put('/admin/banners/:id', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);
    const dados = corpoBanner.partial().parse(req.body);

    const banner = await prisma.banner.findUnique({ where: { id } });
    if (!banner) throw naoEncontrado('Banner');

    return prisma.banner.update({ where: { id }, data: dados });
  });

  app.delete('/admin/banners/:id', { onRequest: [app.exigirAdmin] }, async (req, reply) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);

    const banner = await prisma.banner.findUnique({ where: { id } });
    if (!banner) throw naoEncontrado('Banner');

    await prisma.banner.delete({ where: { id } });
    return reply.status(204).send();
  });
}
