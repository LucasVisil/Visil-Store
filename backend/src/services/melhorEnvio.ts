import { env } from '../env.js';
import { ErroHttp } from '../lib/erros.js';

const BASE_URL =
  env.MELHOR_ENVIO_AMBIENTE === 'producao'
    ? 'https://melhorenvio.com.br/api/v2'
    : 'https://sandbox.melhorenvio.com.br/api/v2';

function cabecalhos() {
  if (!env.MELHOR_ENVIO_TOKEN) {
    throw new ErroHttp(503, 'Melhor Envio não configurado (MELHOR_ENVIO_TOKEN ausente).');
  }
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Authorization: `Bearer ${env.MELHOR_ENVIO_TOKEN}`,
    'User-Agent': env.MELHOR_ENVIO_USER_AGENT,
  };
}

async function chamar<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const resposta = await fetch(`${BASE_URL}${caminho}`, { ...init, headers: cabecalhos() });
  const corpo = await resposta.text();

  if (!resposta.ok) {
    throw new ErroHttp(
      resposta.status === 401 ? 503 : 502,
      `Melhor Envio respondeu ${resposta.status}: ${corpo.slice(0, 300)}`,
    );
  }
  return corpo ? (JSON.parse(corpo) as T) : ({} as T);
}

export interface ProdutoParaFrete {
  id: string;
  width: number;
  height: number;
  length: number;
  weight: number; // em kg
  insurance_value: number;
  quantity: number;
}

export interface OpcaoFrete {
  id: number;
  nome: string;
  empresa: string;
  preco: number;
  prazoDias: number;
  logoUrl?: string;
}

interface RespostaCotacao {
  id: number;
  name: string;
  price: string;
  custom_price?: string;
  delivery_time: number;
  company?: { name: string; picture?: string };
  error?: string;
}

/** Cotacao de frete: CEP de destino + itens do carrinho. */
export async function cotar(
  cepDestino: string,
  produtos: ProdutoParaFrete[],
): Promise<OpcaoFrete[]> {
  const resposta = await chamar<RespostaCotacao[]>('/me/shipment/calculate', {
    method: 'POST',
    body: JSON.stringify({
      from: { postal_code: env.MELHOR_ENVIO_CEP_ORIGEM.replace(/\D/g, '') },
      to: { postal_code: cepDestino.replace(/\D/g, '') },
      products: produtos,
      options: { receipt: false, own_hand: false, insurance_value: 0, collect: false },
    }),
  });

  return resposta
    .filter((opcao) => !opcao.error && opcao.price)
    .map((opcao) => ({
      id: opcao.id,
      nome: opcao.name,
      empresa: opcao.company?.name ?? '',
      preco: Number(opcao.custom_price ?? opcao.price),
      prazoDias: opcao.delivery_time,
      logoUrl: opcao.company?.picture,
    }))
    .sort((a, b) => a.preco - b.preco);
}

export interface DadosEnvio {
  servicoId: number;
  destinatario: {
    nome: string;
    telefone: string;
    email: string;
    documento: string;
    cep: string;
    logradouro: string;
    numero: string;
    complemento?: string | null;
    bairro: string;
    cidade: string;
    uf: string;
  };
  volumes: { altura: number; largura: number; comprimento: number; pesoKg: number }[];
  valorSegurado: number;
  protocolo: string;
}

export interface EtiquetaGerada {
  envioId: string;
  urlEtiqueta: string | null;
  codigoRastreio: string | null;
  /**
   * Como a encomenda sai: agência (o lojista posta) ou coleta (a transportadora busca).
   * Vem da transportadora escolhida — não assuma sempre postagem em agência.
   */
  modalidadeColeta: string | null;
}

/** Insere no carrinho do Melhor Envio, compra a etiqueta e gera o PDF. */
export async function gerarEtiqueta(dados: DadosEnvio): Promise<EtiquetaGerada> {
  const d = dados.destinatario;

  const item = await chamar<{ id: string }>('/me/cart', {
    method: 'POST',
    body: JSON.stringify({
      service: dados.servicoId,
      from: { postal_code: env.MELHOR_ENVIO_CEP_ORIGEM.replace(/\D/g, '') },
      to: {
        name: d.nome,
        phone: d.telefone.replace(/\D/g, ''),
        email: d.email,
        document: d.documento.replace(/\D/g, ''),
        address: d.logradouro,
        number: d.numero,
        complement: d.complemento ?? '',
        district: d.bairro,
        city: d.cidade,
        state_abbr: d.uf,
        postal_code: d.cep.replace(/\D/g, ''),
      },
      volumes: dados.volumes.map((v) => ({
        height: v.altura,
        width: v.largura,
        length: v.comprimento,
        weight: v.pesoKg,
      })),
      options: {
        insurance_value: dados.valorSegurado,
        receipt: false,
        own_hand: false,
        reverse: false,
        non_commercial: true,
        invoice: { key: '' },
        platform: 'Loja Visil',
        tags: [{ tag: dados.protocolo, url: null }],
      },
    }),
  });

  await chamar('/me/shipment/checkout', {
    method: 'POST',
    body: JSON.stringify({ orders: [item.id] }),
  });

  await chamar('/me/shipment/generate', {
    method: 'POST',
    body: JSON.stringify({ orders: [item.id] }),
  });

  const impressao = await chamar<{ url: string }>('/me/shipment/print', {
    method: 'POST',
    body: JSON.stringify({ orders: [item.id], mode: 'private' }),
  });

  const detalhe = await rastrear(item.id);

  return {
    envioId: item.id,
    urlEtiqueta: impressao.url ?? null,
    codigoRastreio: detalhe.codigoRastreio,
    modalidadeColeta: detalhe.modalidadeColeta,
  };
}

export interface StatusEnvio {
  status: string | null;
  codigoRastreio: string | null;
  urlRastreio: string | null;
  modalidadeColeta: string | null;
}

/** Consulta situacao e rastreio de um envio já comprado. */
export async function rastrear(envioId: string): Promise<StatusEnvio> {
  const resposta = await chamar<Record<string, {
    status?: string;
    tracking?: string;
    melhorenvio_tracking?: string;
    service?: { company?: { name?: string } };
    protocol?: string;
    self_tracking?: string;
    agency?: unknown;
  }>>('/me/shipment/tracking', {
    method: 'POST',
    body: JSON.stringify({ orders: [envioId] }),
  });

  const envio = resposta[envioId];
  if (!envio) return { status: null, codigoRastreio: null, urlRastreio: null, modalidadeColeta: null };

  const codigo = envio.tracking ?? envio.self_tracking ?? null;

  return {
    status: envio.status ?? null,
    codigoRastreio: codigo,
    urlRastreio: envio.melhorenvio_tracking
      ? `https://www.melhorrastreio.com.br/rastreio/${envio.melhorenvio_tracking}`
      : null,
    // `agency` preenchida => a transportadora exige postagem em agência;
    // ausente => a coleta e feita no endereço do lojista.
    modalidadeColeta: envio.agency ? 'agencia' : 'coleta',
  };
}
