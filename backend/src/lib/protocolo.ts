import { randomInt } from 'node:crypto';

/**
 * Protocolo legivel para o cliente consultar o pedido sem cadastro.
 * Formato: AAAAMMDD-XXXXXX (ex.: 20260904-4K2J9Q)
 */
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem I, O, 0, 1

export function gerarProtocolo(): string {
  const hoje = new Date();
  const data = [
    hoje.getFullYear(),
    String(hoje.getMonth() + 1).padStart(2, '0'),
    String(hoje.getDate()).padStart(2, '0'),
  ].join('');

  let sufixo = '';
  for (let i = 0; i < 6; i++) sufixo += ALFABETO[randomInt(ALFABETO.length)];

  return `${data}-${sufixo}`;
}
