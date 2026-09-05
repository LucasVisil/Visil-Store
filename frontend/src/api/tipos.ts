export interface ConfigLoja {
  nomeLoja: string;
  logoUrl: string | null;
  corPrimaria: string;
  corSecundaria: string;
  whatsapp: string | null;
  instagram: string | null;
  cnpj: string | null;
  politicaTroca: string | null;
  mercadoPagoPublicKey: string;
}

export interface Categoria {
  id: number;
  nome: string;
  slug: string;
  totalProdutos?: number;
}

export interface ProdutoResumo {
  id: number;
  nome: string;
  slug: string;
  preco: number;
  precoPromocional: number | null;
  categoria: { nome: string; slug: string };
  imagens: string[];
  emEstoque: boolean;
}

export interface VariacaoProduto {
  id: number;
  tamanho: string;
  cor: string;
  corHex: string | null;
  sku: string;
  disponivel: number;
}

export interface ProdutoDetalhe {
  id: number;
  nome: string;
  slug: string;
  descricao: string | null;
  preco: number;
  precoPromocional: number | null;
  categoria: { id: number; nome: string; slug: string };
  imagens: { id: number; url: string }[];
  variacoes: VariacaoProduto[];
}

export interface Banner {
  id: number;
  imagemUrl: string;
  linkUrl: string | null;
}

export interface OpcaoFrete {
  id: number;
  nome: string;
  empresa: string;
  preco: number;
  prazoDias: number;
  logoUrl?: string;
}

export type StatusPedido =
  | 'PENDENTE'
  | 'PAGO'
  | 'SEPARACAO'
  | 'ENVIADO'
  | 'ENTREGUE'
  | 'CANCELADO';

export interface ItemPedidoPublico {
  produto: string;
  produtoSlug: string;
  imagem: string | null;
  tamanho: string;
  cor: string;
  quantidade: number;
  precoUnitario: number;
}

export interface PedidoPublico {
  protocolo: string;
  status: StatusPedido;
  criadoEm: string;
  nomeCliente: string;
  subtotal: number;
  frete: number;
  total: number;
  freteServico: string | null;
  fretePrazoDias: number | null;
  codigoRastreio: string | null;
  pagamento: { metodo: string; status: string } | null;
  entrega: { cidade: string; uf: string; cep: string };
  itens: ItemPedidoPublico[];
}

export interface RespostaPagamento {
  metodo: string;
  status: string;
  qrCode: string | null;
  qrCodeBase64: string | null;
  linkBoleto: string | null;
  detalheStatus?: string | null;
}

export interface ResumoDashboard {
  pedidosPendentes: number;
  pedidosASeparar: number;
  vendasHoje: { quantidade: number; valor: number };
  alertaEstoqueBaixo: {
    variacaoId: number;
    produtoId: number;
    produto: string;
    tamanho: string;
    cor: string;
    sku: string;
    disponivel: number;
    estoqueMinimo: number;
  }[];
  ultimosPedidos: {
    id: number;
    protocolo: string;
    nomeCliente: string;
    status: StatusPedido;
    total: number;
    criadoEm: string;
  }[];
}

export interface PedidoAdminResumo {
  id: number;
  protocolo: string;
  nomeCliente: string;
  status: StatusPedido;
  total: number;
  totalItens: number;
  pagamento: { status: string; metodo: string } | null;
  codigoRastreio: string | null;
  criadoEm: string;
}

export interface PedidoAdminDetalhe {
  id: number;
  protocolo: string;
  status: StatusPedido;
  nomeCliente: string;
  emailCliente: string;
  cpfCliente: string;
  telefoneCliente: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  uf: string;
  subtotal: number;
  frete: number;
  total: number;
  freteServico: string | null;
  fretePrazoDias: number | null;
  codigoRastreio: string | null;
  urlEtiqueta: string | null;
  melhorEnvioId: string | null;
  criadoEm: string;
  pagamento: { metodo: string; status: string; gatewayId: string } | null;
  itens: {
    id: number;
    produto: string;
    tamanho: string;
    cor: string;
    sku: string;
    quantidade: number;
    precoUnitario: number;
  }[];
}

export interface ImagemProdutoForm {
  id?: number;
  url: string;
  publicId?: string | null;
  ordem: number;
}

export interface VariacaoForm {
  id?: number;
  tamanho: string;
  cor: string;
  corHex: string | null;
  sku: string;
  estoque: number;
  estoqueMinimo: number;
  ativo: boolean;
}

export interface ProdutoForm {
  nome: string;
  descricao: string | null;
  preco: number;
  precoPromocional: number | null;
  categoriaId: number;
  ativo: boolean;
  destaque: boolean;
  pesoGramas: number;
  alturaCm: number;
  larguraCm: number;
  comprimentoCm: number;
  imagens: ImagemProdutoForm[];
  variacoes: VariacaoForm[];
}
