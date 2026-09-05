import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requisicaoInvalida } from '../lib/erros.js';
import { paraNumero } from '../lib/dinheiro.js';
import { cotar, type ProdutoParaFrete } from '../services/melhorEnvio.js';

const corpoCotacao = z.object({
  cep: z.string().regex(/^\d{5}-?\d{3}$/, 'Informe um CEP válido.'),
  itens: z
    .array(
      z.object({
        variacaoProdutoId: z.coerce.number().int(),
        quantidade: z.coerce.number().int().min(1).max(20),
      }),
    )
    .min(1, 'Informe ao menos um item.'),
});

export async function rotasFrete(app: FastifyInstance) {
  app.post(
    '/frete/cotacao',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req) => {
      const { cep, itens } = corpoCotacao.parse(req.body);

      const variacoes = await prisma.variacaoProduto.findMany({
        where: { id: { in: itens.map((i) => i.variacaoProdutoId) } },
        include: { produto: true },
      });

      if (variacoes.length !== itens.length) {
        throw requisicaoInvalida('Algum item do carrinho não existe mais.');
      }

      const produtos: ProdutoParaFrete[] = itens.map((item) => {
        const variacao = variacoes.find((v) => v.id === item.variacaoProdutoId)!;
        const produto = variacao.produto;
        const preco = produto.precoPromocional
          ? paraNumero(produto.precoPromocional)
          : paraNumero(produto.preco);

        return {
          id: String(produto.id),
          width: produto.larguraCm,
          height: produto.alturaCm,
          length: produto.comprimentoCm,
          weight: produto.pesoGramas / 1000,
          insurance_value: preco * item.quantidade,
          quantity: item.quantidade,
        };
      });

      const opcoes = await cotar(cep, produtos);
      if (opcoes.length === 0) {
        throw requisicaoInvalida('Nenhuma transportadora atende este CEP no momento.');
      }

      return { cep, opcoes };
    },
  );
}
