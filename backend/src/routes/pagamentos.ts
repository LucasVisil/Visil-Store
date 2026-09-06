import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { naoEncontrado, requisicaoInvalida } from '../lib/erros.js';
import { paraNumero } from '../lib/dinheiro.js';
import { criarPagamento, statusPedidoPara } from '../services/mercadoPago.js';
import { baixarEstoqueNaTransacao } from '../services/estoque.js';
import { emailPagamentoConfirmado } from '../services/email.js';
import { obterConfig } from './config.js';
import { env } from '../env.js';

const corpoPagamento = z.object({
  protocolo: z.string().min(6),
  tipoPagamento: z.enum(['pix', 'boleto', 'cartao']),
  metodoPagamentoId: z.string().min(2), // 'pix', 'bolbradesco', 'master', 'visa'...
  /** Token do Payment Brick. Obrigatório apenas para cartão. */
  token: z.string().optional(),
  parcelas: z.coerce.number().int().min(1).max(12).optional(),
  emissorId: z.string().optional(),
});

export async function rotasPagamentos(app: FastifyInstance) {
  /**
   * Cria a cobrança no Mercado Pago a partir do token gerado no navegador.
   * O pedido NÃO vira PAGO aqui — só o webhook confirma. Ver routes/webhooks.ts.
   */
  app.post(
    '/pagamentos',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const dados = corpoPagamento.parse(req.body);

      const pedido = await prisma.pedido.findUnique({
        where: { protocolo: dados.protocolo.trim().toUpperCase() },
        include: { pagamento: true, itens: true },
      });
      if (!pedido) throw naoEncontrado('Pedido');

      if (pedido.status !== 'PENDENTE') {
        throw requisicaoInvalida('Este pedido não está mais aguardando pagamento.');
      }
      if (pedido.pagamento && pedido.pagamento.status !== 'rejected') {
        // Pix e boleto já emitidos: devolve o mesmo QR/linha em vez de cobrar de novo.
        return reply.send(respostaPagamento(pedido.pagamento));
      }

      const reservaViva = await prisma.reservaEstoque.findFirst({
        where: { pedidoId: pedido.id, liberada: false, expiraEm: { gt: new Date() } },
      });
      if (!reservaViva) {
        throw requisicaoInvalida(
          'A reserva do seu carrinho expirou. Refaça o pedido para garantir o estoque.',
        );
      }

      const [primeiroNome, ...resto] = pedido.nomeCliente.trim().split(/\s+/);

      const cobranca = await criarPagamento({
        token: dados.token,
        metodoPagamentoId: dados.metodoPagamentoId,
        tipoPagamento: dados.tipoPagamento,
        parcelas: dados.parcelas,
        emissorId: dados.emissorId,
        valor: paraNumero(pedido.total),
        descricao: `Pedido ${pedido.protocolo}`,
        protocolo: pedido.protocolo,
        pagador: {
          email: pedido.emailCliente,
          nome: primeiroNome,
          sobrenome: resto.join(' '),
          cpf: pedido.cpfCliente,
          endereco: {
            cep: pedido.cep,
            logradouro: pedido.logradouro,
            numero: pedido.numero,
            bairro: pedido.bairro,
            cidade: pedido.cidade,
            uf: pedido.uf,
          },
        },
        urlWebhook: (() => {
          const base = urlPublicaDaApi(req.headers.host);
          return base ? `${base}/api/webhooks/mercadopago` : undefined;
        })(),
      });

      const pagamento = await prisma.pagamento.upsert({
        where: { pedidoId: pedido.id },
        create: {
          pedidoId: pedido.id,
          gatewayId: cobranca.gatewayId,
          metodo: dados.tipoPagamento,
          status: cobranca.status,
          qrCode: cobranca.qrCode,
          qrCodeBase64: cobranca.qrCodeBase64,
          linkBoleto: cobranca.linkBoleto,
        },
        update: {
          gatewayId: cobranca.gatewayId,
          metodo: dados.tipoPagamento,
          status: cobranca.status,
          qrCode: cobranca.qrCode,
          qrCodeBase64: cobranca.qrCodeBase64,
          linkBoleto: cobranca.linkBoleto,
        },
      });

      // Cartão aprovado na hora ainda espera o webhook para virar PAGO, mas já
      // podemos dar baixa no estoque para não vender duas vezes o mesmo item.
      if (statusPedidoPara(cobranca.status) === 'PAGO') {
        await confirmarPedidoPago(pedido.id);
      }

      return reply.status(201).send({
        ...respostaPagamento(pagamento),
        detalheStatus: cobranca.detalheStatus,
      });
    },
  );

  /** Consulta usada pela tela de confirmação enquanto o Pix não cai. */
  app.get('/pagamentos/:protocolo', async (req) => {
    const { protocolo } = z.object({ protocolo: z.string().min(6) }).parse(req.params);

    const pedido = await prisma.pedido.findUnique({
      where: { protocolo: protocolo.trim().toUpperCase() },
      include: { pagamento: true },
    });
    if (!pedido) throw naoEncontrado('Pedido');

    return {
      statusPedido: pedido.status,
      pagamento: pedido.pagamento ? respostaPagamento(pedido.pagamento) : null,
    };
  });
}

function respostaPagamento(pagamento: {
  metodo: string;
  status: string;
  qrCode: string | null;
  qrCodeBase64: string | null;
  linkBoleto: string | null;
}) {
  return {
    metodo: pagamento.metodo,
    status: pagamento.status,
    qrCode: pagamento.qrCode,
    qrCodeBase64: pagamento.qrCodeBase64,
    linkBoleto: pagamento.linkBoleto,
  };
}

/**
 * O Mercado Pago exige uma URL pública e recusa a cobrança inteira se receber
 * uma inválida. Em desenvolvimento não há URL pública (use um túnel, tipo ngrok),
 * então devolvemos null e a cobrança sai sem webhook — melhor que não sair.
 */
function urlPublicaDaApi(host?: string): string | null {
  if (env.API_PUBLIC_URL) return env.API_PUBLIC_URL.replace(/\/$/, '');
  if (host && !/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host)) return `https://${host}`;
  return null;
}

/**
 * Marca o pedido como pago, baixa o estoque reservado e avisa o cliente.
 *
 * A virada PENDENTE -> PAGO é a própria trava: o UPDATE condicional é atômico, então
 * de duas chamadas simultâneas só uma enxerga `count === 1` e segue adiante. Ler o
 * status para só depois gravar deixava as duas passarem — e o cartão aprovado na hora
 * faz exatamente isso acontecer, porque a resposta aqui e o webhook do mesmo pagamento
 * chegam quase juntos. O resultado era o estoque caindo duas vezes na mesma venda.
 */
export async function confirmarPedidoPago(pedidoId: number): Promise<void> {
  const confirmado = await prisma.$transaction(async (tx) => {
    const { count } = await tx.pedido.updateMany({
      where: { id: pedidoId, status: 'PENDENTE' },
      data: { status: 'PAGO' },
    });
    // Perdeu a corrida, ou o pedido já não estava aguardando pagamento.
    if (count === 0) return false;

    await baixarEstoqueNaTransacao(tx, pedidoId);
    return true;
  });

  if (!confirmado) return;

  // Fora da transação: e-mail não pode segurar o commit nem ser desfeito por ele.
  const pedido = await prisma.pedido.findUnique({ where: { id: pedidoId } });
  if (!pedido) return;

  const config = await obterConfig();
  void emailPagamentoConfirmado({
    para: pedido.emailCliente,
    nome: pedido.nomeCliente,
    protocolo: pedido.protocolo,
    nomeLoja: config.nomeLoja,
  });
}
