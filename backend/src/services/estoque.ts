import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { MINUTOS_RESERVA } from '../env.js';
import { requisicaoInvalida } from '../lib/erros.js';

/**
 * Quanto de cada variacao esta preso em reservas ainda validas.
 * Uma reserva conta enquanto não foi liberada e ainda não expirou.
 */
export async function reservadoPorVariacao(ids: number[]): Promise<Map<number, number>> {
  if (ids.length === 0) return new Map();

  const linhas = await prisma.reservaEstoque.groupBy({
    by: ['variacaoProdutoId'],
    where: {
      variacaoProdutoId: { in: ids },
      liberada: false,
      expiraEm: { gt: new Date() },
    },
    _sum: { quantidade: true },
  });

  return new Map(linhas.map((l) => [l.variacaoProdutoId, l._sum.quantidade ?? 0]));
}

/** Estoque que o cliente realmente pode comprar agora. */
export async function disponivelPorVariacao(
  variacoes: { id: number; estoque: number }[],
): Promise<Map<number, number>> {
  const reservado = await reservadoPorVariacao(variacoes.map((v) => v.id));
  return new Map(
    variacoes.map((v) => [v.id, Math.max(0, v.estoque - (reservado.get(v.id) ?? 0))]),
  );
}

export interface ItemReserva {
  variacaoProdutoId: number;
  quantidade: number;
}

/**
 * Cria as reservas de um pedido dentro da transação que cria o pedido.
 * Revalida a disponibilidade no momento da escrita para evitar venda de estoque inexistente
 * quando dois clientes fecham o mesmo item ao mesmo tempo.
 */
export async function reservarParaPedido(
  tx: Prisma.TransactionClient,
  pedidoId: number,
  itens: ItemReserva[],
): Promise<void> {
  const expiraEm = new Date(Date.now() + MINUTOS_RESERVA * 60_000);

  for (const item of itens) {
    const variacao = await tx.variacaoProduto.findUnique({
      where: { id: item.variacaoProdutoId },
      include: { produto: { select: { nome: true } } },
    });
    if (!variacao || !variacao.ativo) {
      throw requisicaoInvalida('Um dos produtos do carrinho não está mais disponível.');
    }

    const reservado = await tx.reservaEstoque.aggregate({
      where: {
        variacaoProdutoId: item.variacaoProdutoId,
        liberada: false,
        expiraEm: { gt: new Date() },
      },
      _sum: { quantidade: true },
    });

    const disponivel = variacao.estoque - (reservado._sum.quantidade ?? 0);
    if (disponivel < item.quantidade) {
      throw requisicaoInvalida(
        `Estoque insuficiente para ${variacao.produto.nome} (${variacao.tamanho}/${variacao.cor}). Restam ${Math.max(0, disponivel)}.`,
      );
    }

    await tx.reservaEstoque.create({
      data: {
        variacaoProdutoId: item.variacaoProdutoId,
        pedidoId,
        quantidade: item.quantidade,
        expiraEm,
      },
    });
  }
}

/**
 * Pagamento confirmado: baixa o estoque de verdade e encerra as reservas do pedido.
 *
 * Roda na transação de quem chamou, e não numa própria, porque a proteção contra
 * baixa dupla é a virada do pedido para PAGO — as duas coisas precisam cair no mesmo
 * commit. Ver confirmarPedidoPago em routes/pagamentos.ts.
 */
export async function baixarEstoqueNaTransacao(
  tx: Prisma.TransactionClient,
  pedidoId: number,
): Promise<void> {
  const reservas = await tx.reservaEstoque.findMany({
    where: { pedidoId, liberada: false },
  });
  if (reservas.length === 0) return; // ja processado

  for (const reserva of reservas) {
    await tx.variacaoProduto.update({
      where: { id: reserva.variacaoProdutoId },
      data: { estoque: { decrement: reserva.quantidade } },
    });
  }

  await tx.reservaEstoque.updateMany({
    where: { pedidoId, liberada: false },
    data: { liberada: true },
  });
}

/** Pedido cancelado ou expirado: devolve o estoque reservado ao catalogo. */
export async function liberarReservasDoPedido(pedidoId: number): Promise<void> {
  await prisma.reservaEstoque.updateMany({
    where: { pedidoId, liberada: false },
    data: { liberada: true },
  });
}
