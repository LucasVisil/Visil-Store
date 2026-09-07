import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { naoEncontrado, requisicaoInvalida } from '../lib/erros.js';
import { gerarSlug } from '../lib/slug.js';
import { paraNumero } from '../lib/dinheiro.js';
import { disponivelPorVariacao } from '../services/estoque.js';
import { removerImagem } from '../services/cloudinary.js';
import { urlImagem } from '../lib/urlImagem.js';
import { booleanoOpcionalDaQuery } from '../lib/zodQuery.js';

const filtros = z.object({
  categoria: z.string().optional(),
  busca: z.string().optional(),
  destaque: booleanoOpcionalDaQuery,
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(60).default(24),
});

const variacaoEntrada = z.object({
  id: z.number().int().optional(),
  tamanho: z.string().min(1).max(20),
  cor: z.string().min(1).max(40),
  corHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullable()
    .optional(),
  sku: z.string().min(1).max(60),
  estoque: z.coerce.number().int().min(0).default(0),
  estoqueMinimo: z.coerce.number().int().min(0).default(2),
  ativo: z.boolean().default(true),
});

const imagemEntrada = z.object({
  id: z.number().int().optional(),
  url: urlImagem,
  publicId: z.string().nullable().optional(),
  ordem: z.coerce.number().int().min(0).default(0),
});

const corpoProduto = z.object({
  nome: z.string().min(1).max(160),
  slug: z.string().max(80).optional(),
  descricao: z.string().nullable().optional(),
  preco: z.coerce.number().positive(),
  precoPromocional: z.coerce.number().positive().nullable().optional(),
  categoriaId: z.coerce.number().int(),
  ativo: z.boolean().default(true),
  destaque: z.boolean().default(false),
  pesoGramas: z.coerce.number().int().min(1).default(300),
  alturaCm: z.coerce.number().int().min(1).default(4),
  larguraCm: z.coerce.number().int().min(1).default(20),
  comprimentoCm: z.coerce.number().int().min(1).default(25),
  imagens: z.array(imagemEntrada).default([]),
  variacoes: z.array(variacaoEntrada).min(1, 'Cadastre ao menos uma variação.'),
});

function precoVigente(produto: { preco: unknown; precoPromocional: unknown }) {
  const promocional = paraNumero(produto.precoPromocional as never);
  return promocional > 0 ? promocional : paraNumero(produto.preco as never);
}

export async function rotasProdutos(app: FastifyInstance) {
  // Vitrine pública: só produtos ativos, com estoque já descontado das reservas em aberto.
  app.get('/produtos', async (req) => {
    const { categoria, busca, destaque, pagina, porPagina } = filtros.parse(req.query);

    const where = {
      ativo: true,
      ...(categoria ? { categoria: { slug: categoria } } : {}),
      ...(destaque ? { destaque: true } : {}),
      ...(busca
        ? {
            OR: [
              { nome: { contains: busca } },
              { descricao: { contains: busca } },
            ],
          }
        : {}),
    };

    const [total, produtos] = await Promise.all([
      prisma.produto.count({ where }),
      prisma.produto.findMany({
        where,
        orderBy: [{ destaque: 'desc' }, { criadoEm: 'desc' }],
        skip: (pagina - 1) * porPagina,
        take: porPagina,
        include: {
          categoria: { select: { nome: true, slug: true } },
          imagens: { orderBy: { ordem: 'asc' }, take: 2 },
          variacoes: { where: { ativo: true }, select: { id: true, estoque: true } },
        },
      }),
    ]);

    const disponivel = await disponivelPorVariacao(produtos.flatMap((p) => p.variacoes));

    return {
      pagina,
      porPagina,
      total,
      totalPaginas: Math.ceil(total / porPagina),
      itens: produtos.map((p) => ({
        id: p.id,
        nome: p.nome,
        slug: p.slug,
        preco: paraNumero(p.preco),
        precoPromocional: p.precoPromocional ? paraNumero(p.precoPromocional) : null,
        categoria: p.categoria,
        imagens: p.imagens.map((i) => i.url),
        emEstoque: p.variacoes.some((v) => (disponivel.get(v.id) ?? 0) > 0),
      })),
    };
  });

  // Aceita id numérico ou slug, para a URL do produto ficar legível.
  app.get('/produtos/:idOuSlug', async (req) => {
    const { idOuSlug } = z.object({ idOuSlug: z.string() }).parse(req.params);
    const id = Number(idOuSlug);

    const produto = await prisma.produto.findFirst({
      where: Number.isInteger(id) ? { id } : { slug: idOuSlug },
      include: {
        categoria: { select: { id: true, nome: true, slug: true } },
        imagens: { orderBy: { ordem: 'asc' } },
        variacoes: { where: { ativo: true }, orderBy: [{ cor: 'asc' }, { tamanho: 'asc' }] },
      },
    });

    if (!produto || !produto.ativo) throw naoEncontrado('Produto');

    const disponivel = await disponivelPorVariacao(produto.variacoes);

    return {
      id: produto.id,
      nome: produto.nome,
      slug: produto.slug,
      descricao: produto.descricao,
      preco: paraNumero(produto.preco),
      precoPromocional: produto.precoPromocional ? paraNumero(produto.precoPromocional) : null,
      categoria: produto.categoria,
      imagens: produto.imagens.map((i) => ({ id: i.id, url: i.url })),
      variacoes: produto.variacoes.map((v) => ({
        id: v.id,
        tamanho: v.tamanho,
        cor: v.cor,
        corHex: v.corHex,
        sku: v.sku,
        disponivel: disponivel.get(v.id) ?? 0,
      })),
    };
  });

  // ---------- Administração ----------

  app.get('/admin/produtos', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { busca, pagina, porPagina } = filtros.parse(req.query);

    const where = busca ? { nome: { contains: busca } } : {};

    const [total, produtos] = await Promise.all([
      prisma.produto.count({ where }),
      prisma.produto.findMany({
        where,
        orderBy: { criadoEm: 'desc' },
        skip: (pagina - 1) * porPagina,
        take: porPagina,
        include: {
          categoria: { select: { nome: true } },
          imagens: { orderBy: { ordem: 'asc' }, take: 1 },
          variacoes: { select: { estoque: true } },
        },
      }),
    ]);

    return {
      pagina,
      total,
      totalPaginas: Math.ceil(total / porPagina),
      itens: produtos.map((p) => ({
        id: p.id,
        nome: p.nome,
        ativo: p.ativo,
        destaque: p.destaque,
        preco: precoVigente(p),
        categoria: p.categoria.nome,
        imagem: p.imagens[0]?.url ?? null,
        estoqueTotal: p.variacoes.reduce((soma, v) => soma + v.estoque, 0),
        totalVariacoes: p.variacoes.length,
      })),
    };
  });

  app.get('/admin/produtos/:id', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);

    const produto = await prisma.produto.findUnique({
      where: { id },
      include: {
        imagens: { orderBy: { ordem: 'asc' } },
        variacoes: { orderBy: [{ cor: 'asc' }, { tamanho: 'asc' }] },
      },
    });
    if (!produto) throw naoEncontrado('Produto');

    return {
      ...produto,
      preco: paraNumero(produto.preco),
      precoPromocional: produto.precoPromocional ? paraNumero(produto.precoPromocional) : null,
    };
  });

  app.post('/admin/produtos', { onRequest: [app.exigirAdmin] }, async (req, reply) => {
    const dados = corpoProduto.parse(req.body);
    const slug = await slugLivre(gerarSlug(dados.slug ?? dados.nome));

    const categoria = await prisma.categoria.findUnique({ where: { id: dados.categoriaId } });
    if (!categoria) throw requisicaoInvalida('Categoria informada não existe.');

    const produto = await prisma.produto.create({
      data: {
        nome: dados.nome,
        slug,
        descricao: dados.descricao ?? null,
        preco: dados.preco,
        precoPromocional: dados.precoPromocional ?? null,
        categoriaId: dados.categoriaId,
        ativo: dados.ativo,
        destaque: dados.destaque,
        pesoGramas: dados.pesoGramas,
        alturaCm: dados.alturaCm,
        larguraCm: dados.larguraCm,
        comprimentoCm: dados.comprimentoCm,
        imagens: {
          create: dados.imagens.map((img, indice) => ({
            url: img.url,
            publicId: img.publicId ?? null,
            ordem: img.ordem ?? indice,
          })),
        },
        variacoes: { create: dados.variacoes.map(({ id: _ignorado, ...v }) => v) },
      },
      include: { imagens: true, variacoes: true },
    });

    return reply.status(201).send(produto);
  });

  app.put('/admin/produtos/:id', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);
    const dados = corpoProduto.parse(req.body);

    const atual = await prisma.produto.findUnique({
      where: { id },
      include: { imagens: true, variacoes: true },
    });
    if (!atual) throw naoEncontrado('Produto');

    const slug =
      dados.slug || dados.nome !== atual.nome
        ? await slugLivre(gerarSlug(dados.slug ?? dados.nome), id)
        : atual.slug;

    const idsImagensMantidas = dados.imagens.filter((i) => i.id).map((i) => i.id!);
    const imagensRemovidas = atual.imagens.filter((i) => !idsImagensMantidas.includes(i.id));

    // Variações com histórico de venda não podem ser apagadas; são desativadas.
    const idsVariacoesMantidas = dados.variacoes.filter((v) => v.id).map((v) => v.id!);
    const variacoesForaDaLista = atual.variacoes.filter(
      (v) => !idsVariacoesMantidas.includes(v.id),
    );
    const idsComVenda = new Set(
      (
        await prisma.itemPedido.findMany({
          where: { variacaoProdutoId: { in: variacoesForaDaLista.map((v) => v.id) } },
          select: { variacaoProdutoId: true },
          distinct: ['variacaoProdutoId'],
        })
      ).map((i) => i.variacaoProdutoId),
    );

    await prisma.$transaction(async (tx) => {
      await tx.produto.update({
        where: { id },
        data: {
          nome: dados.nome,
          slug,
          descricao: dados.descricao ?? null,
          preco: dados.preco,
          precoPromocional: dados.precoPromocional ?? null,
          categoriaId: dados.categoriaId,
          ativo: dados.ativo,
          destaque: dados.destaque,
          pesoGramas: dados.pesoGramas,
          alturaCm: dados.alturaCm,
          larguraCm: dados.larguraCm,
          comprimentoCm: dados.comprimentoCm,
        },
      });

      await tx.imagemProduto.deleteMany({
        where: { id: { in: imagensRemovidas.map((i) => i.id) } },
      });

      for (const [indice, img] of dados.imagens.entries()) {
        if (img.id) {
          await tx.imagemProduto.update({
            where: { id: img.id },
            data: { url: img.url, ordem: img.ordem ?? indice },
          });
        } else {
          await tx.imagemProduto.create({
            data: {
              produtoId: id,
              url: img.url,
              publicId: img.publicId ?? null,
              ordem: img.ordem ?? indice,
            },
          });
        }
      }

      for (const variacao of variacoesForaDaLista) {
        if (idsComVenda.has(variacao.id)) {
          await tx.variacaoProduto.update({
            where: { id: variacao.id },
            data: { ativo: false, estoque: 0 },
          });
        } else {
          await tx.variacaoProduto.delete({ where: { id: variacao.id } });
        }
      }

      for (const { id: idVariacao, ...v } of dados.variacoes) {
        if (idVariacao) {
          await tx.variacaoProduto.update({ where: { id: idVariacao }, data: v });
        } else {
          await tx.variacaoProduto.create({ data: { ...v, produtoId: id } });
        }
      }
    });

    // O arquivo no Cloudinary só sai depois que o banco confirmou a remoção.
    for (const imagem of imagensRemovidas) {
      if (imagem.publicId) await removerImagem(imagem.publicId);
    }

    return prisma.produto.findUnique({
      where: { id },
      include: { imagens: { orderBy: { ordem: 'asc' } }, variacoes: true },
    });
  });

  // Reordenação das fotos (arrastar e soltar no painel).
  app.put('/admin/produtos/:id/imagens/ordem', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);
    const { ordem } = z
      .object({ ordem: z.array(z.number().int()).min(1) })
      .parse(req.body);

    const imagens = await prisma.imagemProduto.findMany({ where: { produtoId: id } });
    const idsValidos = new Set(imagens.map((i) => i.id));

    if (ordem.length !== imagens.length || ordem.some((idImagem) => !idsValidos.has(idImagem))) {
      throw requisicaoInvalida('A lista de ordenação deve conter exatamente as imagens do produto.');
    }

    await prisma.$transaction(
      ordem.map((idImagem, indice) =>
        prisma.imagemProduto.update({ where: { id: idImagem }, data: { ordem: indice } }),
      ),
    );

    return { ok: true };
  });

  app.delete('/admin/produtos/:id', { onRequest: [app.exigirAdmin] }, async (req, reply) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);

    const produto = await prisma.produto.findUnique({
      where: { id },
      include: { imagens: true, variacoes: { select: { id: true } } },
    });
    if (!produto) throw naoEncontrado('Produto');

    const vendas = await prisma.itemPedido.count({
      where: { variacaoProdutoId: { in: produto.variacoes.map((v) => v.id) } },
    });

    // Excluir um produto já vendido quebraria o histórico dos pedidos: desativamos.
    if (vendas > 0) {
      await prisma.produto.update({ where: { id }, data: { ativo: false } });
      return reply.send({
        ok: true,
        desativado: true,
        mensagem: 'Produto já vendido: foi desativado em vez de excluído, para preservar o histórico.',
      });
    }

    await prisma.produto.delete({ where: { id } });
    for (const imagem of produto.imagens) {
      if (imagem.publicId) await removerImagem(imagem.publicId);
    }

    return reply.status(204).send();
  });
}

/** Garante slug único acrescentando um sufixo numérico quando necessário. */
async function slugLivre(base: string, idIgnorado?: number): Promise<string> {
  let candidato = base || 'produto';
  let sufixo = 2;

  for (;;) {
    const existente = await prisma.produto.findUnique({ where: { slug: candidato } });
    if (!existente || existente.id === idIgnorado) return candidato;
    candidato = `${base}-${sufixo++}`;
  }
}
