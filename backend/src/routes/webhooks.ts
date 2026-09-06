import crypto from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pedido } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { env } from '../env.js';
import { consultarPagamento, motivoDaReversao, statusPedidoPara } from '../services/mercadoPago.js';
import { liberarReservasDoPedido } from '../services/estoque.js';
import { emailPagamentoRevertido } from '../services/email.js';
import { paraNumero } from '../lib/dinheiro.js';
import { confirmarPedidoPago } from './pagamentos.js';
import { obterConfig } from './config.js';

/**
 * Confere a assinatura `x-signature` do Mercado Pago.
 * Sem MP_WEBHOOK_SECRET configurado a verificação é pulada (útil em sandbox),
 * mas o status nunca vem do corpo da notificação: sempre reconsultamos a API.
 */
function assinaturaValida(req: FastifyRequest, idPagamento: string): boolean {
  if (!env.MP_WEBHOOK_SECRET) return true;

  const assinatura = req.headers['x-signature'];
  const requestId = req.headers['x-request-id'];
  if (typeof assinatura !== 'string') return false;

  const partes = Object.fromEntries(
    assinatura.split(',').map((p) => p.split('=').map((t) => t.trim()) as [string, string]),
  );
  const ts = partes.ts;
  const v1 = partes.v1;
  if (!ts || !v1) return false;

  const manifesto = `id:${idPagamento};request-id:${requestId ?? ''};ts:${ts};`;
  const esperado = crypto
    .createHmac('sha256', env.MP_WEBHOOK_SECRET)
    .update(manifesto)
    .digest('hex');

  try {
    return crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(v1));
  } catch {
    return false;
  }
}

interface NotificacaoMp {
  type?: string;
  action?: string;
  data?: { id?: string };
}

export async function rotasWebhooks(app: FastifyInstance) {
  /**
   * Fonte única de verdade sobre o status do pagamento.
   * Responde 200 mesmo em caso ignorado — o Mercado Pago reenvia notificações
   * que não recebem 2xx, e não queremos fila de retentativas por evento irrelevante.
   */
  app.post('/webhooks/mercadopago', async (req, reply) => {
    const corpo = (req.body ?? {}) as NotificacaoMp;
    const query = req.query as { type?: string; 'data.id'?: string; id?: string };

    const tipo = corpo.type ?? query.type;
    const idPagamento = corpo.data?.id ?? query['data.id'] ?? query.id;

    if (tipo !== 'payment' || !idPagamento) {
      return reply.status(200).send({ ignorado: true });
    }

    if (!assinaturaValida(req, String(idPagamento))) {
      req.log.warn({ idPagamento }, 'Webhook do Mercado Pago com assinatura inválida');
      return reply.status(401).send({ mensagem: 'Assinatura inválida.' });
    }

    // Nunca confiamos no status que veio na notificação: consultamos a API.
    let pagamentoMp;
    try {
      pagamentoMp = await consultarPagamento(String(idPagamento));
    } catch (erro) {
      const status = (erro as { status?: number })?.status;
      // 404: pagamento de outro ambiente ou teste do painel. Reenviar não resolve,
      // então encerramos com 200 para não virar fila eterna de retentativas.
      if (status === 404) {
        req.log.warn({ idPagamento }, 'Webhook para pagamento inexistente no Mercado Pago');
        return reply.status(200).send({ ignorado: true });
      }
      // Qualquer outra falha pode ser instabilidade: devolvemos erro de propósito,
      // porque aí a retentativa do Mercado Pago é justamente o que queremos.
      throw erro;
    }
    const statusMp = pagamentoMp.status ?? 'pending';
    const protocolo = pagamentoMp.external_reference;

    const pedido = protocolo
      ? await prisma.pedido.findUnique({ where: { protocolo }, include: { pagamento: true } })
      : await prisma.pedido.findFirst({
          where: { pagamento: { gatewayId: String(idPagamento) } },
          include: { pagamento: true },
        });

    if (!pedido) {
      req.log.warn({ idPagamento, protocolo }, 'Webhook para pedido inexistente');
      return reply.status(200).send({ ignorado: true });
    }

    // O pedido guarda um pagamento só, o da tentativa vigente. Como o Mercado Pago
    // entrega notificações fora de ordem e reenvia as antigas, uma notificação de
    // tentativa anterior (cartão recusado antes do Pix, por exemplo) sobrescreveria
    // a cobrança em aberto pela que já morreu. Nada a fazer: reenviar não muda isso,
    // então encerramos com 200.
    if (pedido.pagamento && pedido.pagamento.gatewayId !== String(idPagamento)) {
      req.log.info(
        { idPagamento, vigente: pedido.pagamento.gatewayId, protocolo: pedido.protocolo },
        'Webhook de tentativa de pagamento anterior, ignorado',
      );
      return reply.status(200).send({ ignorado: true });
    }

    // Guardado antes do upsert: distingue mudança real de reenvio da mesma notificação.
    const statusAnterior = pedido.pagamento?.status;

    await prisma.pagamento.upsert({
      where: { pedidoId: pedido.id },
      create: {
        pedidoId: pedido.id,
        gatewayId: String(idPagamento),
        metodo: pedido.pagamento?.metodo ?? String(pagamentoMp.payment_type_id ?? 'desconhecido'),
        status: statusMp,
      },
      update: { gatewayId: String(idPagamento), status: statusMp },
    });

    const novoStatus = statusPedidoPara(statusMp);

    if (novoStatus === 'PAGO') {
      await confirmarPedidoPago(pedido.id);
    } else if (novoStatus === 'CANCELADO' && pedido.status === 'PENDENTE') {
      await liberarReservasDoPedido(pedido.id);
      await prisma.pedido.update({ where: { id: pedido.id }, data: { status: 'CANCELADO' } });
    } else if (
      novoStatus === 'CANCELADO' &&
      pedido.status !== 'CANCELADO' &&
      statusAnterior !== statusMp
    ) {
      // O dinheiro voltou depois de o pedido já ter sido confirmado. Não mexemos no
      // status nem devolvemos estoque: a mercadoria pode já ter saído, e essa decisão
      // é do lojista. O que não pode é ele não ficar sabendo — antes disto, um estorno
      // passava calado e o pedido seguia na fila de despacho como pago.
      //
      // A comparação com o status anterior evita repetir o aviso a cada reenvio da
      // mesma notificação.
      req.log.error(
        { protocolo: pedido.protocolo, statusMp, statusPedido: pedido.status },
        'Pagamento revertido depois do pedido confirmado',
      );
      await avisarLojistaPagamentoRevertido(req, pedido, statusMp);
    }

    req.log.info({ protocolo: pedido.protocolo, statusMp }, 'Webhook processado');
    return reply.status(200).send({ ok: true });
  });
}

/**
 * Manda o aviso para os administradores cadastrados. A loja não guarda um e-mail de
 * contato próprio, e quem tem acesso ao painel é exatamente quem precisa decidir o
 * que fazer com o pedido — então essa é a caixa certa.
 */
async function avisarLojistaPagamentoRevertido(
  req: FastifyRequest,
  pedido: Pedido,
  statusMp: string,
): Promise<void> {
  const [config, admins] = await Promise.all([
    obterConfig(),
    prisma.admin.findMany({ select: { email: true } }),
  ]);

  if (admins.length === 0) {
    req.log.error({ protocolo: pedido.protocolo }, 'Sem admin cadastrado para avisar do estorno');
    return;
  }

  await Promise.all(
    admins.map((admin) =>
      emailPagamentoRevertido({
        para: admin.email,
        pedidoId: pedido.id,
        protocolo: pedido.protocolo,
        motivo: motivoDaReversao(statusMp),
        statusPedido: pedido.status,
        total: paraNumero(pedido.total),
        nomeCliente: pedido.nomeCliente,
        nomeLoja: config.nomeLoja,
      }),
    ),
  );
}
