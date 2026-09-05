import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { naoEncontrado, requisicaoInvalida } from '../lib/erros.js';
import { gerarSlug } from '../lib/slug.js';

const corpoCategoria = z.object({
  nome: z.string().min(1).max(80),
  slug: z.string().min(1).max(80).optional(),
  ordem: z.coerce.number().int().min(0).default(0),
  ativa: z.boolean().default(true),
});

export async function rotasCategorias(app: FastifyInstance) {
  app.get('/categorias', async () => {
    const categorias = await prisma.categoria.findMany({
      where: { ativa: true },
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
      select: {
        id: true,
        nome: true,
        slug: true,
        _count: { select: { produtos: { where: { ativo: true } } } },
      },
    });

    return categorias.map((c) => ({
      id: c.id,
      nome: c.nome,
      slug: c.slug,
      totalProdutos: c._count.produtos,
    }));
  });

  app.get('/admin/categorias', { onRequest: [app.exigirAdmin] }, async () =>
    prisma.categoria.findMany({
      orderBy: [{ ordem: 'asc' }, { nome: 'asc' }],
      include: { _count: { select: { produtos: true } } },
    }),
  );

  app.post('/admin/categorias', { onRequest: [app.exigirAdmin] }, async (req, reply) => {
    const dados = corpoCategoria.parse(req.body);
    const slug = gerarSlug(dados.slug ?? dados.nome);

    const jaExiste = await prisma.categoria.findUnique({ where: { slug } });
    if (jaExiste) throw requisicaoInvalida('Já existe uma categoria com este endereço (slug).');

    const categoria = await prisma.categoria.create({ data: { ...dados, slug } });
    return reply.status(201).send(categoria);
  });

  app.put('/admin/categorias/:id', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);
    const dados = corpoCategoria.partial().parse(req.body);

    const categoria = await prisma.categoria.findUnique({ where: { id } });
    if (!categoria) throw naoEncontrado('Categoria');

    const slug = dados.slug ?? dados.nome ? gerarSlug(dados.slug ?? dados.nome!) : undefined;
    if (slug && slug !== categoria.slug) {
      const conflito = await prisma.categoria.findUnique({ where: { slug } });
      if (conflito) throw requisicaoInvalida('Já existe uma categoria com este endereço (slug).');
    }

    return prisma.categoria.update({ where: { id }, data: { ...dados, slug } });
  });

  app.delete('/admin/categorias/:id', { onRequest: [app.exigirAdmin] }, async (req, reply) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);

    const categoria = await prisma.categoria.findUnique({
      where: { id },
      include: { _count: { select: { produtos: true } } },
    });
    if (!categoria) throw naoEncontrado('Categoria');

    // Produtos referenciam a categoria; remover deixaria pedidos históricos sem contexto.
    if (categoria._count.produtos > 0) {
      throw requisicaoInvalida(
        `Esta categoria tem ${categoria._count.produtos} produto(s). Mova-os antes de excluir, ou apenas desative a categoria.`,
      );
    }

    await prisma.categoria.delete({ where: { id } });
    return reply.status(204).send();
  });
}
