/**
 * Publica as fotos de `catalogo/` em `frontend/public/catalogo/` sem tocar no
 * banco. Útil quando o lojista troca as fotos de um produto que já existe:
 *
 *   npm run catalogo:imagens
 *
 * Depois basta rodar `npm run seed` para as URLs novas entrarem no banco.
 */
import { produtos } from './catalogo.js';
import { publicarImagensCatalogo } from './imagensCatalogo.js';

publicarImagensCatalogo(produtos);
