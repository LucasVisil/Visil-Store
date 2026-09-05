import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { GRADES, categorias, produtos } from './catalogo.js';
import { publicarImagensCatalogo } from './imagensCatalogo.js';

const prisma = new PrismaClient();

/**
 * Prepara uma instância da loja: configuração, administrador e, por padrão, o
 * catálogo descrito em `prisma/catalogo.ts` com as fotos da pasta `catalogo/`.
 *
 * O script é idempotente — pode rodar quantas vezes for preciso. Produtos são
 * casados pelo slug e variações pelo SKU: nome, preço e fotos são atualizados,
 * mas o estoque de uma variação que já existe nunca é sobrescrito, para não
 * apagar o que a loja já vendeu.
 *
 * Variáveis de ambiente reconhecidas:
 *   NOME_LOJA, ADMIN_NOME, ADMIN_EMAIL, ADMIN_SENHA
 *   SEED_CATALOGO=false  → cria só configuração e admin (instância limpa)
 */
async function main() {
  const nomeLoja = process.env.NOME_LOJA ?? 'Visil Store';
  const adminEmail = (process.env.ADMIN_EMAIL ?? 'admin@loja.com.br').toLowerCase();
  const adminSenha = process.env.ADMIN_SENHA ?? 'trocar-esta-senha';
  const adminNome = process.env.ADMIN_NOME ?? 'Administrador';

  await prisma.lojaConfig.upsert({
    where: { id: 1 },
    update: { nomeLoja },
    create: {
      id: 1,
      nomeLoja,
      corPrimaria: '#111111',
      corSecundaria: '#F5F5F5',
      whatsapp: '5511999999999',
      instagram: 'visil.store',
      politicaTroca:
        'Trocas e devoluções em até 7 dias corridos após o recebimento, com a peça sem uso e com etiqueta. ' +
        'O frete da primeira troca por defeito é por nossa conta.',
    },
  });

  await prisma.admin.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      nome: adminNome,
      email: adminEmail,
      senhaHash: await bcrypt.hash(adminSenha, 10),
    },
  });

  console.info(`Loja "${nomeLoja}" configurada. Admin: ${adminEmail}`);

  // `SEED_DEMO` continua aceito por compatibilidade com o script antigo.
  if (process.env.SEED_CATALOGO === 'false') {
    console.info('SEED_CATALOGO=false: catálogo não foi semeado.');
    return;
  }

  await semearCatalogo();
  await semearBanners();
}

async function semearCatalogo() {
  const idPorCategoria = new Map<string, number>();

  for (const categoria of categorias) {
    const registro = await prisma.categoria.upsert({
      where: { slug: categoria.slug },
      update: { nome: categoria.nome, ordem: categoria.ordem },
      create: categoria,
    });
    idPorCategoria.set(categoria.slug, registro.id);
  }

  const imagensPorSlug = publicarImagensCatalogo(produtos);
  let semFoto = 0;

  for (const item of produtos) {
    const categoriaId = idPorCategoria.get(item.categoria);
    if (!categoriaId) throw new Error(`Categoria "${item.categoria}" não existe no catálogo.`);

    const dadosComuns = {
      nome: item.nome,
      descricao: item.descricao,
      preco: item.preco,
      precoPromocional: item.precoPromocional ?? null,
      categoriaId,
      ativo: true,
      destaque: item.destaque ?? false,
      pesoGramas: item.pesoGramas,
      alturaCm: item.alturaCm,
      larguraCm: item.larguraCm,
      comprimentoCm: item.comprimentoCm,
    };

    const produto = await prisma.produto.upsert({
      where: { slug: item.slug },
      update: dadosComuns,
      create: { slug: item.slug, ...dadosComuns },
    });

    // As fotos são recriadas a cada execução: o arquivo é a fonte de verdade.
    const urls = imagensPorSlug.get(item.slug) ?? [];
    if (urls.length === 0) semFoto += 1;

    await prisma.imagemProduto.deleteMany({ where: { produtoId: produto.id } });
    if (urls.length) {
      await prisma.imagemProduto.createMany({
        data: urls.map((url, ordem) => ({ produtoId: produto.id, url, ordem })),
      });
    }

    for (const { tamanho, estoque } of GRADES[item.grade]) {
      const sku = `${item.sku}-${tamanho}`;
      await prisma.variacaoProduto.upsert({
        where: { sku },
        // Estoque fica de fora do update de propósito: quem manda nele é o painel.
        update: { produtoId: produto.id, tamanho, cor: item.cor, corHex: item.corHex, ativo: true },
        create: {
          produtoId: produto.id,
          tamanho,
          cor: item.cor,
          corHex: item.corHex,
          sku,
          estoque,
          estoqueMinimo: 2,
        },
      });
    }
  }

  const totalVariacoes = await prisma.variacaoProduto.count();
  console.info(
    `Catálogo semeado: ${categorias.length} categorias, ${produtos.length} produtos, ${totalVariacoes} variações.`,
  );
  if (semFoto > 0) {
    console.warn(
      `${semFoto} produto(s) ficaram sem foto — confira se a pasta "catalogo/" está na raiz do projeto.`,
    );
  }
}

const BANNERS = [
  { id: 1, imagemUrl: '/banners/nova-colecao.svg', linkUrl: '/categoria/camisetas', ordem: 1 },
  { id: 2, imagemUrl: '/banners/jeans-premium.svg', linkUrl: '/categoria/calcas', ordem: 2 },
  { id: 3, imagemUrl: '/banners/frete-e-desconto.svg', linkUrl: '/categoria/bermudas', ordem: 3 },
];

async function semearBanners() {
  for (const banner of BANNERS) {
    await prisma.banner.upsert({
      where: { id: banner.id },
      update: banner,
      create: { ...banner, ativo: true },
    });
  }
  console.info(`${BANNERS.length} banners publicados na home.`);
}

main()
  .catch((erro) => {
    console.error(erro);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
