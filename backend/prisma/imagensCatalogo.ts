import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ProdutoSemente } from './catalogo.js';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '..', '..');

/** Fotos originais entregues pelo lojista, ainda com o nome do fornecedor. */
const ORIGEM = join(RAIZ, 'catalogo');
/** Onde o Vite (dev) e a CDN (build) servem as fotos publicadas. */
const DESTINO = join(RAIZ, 'frontend', 'public', 'catalogo');
/** Prefixo da URL pública — as fotos ficam no mesmo domínio da loja. */
const BASE_URL = '/catalogo';

/** `28967_polo-..._m3_639051172.webp` → 3, para ordenar as fotos de um produto. */
function ordemDaFoto(arquivo: string): number {
  const achado = arquivo.match(/_m(\d+)_/);
  return achado ? Number(achado[1]) : 0;
}

function fotosDaOrigem(codigo: string): string[] {
  if (!existsSync(ORIGEM)) return [];
  return readdirSync(ORIGEM)
    .filter((arquivo) => arquivo.startsWith(`${codigo}_`) && arquivo.endsWith('.webp'))
    .sort((a, b) => ordemDaFoto(a) - ordemDaFoto(b));
}

function fotosJaPublicadas(slug: string): string[] {
  if (!existsSync(DESTINO)) return [];
  return readdirSync(DESTINO)
    .filter((arquivo) => new RegExp(`^${slug}-\\d+\\.webp$`).test(arquivo))
    .sort((a, b) => Number(a.match(/-(\d+)\.webp$/)?.[1]) - Number(b.match(/-(\d+)\.webp$/)?.[1]));
}

/**
 * Copia as fotos de `catalogo/` para `frontend/public/catalogo/` renomeando-as
 * para `<slug>-1.webp`, `<slug>-2.webp`... e devolve as URLs por slug.
 *
 * É idempotente: só copia o que ainda não existe ou mudou de tamanho. Se a
 * pasta de origem não estiver por perto (deploy, CI), reaproveita o que já
 * está publicado em vez de falhar — assim o seed roda igual em produção.
 */
export function publicarImagensCatalogo(
  produtos: ProdutoSemente[],
): Map<string, string[]> {
  const porSlug = new Map<string, string[]>();
  let copiadas = 0;

  if (existsSync(ORIGEM)) mkdirSync(DESTINO, { recursive: true });

  for (const produto of produtos) {
    const originais = fotosDaOrigem(produto.origem);

    if (originais.length === 0) {
      const publicadas = fotosJaPublicadas(produto.slug);
      if (publicadas.length) {
        porSlug.set(
          produto.slug,
          publicadas.map((arquivo) => `${BASE_URL}/${arquivo}`),
        );
      }
      continue;
    }

    const urls = originais.map((arquivo, indice) => {
      const nomeFinal = `${produto.slug}-${indice + 1}.webp`;
      const de = join(ORIGEM, arquivo);
      const para = join(DESTINO, nomeFinal);

      const precisaCopiar =
        !existsSync(para) || statSync(para).size !== statSync(de).size;
      if (precisaCopiar) {
        copyFileSync(de, para);
        copiadas += 1;
      }

      return `${BASE_URL}/${nomeFinal}`;
    });

    porSlug.set(produto.slug, urls);
  }

  const total = [...porSlug.values()].reduce((soma, urls) => soma + urls.length, 0);
  console.info(
    `Imagens do catálogo: ${total} disponíveis em frontend/public/catalogo (${copiadas} copiadas agora).`,
  );

  return porSlug;
}
