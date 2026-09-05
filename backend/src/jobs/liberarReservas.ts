import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';

const INTERVALO_MS = 60_000;

/**
 * Varre pedidos PENDENTE cujas reservas expiraram e os cancela, devolvendo o estoque.
 * A consulta de disponibilidade já ignora reservas expiradas, então este job existe
 * para manter o painel limpo e não para corrigir o estoque.
 */
export function iniciarJobDeReservas(app: FastifyInstance) {
  const rodar = async () => {
    try {
      const agora = new Date();
      const expirados = await prisma.pedido.findMany({
        where: {
          status: 'PENDENTE',
          reservas: { some: { liberada: false, expiraEm: { lt: agora } } },
        },
        select: { id: true },
      });

      if (expirados.length === 0) return;

      const ids = expirados.map((p) => p.id);
      await prisma.$transaction([
        prisma.reservaEstoque.updateMany({
          where: { pedidoId: { in: ids }, liberada: false },
          data: { liberada: true },
        }),
        prisma.pedido.updateMany({
          where: { id: { in: ids }, status: 'PENDENTE' },
          data: { status: 'CANCELADO' },
        }),
      ]);

      app.log.info({ pedidos: ids.length }, 'Reservas expiradas liberadas');
    } catch (erro) {
      app.log.error({ erro }, 'Falha ao liberar reservas expiradas');
    }
  };

  const timer = setInterval(rodar, INTERVALO_MS);
  timer.unref();
  app.addHook('onClose', async () => clearInterval(timer));
  void rodar();
}
