import { z } from 'zod';

/**
 * Aceita tanto a URL absoluta que o Cloudinary devolve quanto um caminho
 * servido pela própria loja (`/catalogo/camiseta-1.webp`, `/banners/x.svg`),
 * usado pelas imagens que vêm junto com a instalação.
 */
export const urlImagem = z
  .string()
  .min(1)
  .max(2048)
  .refine(
    (valor) => /^https?:\/\//.test(valor) || /^\/[^/\\]/.test(valor),
    'Informe uma URL http(s) ou um caminho da própria loja começando com "/".',
  );
