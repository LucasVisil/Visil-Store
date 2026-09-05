import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { paraNumero } from '../lib/dinheiro.js';
import { reservadoPorVariacao } from '../services/estoque.js';

export async function rotasDashboard(app: FastifyInstance) {
  app.get('/admin/dashboard', { onRequest: [app.exigirAdmin] }, async () => {
    const inicioDoDia = new Date();
    inicioDoDia.setHours(0, 0, 0, 0);

    const [pendentes, aSeparar, pagosHoje, ultimosPedidos, variacoes] = await Promise.all([
      prisma.pedido.count({ where: { status: 'PENDENTE' } }),
      prisma.pedido.count({ where: { status: { in: ['PAGO', 'SEPARACAO'] } } }),
      prisma.pedido.findMany({
        where: { status: { in: ['PAGO', 'SEPARACAO', 'ENVIADO', 'ENTREGUE'] }, atualizadoEm: { gte: inicioDoDia } },
        select: { total: true },
      }),
      prisma.pedido.findMany({
        orderBy: { criadoEm: 'desc' },
        take: 8,
        select: {
          id: true,
          protocolo: true,
          nomeCliente: true,
          status: true,
          total: true,
          criadoEm: true,
        },
      }),
      // Alerta de estoque baixo considera o estoque livre, não o bruto.
      prisma.variacaoProduto.findMany({
        where: { ativo: true, produto: { ativo: true } },
        include: { produto: { select: { id: true, nome: true } } },
      }),
    ]);

    const reservado = await reservadoPorVariacao(variacoes.map((v) => v.id));

    const estoqueBaixo = variacoes
      .map((v) => ({
        variacaoId: v.id,
        produtoId: v.produto.id,
        produto: v.produto.nome,
        tamanho: v.tamanho,
        cor: v.cor,
        sku: v.sku,
        disponivel: Math.max(0, v.estoque - (reservado.get(v.id) ?? 0)),
        estoqueMinimo: v.estoqueMinimo,
      }))
      .filter((v) => v.disponivel <= v.estoqueMinimo)
      .sort((a, b) => a.disponivel - b.disponivel)
      .slice(0, 30);

    return {
      pedidosPendentes: pendentes,
      pedidosASeparar: aSeparar,
      vendasHoje: {
        quantidade: pagosHoje.length,
        valor: pagosHoje.reduce((soma, p) => soma + paraNumero(p.total), 0),
      },
      alertaEstoqueBaixo: estoqueBaixo,
      ultimosPedidos: ultimosPedidos.map((p) => ({ ...p, total: paraNumero(p.total) })),
    };
  });
}
