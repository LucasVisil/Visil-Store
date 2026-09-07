import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requisicaoInvalida } from '../lib/erros.js';
import { paraNumero } from '../lib/dinheiro.js';
import { booleanoDaQuery } from '../lib/zodQuery.js';
import { gerarPlanilha, lerPlanilha } from '../services/planilhaProdutos.js';
import { aplicarPlanilha } from '../services/importacaoProdutos.js';

/** Teto de linhas por arquivo: acima disso a transação fica longa demais. */
const MAXIMO_LINHAS = 5000;

export async function rotasPlanilhaProdutos(app: FastifyInstance) {
  /**
   * Baixa o catálogo inteiro como .xlsx — inclusive produtos desativados, que é
   * justamente o que o lojista costuma querer revisar em massa.
   */
  app.get('/admin/produtos/planilha', { onRequest: [app.exigirAdmin] }, async (req, reply) => {
    const produtos = await prisma.produto.findMany({
      orderBy: [{ categoriaId: 'asc' }, { nome: 'asc' }],
      include: {
        categoria: { select: { slug: true } },
        variacoes: { orderBy: [{ cor: 'asc' }, { tamanho: 'asc' }] },
      },
    });

    const arquivo = await gerarPlanilha(
      produtos.map((p) => ({
        slug: p.slug,
        nome: p.nome,
        categoriaSlug: p.categoria.slug,
        preco: paraNumero(p.preco),
        precoPromocional: p.precoPromocional === null ? null : paraNumero(p.precoPromocional),
        descricao: p.descricao,
        ativo: p.ativo,
        destaque: p.destaque,
        pesoGramas: p.pesoGramas,
        alturaCm: p.alturaCm,
        larguraCm: p.larguraCm,
        comprimentoCm: p.comprimentoCm,
        variacoes: p.variacoes.map((v) => ({
          sku: v.sku,
          tamanho: v.tamanho,
          cor: v.cor,
          corHex: v.corHex,
          estoque: v.estoque,
          estoqueMinimo: v.estoqueMinimo,
          ativo: v.ativo,
        })),
      })),
    );

    const data = new Date().toISOString().slice(0, 10);

    return reply
      .header(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      )
      .header('Content-Disposition', `attachment; filename="produtos-${data}.xlsx"`)
      .send(arquivo);
  });

  /**
   * Sobe a planilha editada.
   *
   * Sem `confirmar=true` o resultado é uma simulação: a importação roda inteira,
   * mede tudo e desfaz. É o passo que deixa o lojista ver quantos produtos serão
   * criados antes de criar cadastro repetido sem querer.
   */
  app.post(
    '/admin/produtos/planilha',
    {
      onRequest: [app.exigirAdmin],
      config: { rateLimit: { max: 20, timeWindow: '5 minutes' } },
    },
    async (req) => {
      const { confirmar } = z.object({ confirmar: booleanoDaQuery }).parse(req.query);

      const enviado = await req.file();
      if (!enviado) throw requisicaoInvalida('Envie o arquivo .xlsx no campo "arquivo".');

      const conteudo = await enviado.toBuffer();
      if (enviado.file.truncated) {
        throw requisicaoInvalida('Arquivo grande demais. O limite é 10 MB.');
      }
      if (conteudo.length === 0) throw requisicaoInvalida('O arquivo enviado está vazio.');

      const { linhas, erro } = await lerPlanilha(conteudo, MAXIMO_LINHAS);
      if (erro) throw requisicaoInvalida(erro);

      const relatorio = await aplicarPlanilha(linhas, { simular: !confirmar });

      req.log.info(
        {
          simulacao: relatorio.simulacao,
          produtos: relatorio.produtosCriados.length + relatorio.produtosAtualizados.length,
          variacoes: relatorio.variacoesCriadas.length + relatorio.variacoesAtualizadas.length,
          erros: relatorio.erros.length,
        },
        'Importação de produtos por planilha',
      );

      return relatorio;
    },
  );
}
