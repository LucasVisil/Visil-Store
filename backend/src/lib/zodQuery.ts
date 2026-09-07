import { z } from 'zod';

/**
 * Booleano vindo de query string.
 *
 * `z.coerce.boolean()` não serve aqui: ele faz `Boolean(valor)`, e `Boolean('false')`
 * é `true` — ou seja, qualquer texto vira verdadeiro, inclusive o texto "false".
 * Só 'true' e '1' contam como sim.
 */
function interpretar(valor: unknown): boolean {
  return valor === true || valor === 'true' || valor === '1';
}

/** Ausente vira `false`. Para flags do tipo "confirmar a operação". */
export const booleanoDaQuery = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform(interpretar);

/** Ausente continua `undefined`, para diferenciar "não filtrar" de "filtrar por false". */
export const booleanoOpcionalDaQuery = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((valor) => (valor === undefined ? undefined : interpretar(valor)));
