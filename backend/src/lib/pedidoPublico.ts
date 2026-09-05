import { Prisma } from '@prisma/client';
import { paraNumero } from './dinheiro.js';

/** Include compartilhado pelas consultas que devolvem pedido ao cliente final. */
export const incluirPedidoPublico = {
  itens: {
    include: {
      variacao: {
        include: {
          produto: {
            select: {
              nome: true,
              slug: true,
              imagens: { take: 1, orderBy: { ordem: 'asc' } },
            },
          },
        },
      },
    },
  },
  pagamento: { select: { metodo: true, status: true } },
} satisfies Prisma.PedidoInclude;

export type PedidoPublico = Prisma.PedidoGetPayload<{ include: typeof incluirPedidoPublico }>;

/**
 * Recorte seguro do pedido para o cliente final: sem CPF, telefone, endereço completo
 * nem identificadores do gateway de pagamento.
 */
export function montarPedidoPublico(pedido: PedidoPublico) {
  return {
    protocolo: pedido.protocolo,
    status: pedido.status,
    criadoEm: pedido.criadoEm,
    nomeCliente: pedido.nomeCliente,
    subtotal: paraNumero(pedido.subtotal),
    frete: paraNumero(pedido.frete),
    total: paraNumero(pedido.total),
    freteServico: pedido.freteServico,
    fretePrazoDias: pedido.fretePrazoDias,
    codigoRastreio: pedido.codigoRastreio,
    pagamento: pedido.pagamento,
    entrega: { cidade: pedido.cidade, uf: pedido.uf, cep: pedido.cep },
    itens: pedido.itens.map((i) => ({
      produto: i.variacao.produto.nome,
      produtoSlug: i.variacao.produto.slug,
      imagem: i.variacao.produto.imagens[0]?.url ?? null,
      tamanho: i.variacao.tamanho,
      cor: i.variacao.cor,
      quantidade: i.quantidade,
      precoUnitario: paraNumero(i.precoUnitario),
    })),
  };
}
