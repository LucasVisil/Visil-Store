import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { assinarUpload } from '../services/cloudinary.js';

/**
 * O navegador envia o arquivo direto para o Cloudinary usando esta assinatura.
 * Nenhuma imagem passa pelo backend nem vira base64 no banco.
 */
export async function rotasUploads(app: FastifyInstance) {
  app.post('/admin/uploads/assinatura', { onRequest: [app.exigirAdmin] }, async (req) => {
    const { pasta } = z
      .object({ pasta: z.enum(['produtos', 'banners', 'loja']).default('produtos') })
      .parse(req.body ?? {});

    return assinarUpload(`loja/${pasta}`);
  });
}
