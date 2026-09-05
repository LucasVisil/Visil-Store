import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { env } from '../env.js';
import { urlImagem } from '../lib/urlImagem.js';

const CONFIG_ID = 1;

const PADRAO = {
  id: CONFIG_ID,
  nomeLoja: 'Minha Loja',
  logoUrl: null,
  corPrimaria: '#111111',
  corSecundaria: '#F5F5F5',
  whatsapp: null,
  instagram: null,
  cnpj: null,
  politicaTroca: null,
};

/** Sempre existe exatamente uma linha de configuração — a instância atende uma loja só. */
async function obterConfig() {
  const existente = await prisma.lojaConfig.findUnique({ where: { id: CONFIG_ID } });
  if (existente) return existente;
  return prisma.lojaConfig.create({ data: PADRAO });
}

const corpoConfig = z.object({
  nomeLoja: z.string().min(1).max(120),
  // Aceita a URL do Cloudinary e também um arquivo da própria loja (/logo.png).
  logoUrl: urlImagem.nullable().optional(),
  corPrimaria: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor no formato #RRGGBB'),
  corSecundaria: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor no formato #RRGGBB'),
  whatsapp: z.string().max(20).nullable().optional(),
  instagram: z.string().max(60).nullable().optional(),
  cnpj: z.string().max(20).nullable().optional(),
  politicaTroca: z.string().nullable().optional(),
});

export async function rotasConfig(app: FastifyInstance) {
  // Consumido no boot do frontend para aplicar tema, logo e contatos.
  app.get('/config', async () => {
    const config = await obterConfig();
    return {
      nomeLoja: config.nomeLoja,
      logoUrl: config.logoUrl,
      corPrimaria: config.corPrimaria,
      corSecundaria: config.corSecundaria,
      whatsapp: config.whatsapp,
      instagram: config.instagram,
      cnpj: config.cnpj,
      politicaTroca: config.politicaTroca,
      // A public key não é segredo: o Payment Brick precisa dela no navegador.
      mercadoPagoPublicKey: env.MP_PUBLIC_KEY,
    };
  });

  app.get('/admin/config', { onRequest: [app.exigirAdmin] }, async () => obterConfig());

  app.put('/admin/config', { onRequest: [app.exigirAdmin] }, async (req) => {
    const dados = corpoConfig.parse(req.body);
    await obterConfig();
    return prisma.lojaConfig.update({ where: { id: CONFIG_ID }, data: dados });
  });
}

export { obterConfig };
