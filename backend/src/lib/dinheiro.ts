import { Prisma } from '@prisma/client';

/** Converte Decimal do Prisma para number com 2 casas, para serializar em JSON. */
export function paraNumero(valor: Prisma.Decimal | number | null | undefined): number {
  if (valor === null || valor === undefined) return 0;
  return Number(valor);
}

export function arredondar(valor: number): number {
  return Math.round(valor * 100) / 100;
}
