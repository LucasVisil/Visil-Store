// Marcas de acentuação que o NFD separa das letras (U+0300 a U+036F).
const ACENTOS_SEPARADOS = /[\u0300-\u036f]/g;

/** Transforma "Camiseta Oversized Preta" em "camiseta-oversized-preta". */
export function gerarSlug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(ACENTOS_SEPARADOS, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
