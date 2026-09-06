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
    /** Exigido pelo boleto: sem endereço o Mercado Pago responde 500. */
    endereco?: {
      cep: string;
      logradouro: string;
      numero: string;
      bairro: string;
      cidade: string;
      uf: string;
    };
  };
  /** Ausente em desenvolvimento: sem URL pública o Mercado Pago recusa a cobrança. */
  urlWebhook?: string;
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
 * O SDK do Mercado Pago lança um objeto com `cause: [{ code, description }]`, e nem
 * sempre com `message` preenchida. Sem desempacotar isso o lojista só via
 * "erro desconhecido" e ficava sem saber o que corrigir.
 */
function motivoDaRecusa(erro: unknown): string {
  if (typeof erro === 'object' && erro !== null) {
    const e = erro as { message?: string; status?: number; cause?: unknown };

    const causas = Array.isArray(e.cause)
      ? (e.cause as { code?: unknown; description?: string }[])
          .map((c) => (c.code ? `${c.code}: ${c.description ?? ''}` : c.description))
          .filter(Boolean)
          .join('; ')
      : '';

    const partes = [e.message, causas].filter(Boolean);
    if (partes.length) {
      return partes.join(' - ') + (e.status ? ` (HTTP ${e.status})` : '');
    }
  }
  return erro instanceof Error && erro.message ? erro.message : 'erro desconhecido';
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
    payer: {
      email: entrada.pagador.email,
      first_name: entrada.pagador.nome,
      last_name: entrada.pagador.sobrenome ?? '',
      identification: { type: 'CPF', number: entrada.pagador.cpf.replace(/\D/g, '') },
    },
  };

  // Só entra no corpo quando é uma URL pública de verdade.
  if (entrada.urlWebhook) corpo.notification_url = entrada.urlWebhook;

  // Boleto exige endereço completo do pagador; cartão e Pix ignoram o campo.
  const end = entrada.pagador.endereco;
  if (end) {
    (corpo.payer as Record<string, unknown>).address = {
      zip_code: end.cep.replace(/\D/g, ''),
      street_name: end.logradouro,
      street_number: end.numero,
      neighborhood: end.bairro,
      city: end.cidade,
      federal_unit: end.uf,
    };
  }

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
    throw new ErroHttp(502, 'Mercado Pago recusou o pagamento: ' + motivoDaRecusa(erro));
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

/**
 * Traduz o status do Mercado Pago para o status do pedido na loja.
 *
 * `rejected` fica de fora do cancelamento de propósito: é a recusa de uma tentativa,
 * não o fim do pedido. O cliente ainda pode pagar de outro jeito enquanto a reserva
 * do carrinho estiver de pé — e é isso que a retentativa em routes/pagamentos.ts espera.
 * Se ele desistir, o job de reservas expiradas cancela o pedido.
 */
/** Como o lojista lê, no aviso de pagamento revertido, o status que veio do gateway. */
export function motivoDaReversao(statusMp: string): string {
  switch (statusMp) {
    case 'refunded':
      return 'estornado';
    case 'charged_back':
      return 'contestado pelo cliente (chargeback)';
    case 'cancelled':
      return 'cancelado';
    default:
      return statusMp;
  }
}

export function statusPedidoPara(statusMp: string): 'PAGO' | 'PENDENTE' | 'CANCELADO' {
  switch (statusMp) {
    case 'approved':
    case 'authorized':
      return 'PAGO';
    case 'cancelled':
    case 'refunded':
    case 'charged_back':
      return 'CANCELADO';
    default:
      return 'PENDENTE';
  }
}
