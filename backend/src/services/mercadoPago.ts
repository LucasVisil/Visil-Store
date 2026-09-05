import { MercadoPagoConfig, Payment } from 'mercadopago';
import { env } from '../env.js';
import { ErroHttp } from '../lib/erros.js';

function cliente() {
  if (!env.MP_ACCESS_TOKEN) {
    throw new ErroHttp(503, 'Mercado Pago não configurado (MP_ACCESS_TOKEN ausente).');
  }
  return new MercadoPagoConfig({
    accessToken: env.MP_ACCESS_TOKEN,
    options: { timeout: 15000 },
  });
}

export interface EntradaPagamento {
  /** Token gerado pelo Payment Brick no navegador. Ausente em Pix e boleto. */
  token?: string;
  metodoPagamentoId: string;
  tipoPagamento: 'pix' | 'boleto' | 'cartao';
  parcelas?: number;
  emissorId?: string;
  valor: number;
  descricao: string;
  protocolo: string;
  pagador: {
    email: string;
    nome: string;
    sobrenome?: string;
    cpf: string;
  };
  urlWebhook: string;
}

export interface SaidaPagamento {
  gatewayId: string;
  status: string;
  detalheStatus: string | null;
  qrCode: string | null;
  qrCodeBase64: string | null;
  linkBoleto: string | null;
}

/**
 * Cria o pagamento no Mercado Pago.
 * Para cartão recebemos apenas o token do Brick — dados de cartão nunca passam por aqui,
 * o que mantem o backend fora do escopo pesado de PCI-DSS.
 */
export async function criarPagamento(entrada: EntradaPagamento): Promise<SaidaPagamento> {
  const api = new Payment(cliente());

  const corpo: Record<string, unknown> = {
    transaction_amount: Number(entrada.valor.toFixed(2)),
    description: entrada.descricao,
    payment_method_id: entrada.metodoPagamentoId,
    external_reference: entrada.protocolo,
    notification_url: entrada.urlWebhook,
    payer: {
      email: entrada.pagador.email,
      first_name: entrada.pagador.nome,
      last_name: entrada.pagador.sobrenome ?? '',
      identification: { type: 'CPF', number: entrada.pagador.cpf.replace(/\D/g, '') },
    },
  };

  if (entrada.tipoPagamento === 'cartao') {
    if (!entrada.token) throw new ErroHttp(400, 'Token do cartao ausente.');
    corpo.token = entrada.token;
    corpo.installments = entrada.parcelas ?? 1;
    if (entrada.emissorId) corpo.issuer_id = entrada.emissorId;
  }

  let resposta;
  try {
    resposta = await api.create({
      body: corpo,
      // Evita cobrar duas vezes se a requisição for repetida.
      requestOptions: { idempotencyKey: entrada.protocolo + '-' + entrada.tipoPagamento },
    });
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : 'erro desconhecido';
    throw new ErroHttp(502, 'Mercado Pago recusou o pagamento: ' + mensagem);
  }

  const transacao = resposta.point_of_interaction?.transaction_data;

  return {
    gatewayId: String(resposta.id),
    status: resposta.status ?? 'pending',
    detalheStatus: resposta.status_detail ?? null,
    qrCode: transacao?.qr_code ?? null,
    qrCodeBase64: transacao?.qr_code_base64 ?? null,
    linkBoleto: resposta.transaction_details?.external_resource_url ?? null,
  };
}

export async function consultarPagamento(gatewayId: string) {
  const api = new Payment(cliente());
  return api.get({ id: gatewayId });
}

/** Traduz o status do Mercado Pago para o status do pedido na loja. */
export function statusPedidoPara(statusMp: string): 'PAGO' | 'PENDENTE' | 'CANCELADO' {
  switch (statusMp) {
    case 'approved':
    case 'authorized':
      return 'PAGO';
    case 'rejected':
    case 'cancelled':
    case 'refunded':
    case 'charged_back':
      return 'CANCELADO';
    default:
      return 'PENDENTE';
  }
}
