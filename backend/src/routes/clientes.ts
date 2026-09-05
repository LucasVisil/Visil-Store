import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { conferirSenha, gerarHash } from '../lib/hash.js';
import { naoAutorizado, requisicaoInvalida } from '../lib/erros.js';
import { somenteDigitos, validarCpf } from '../lib/documento.js';
import { incluirPedidoPublico, montarPedidoPublico } from '../lib/pedidoPublico.js';

const corpoCadastro = z.object({
  nome: z.string().min(3).max(120),
  email: z.string().email(),
  senha: z.string().min(8, 'A senha precisa de ao menos 8 caracteres.'),
  cpf: z.string().refine(validarCpf, 'CPF inválido.').optional(),
  telefone: z.string().min(10).max(20).optional(),
});

export async function rotasClientes(app: FastifyInstance) {
  app.post(
    '/clientes/cadastro',
    { config: { rateLimit: { max: 5, timeWindow: '5 minutes' } } },
    async (req, reply) => {
      const dados = corpoCadastro.parse(req.body);
      const email = dados.email.toLowerCase();

      const existente = await prisma.cliente.findUnique({ where: { email } });

      // Compra rápida cria Cliente? Não — mas se o e-mail já tem conta, barramos aqui.
      if (existente?.senhaHash) {
        throw requisicaoInvalida('Já existe uma conta com este e-mail. Faça login.');
      }

      const cliente = existente
        ? await prisma.cliente.update({
            where: { id: existente.id },
            data: {
              nome: dados.nome,
              senhaHash: await gerarHash(dados.senha),
              cpf: dados.cpf ? somenteDigitos(dados.cpf) : existente.cpf,
              telefone: dados.telefone ? somenteDigitos(dados.telefone) : existente.telefone,
            },
          })
        : await prisma.cliente.create({
            data: {
              nome: dados.nome,
              email,
              senhaHash: await gerarHash(dados.senha),
              cpf: dados.cpf ? somenteDigitos(dados.cpf) : null,
              telefone: dados.telefone ? somenteDigitos(dados.telefone) : null,
            },
          });

      // Pedidos anteriores feitos como compra rápida com o mesmo e-mail passam a
      // aparecer na área do cliente.
      await prisma.pedido.updateMany({
        where: { emailCliente: email, clienteId: null },
        data: { clienteId: cliente.id },
      });

      const tokens = app.emitirTokens({ sub: cliente.id, papel: 'cliente', nome: cliente.nome });

      return reply.status(201).send({
        ...tokens,
        cliente: { id: cliente.id, nome: cliente.nome, email: cliente.email },
      });
    },
  );

  app.post(
    '/clientes/login',
    { config: { rateLimit: { max: 8, timeWindow: '5 minutes' } } },
    async (req) => {
      const { email, senha } = z
        .object({ email: z.string().email(), senha: z.string().min(1) })
        .parse(req.body);

      const cliente = await prisma.cliente.findUnique({ where: { email: email.toLowerCase() } });
      if (!cliente?.senhaHash || !(await conferirSenha(senha, cliente.senhaHash))) {
        throw naoAutorizado('E-mail ou senha incorretos.');
      }

      const tokens = app.emitirTokens({ sub: cliente.id, papel: 'cliente', nome: cliente.nome });

      return { ...tokens, cliente: { id: cliente.id, nome: cliente.nome, email: cliente.email } };
    },
  );

  app.post('/clientes/refresh', async (req) => {
    const { refreshToken } = z.object({ refreshToken: z.string().min(10) }).parse(req.body);

    let payload;
    try {
      payload = app.lerRefresh(refreshToken);
    } catch {
      throw naoAutorizado('Sessão expirada. Entre novamente.');
    }
    if (payload.papel !== 'cliente') throw naoAutorizado();

    const cliente = await prisma.cliente.findUnique({ where: { id: payload.sub } });
    if (!cliente) throw naoAutorizado();

    return app.emitirTokens({ sub: cliente.id, papel: 'cliente', nome: cliente.nome });
  });

  app.get('/clientes/me', { onRequest: [app.exigirCliente] }, async (req) => {
    const cliente = await prisma.cliente.findUnique({
      where: { id: req.user.sub },
      select: { id: true, nome: true, email: true, cpf: true, telefone: true },
    });
    if (!cliente) throw naoAutorizado();
    return cliente;
  });

  app.put('/clientes/me', { onRequest: [app.exigirCliente] }, async (req) => {
    const dados = z
      .object({
        nome: z.string().min(3).max(120).optional(),
        cpf: z.string().refine(validarCpf, 'CPF inválido.').optional(),
        telefone: z.string().min(10).max(20).optional(),
      })
      .parse(req.body);

    return prisma.cliente.update({
      where: { id: req.user.sub },
      data: {
        ...(dados.nome ? { nome: dados.nome } : {}),
        ...(dados.cpf ? { cpf: somenteDigitos(dados.cpf) } : {}),
        ...(dados.telefone ? { telefone: somenteDigitos(dados.telefone) } : {}),
      },
      select: { id: true, nome: true, email: true, cpf: true, telefone: true },
    });
  });

  app.get('/clientes/me/pedidos', { onRequest: [app.exigirCliente] }, async (req) => {
    const pedidos = await prisma.pedido.findMany({
      where: { clienteId: req.user.sub },
      orderBy: { criadoEm: 'desc' },
      include: incluirPedidoPublico,
    });

    return pedidos.map(montarPedidoPublico);
  });
}
