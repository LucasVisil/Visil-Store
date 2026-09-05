import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { naoEncontrado, requisicaoInvalida } from '../lib/erros.js';
import { arredondar, paraNumero } from '../lib/dinheiro.js';
import { gerarProtocolo } from '../lib/protocolo.js';
import { reservarParaPedido, liberarReservasDoPedido } from '../services/estoque.js';
import { cotar, gerarEtiqueta, rastrear, type ProdutoParaFrete } from '../services/melhorEnvio.js';
import { emailPedidoCriado, emailPedidoEnviado } from '../services/email.js';
import { obterConfig } from './config.js';
import { somenteDigitos, validarCpf } from '../lib/documento.js';
import { incluirPedidoPublico, montarPedidoPublico } from '../lib/pedidoPublico.js';

const STATUS = ['PENDENTE', 'PAGO', 'SEPARACAO', 'ENVIADO', 'ENTREGUE', 'CANCELADO'] as const;
type Status = (typeof STATUS)[number];

/** Transições permitidas — evita, por exemplo, marcar como entregue um pedido não pago. */
const TRANSICOES: Record<Status, Status[]> = {
  PENDENTE: ['PAGO', 'CANCELADO'],
  PAGO: ['SEPARACAO', 'CANCELADO'],
  SEPARACAO: ['ENVIADO', 'CANCELADO'],
  ENVIADO: ['ENTREGUE'],
  ENTREGUE: [],
  CANCELADO: [],
};

const corpoPedido = z.object({
  itens: z
    .array(
      z.object({
        variacaoProdutoId: z.coerce.number().int(),
        quantidade: z.coerce.number().int().min(1).max(20),
      }),
    )
    .min(1, 'O carrinho está vazio.'),
  cliente: z.object({
    nome: z.string().min(3).max(120),
    email: z.string().email(),
    cpf: z.string().refine(validarCpf, 'CPF inválido.'),
    telefone: z.string().min(10).max(20),
  }),
  endereco: z.object({
    cep: z.string().regex(/^\d{5}-?\d{3}$/, 'CEP inválido.'),
    logradouro: z.string().min(3).max(160),
    numero: z.string().min(1).max(20),
    complemento: z.string().max(80).nullable().optional(),
    bairro: z.string().min(2).max(80),
    cidade: z.string().min(2).max(80),
    uf: z.string().length(2),
  }),
  freteServicoId: z.coerce.number().int(),
});

export async function rotasPedidos(app: FastifyInstance) {
  /**
   * Cria o pedido como PENDENTE e prende o estoque numa reserva com validade.
   * Preços e frete são recalculados aqui: nada que venha do navegador entra no total.
   */
  app.post(
    '/pedidos',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const dados = corpoPedido.parse(req.body);

      // Se houver token de cliente logado, o pedido é vinculado à conta.
      let clienteId: number | null = null;
      try {
        await req.jwtVerify();
        if (req.user.papel === 'cliente') clienteId = req.user.sub;
      } catch {
        // Compra rápida sem cadastro: segue sem vínculo.
      }

      const variacoes = await prisma.variacaoProduto.findMany({
        where: { id: { in: dados.itens.map((i) => i.variacaoProdutoId) }, ativo: true },
        include: { produto: true },
      });

      if (variacoes.length !== dados.itens.length) {
        throw requisicaoInvalida('Algum item do carrinho não está mais disponível.');
      }

      const itensCalculados = dados.itens.map((item) => {
        const variacao = variacoes.find((v) => v.id === item.variacaoProdutoId)!;
        const precoUnitario = variacao.produto.precoPromocional
          ? paraNumero(variacao.produto.precoPromocional)
          : paraNumero(variacao.produto.preco);

        return { ...item, variacao, precoUnitario };
      });

      const subtotal = arredondar(
        itensCalculados.reduce((soma, i) => soma + i.precoUnitario * i.quantidade, 0),
      );

      // Recotação: o valor do frete tem de vir do Melhor Envio, não do formulário.
      const produtosFrete: ProdutoParaFrete[] = itensCalculados.map((i) => ({
        id: String(i.variacao.produto.id),
        width: i.variacao.produto.larguraCm,
        height: i.variacao.produto.alturaCm,
        length: i.variacao.produto.comprimentoCm,
        weight: i.variacao.produto.pesoGramas / 1000,
        insurance_value: i.precoUnitario * i.quantidade,
        quantity: i.quantidade,
      }));

      const opcoes = await cotar(dados.endereco.cep, produtosFrete);
      const freteEscolhido = opcoes.find((o) => o.id === dados.freteServicoId);
      if (!freteEscolhido) {
        throw requisicaoInvalida(
          'A opção de frete escolhida não está mais disponível. Refaça a cotação.',
        );
      }

      const total = arredondar(subtotal + freteEscolhido.preco);

      const pedido = await prisma.$transaction(async (tx) => {
        const criado = await tx.pedido.create({
          data: {
            protocolo: gerarProtocolo(),
            clienteId,
            nomeCliente: dados.cliente.nome,
            emailCliente: dados.cliente.email.toLowerCase(),
            cpfCliente: somenteDigitos(dados.cliente.cpf),
            telefoneCliente: somenteDigitos(dados.cliente.telefone),
            cep: somenteDigitos(dados.endereco.cep),
            logradouro: dados.endereco.logradouro,
            numero: dados.endereco.numero,
            complemento: dados.endereco.complemento ?? null,
            bairro: dados.endereco.bairro,
            cidade: dados.endereco.cidade,
            uf: dados.endereco.uf.toUpperCase(),
            status: 'PENDENTE',
            subtotal,
            frete: freteEscolhido.preco,
            total,
            freteServicoId: String(freteEscolhido.id),
            freteServico: `${freteEscolhido.empresa} ${freteEscolhido.nome}`.trim(),
            fretePrazoDias: freteEscolhido.prazoDias,
            itens: {
              create: itensCalculados.map((i) => ({
                variacaoProdutoId: i.variacaoProdutoId,
                quantidade: i.quantidade,
                precoUnitario: i.precoUnitario,
              })),
            },
          },
        });

        await reservarParaPedido(tx, criado.id, dados.itens);
        return criado;
      });

      const config = await obterConfig();
      void emailPedidoCriado({
        para: pedido.emailCliente,
        nome: pedido.nomeCliente,
        protocolo: pedido.protocolo,
        total,
        nomeLoja: config.nomeLoja,
      });

      return reply.status(201).send({
        id: pedido.id,
        protocolo: pedido.protocolo,
        subtotal,
        frete: freteEscolhido.preco,
        total,
        status: pedido.status,
        expiraEm: new Date(Date.now() + 15 * 60_000).toISOString(),
      });
    },
  );

  /** Consulta pública: protocolo + e-mail ou CPF, sem necessidade de cadastro. */
  app.get(
    '/pedidos/rastrear',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req) => {
      const { protocolo, email, cpf } = z
        .object({
          protocolo: z.string().min(6),
          email: z.string().email().optional(),
          cpf: z.string().optional(),
        })
        .refine((d) => d.email || d.cpf, { message: 'Informe o e-mail ou o CPF do pedido.' })
        .parse(req.query);

      const pedido = await prisma.pedido.findUnique({
        where: { protocolo: protocolo.trim().toUpperCase() },
        include: incluirPedidoPublico,
      });

      // Mensagem idêntica em "não existe" e "dados não conferem": não confirmamos
      // a existência de um protocolo para quem não sabe os dados do comprador.
      const confere =
        pedido &&
        ((email && pedido.emailCliente === email.toLowerCase()) ||
          (cpf && pedido.cpfCliente === somenteDigitos(cpf)));

      if (!pedido || !confere) {
        throw naoEncontrado('Pedido');
      }

      return montarPedidoPublico(pedido);
    },
  );

  // ---------- Administração ----------

  app.get('/admin/pedidos', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { status, busca, pagina, porPagina } = z
      .object({
        status: z.enum(STATUS).optional(),
        busca: z.string().optional(),
        pagina: z.coerce.number().int().min(1).default(1),
        porPagina: z.coerce.number().int().min(1).max(100).default(20),
      })
      .parse(req.query);

    const where = {
      ...(status ? { status } : {}),
      ...(busca
        ? {
            OR: [
              { protocolo: { contains: busca } },
              { nomeCliente: { contains: busca } },
              { emailCliente: { contains: busca } },
            ],
          }
        : {}),
    };

    const [total, pedidos] = await Promise.all([
      prisma.pedido.count({ where }),
      prisma.pedido.findMany({
        where,
        orderBy: { criadoEm: 'desc' },
        skip: (pagina - 1) * porPagina,
        take: porPagina,
        include: { _count: { select: { itens: true } }, pagamento: { select: { status: true, metodo: true } } },
      }),
    ]);

    return {
      pagina,
      total,
      totalPaginas: Math.ceil(total / porPagina),
      itens: pedidos.map((p) => ({
        id: p.id,
        protocolo: p.protocolo,
        nomeCliente: p.nomeCliente,
        status: p.status,
        total: paraNumero(p.total),
        totalItens: p._count.itens,
        pagamento: p.pagamento,
        codigoRastreio: p.codigoRastreio,
        criadoEm: p.criadoEm,
      })),
    };
  });

  app.get('/admin/pedidos/:id', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);

    const pedido = await prisma.pedido.findUnique({
      where: { id },
      include: {
        itens: { include: { variacao: { include: { produto: { select: { nome: true } } } } } },
        pagamento: true,
      },
    });
    if (!pedido) throw naoEncontrado('Pedido');

    return {
      ...pedido,
      subtotal: paraNumero(pedido.subtotal),
      frete: paraNumero(pedido.frete),
      total: paraNumero(pedido.total),
      itens: pedido.itens.map((i) => ({
        id: i.id,
        produto: i.variacao.produto.nome,
        tamanho: i.variacao.tamanho,
        cor: i.variacao.cor,
        sku: i.variacao.sku,
        quantidade: i.quantidade,
        precoUnitario: paraNumero(i.precoUnitario),
      })),
    };
  });

  app.put('/admin/pedidos/:id/status', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);
    const { status } = z.object({ status: z.enum(STATUS) }).parse(req.body);

    const pedido = await prisma.pedido.findUnique({ where: { id } });
    if (!pedido) throw naoEncontrado('Pedido');

    const atual = pedido.status as Status;
    if (atual === status) return pedido;

    if (!TRANSICOES[atual].includes(status)) {
      throw requisicaoInvalida(`Não é possível mudar de ${atual} para ${status}.`);
    }

    if (status === 'CANCELADO') {
      await liberarReservasDoPedido(id);
    }

    const atualizado = await prisma.pedido.update({ where: { id }, data: { status } });

    if (status === 'ENVIADO') {
      const config = await obterConfig();
      void emailPedidoEnviado({
        para: atualizado.emailCliente,
        nome: atualizado.nomeCliente,
        protocolo: atualizado.protocolo,
        codigoRastreio: atualizado.codigoRastreio,
        nomeLoja: config.nomeLoja,
      });
    }

    return atualizado;
  });

  /** Compra a etiqueta no Melhor Envio e guarda o PDF e o código de rastreio. */
  app.post('/admin/pedidos/:id/etiqueta', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { id } = z.object({ id: z.coerce.number().int() }).parse(req.params);

    const pedido = await prisma.pedido.findUnique({
      where: { id },
      include: { itens: { include: { variacao: { include: { produto: true } } } } },
    });
    if (!pedido) throw naoEncontrado('Pedido');

    if (pedido.melhorEnvioId) {
      const situacao = await rastrear(pedido.melhorEnvioId);
      return {
        jaGerada: true,
        urlEtiqueta: pedido.urlEtiqueta,
        codigoRastreio: situacao.codigoRastreio ?? pedido.codigoRastreio,
        modalidadeColeta: situacao.modalidadeColeta,
      };
    }

    if (!['PAGO', 'SEPARACAO'].includes(pedido.status)) {
      throw requisicaoInvalida('Só é possível gerar etiqueta de pedidos pagos.');
    }
    if (!pedido.freteServicoId) {
      throw requisicaoInvalida('Este pedido não tem serviço de frete definido.');
    }

    const pesoTotalKg = pedido.itens.reduce(
      (soma, i) => soma + (i.variacao.produto.pesoGramas / 1000) * i.quantidade,
      0,
    );
    const maior = pedido.itens.reduce(
      (acumulado, i) => ({
        altura: Math.max(acumulado.altura, i.variacao.produto.alturaCm),
        largura: Math.max(acumulado.largura, i.variacao.produto.larguraCm),
        comprimento: Math.max(acumulado.comprimento, i.variacao.produto.comprimentoCm),
      }),
      { altura: 2, largura: 11, comprimento: 16 },
    );

    const etiqueta = await gerarEtiqueta({
      servicoId: Number(pedido.freteServicoId),
      destinatario: {
        nome: pedido.nomeCliente,
        telefone: pedido.telefoneCliente,
        email: pedido.emailCliente,
        documento: pedido.cpfCliente,
        cep: pedido.cep,
        logradouro: pedido.logradouro,
        numero: pedido.numero,
        complemento: pedido.complemento,
        bairro: pedido.bairro,
        cidade: pedido.cidade,
        uf: pedido.uf,
      },
      volumes: [{ ...maior, pesoKg: Math.max(0.1, pesoTotalKg) }],
      valorSegurado: paraNumero(pedido.subtotal),
      protocolo: pedido.protocolo,
    });

    await prisma.pedido.update({
      where: { id },
      data: {
        melhorEnvioId: etiqueta.envioId,
        urlEtiqueta: etiqueta.urlEtiqueta,
        codigoRastreio: etiqueta.codigoRastreio,
        status: pedido.status === 'PAGO' ? 'SEPARACAO' : pedido.status,
      },
    });

    return { jaGerada: false, ...etiqueta };
  });
}
