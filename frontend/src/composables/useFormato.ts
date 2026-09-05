import type { StatusPedido } from '@/api/tipos';

const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function moeda(valor: number | null | undefined): string {
  return formatadorMoeda.format(valor ?? 0);
}

export function data(valor: string | Date): string {
  return new Date(valor).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function dataHora(valor: string | Date): string {
  return new Date(valor).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function cep(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 8);
  return digitos.length > 5 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos;
}

export function cpf(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

export function telefone(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 10) return d.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').trim();
  return d.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3').trim();
}

export const ROTULOS_STATUS: Record<StatusPedido, string> = {
  PENDENTE: 'Aguardando pagamento',
  PAGO: 'Pagamento confirmado',
  SEPARACAO: 'Em separação',
  ENVIADO: 'Enviado',
  ENTREGUE: 'Entregue',
  CANCELADO: 'Cancelado',
};

export const CORES_STATUS: Record<StatusPedido, string> = {
  PENDENTE: 'bg-amber-100 text-amber-800',
  PAGO: 'bg-emerald-100 text-emerald-800',
  SEPARACAO: 'bg-sky-100 text-sky-800',
  ENVIADO: 'bg-indigo-100 text-indigo-800',
  ENTREGUE: 'bg-neutral-200 text-neutral-800',
  CANCELADO: 'bg-red-100 text-red-800',
};

/** Etapas mostradas na linha do tempo do pedido, na ordem em que acontecem. */
export const ETAPAS_PEDIDO: StatusPedido[] = [
  'PENDENTE',
  'PAGO',
  'SEPARACAO',
  'ENVIADO',
  'ENTREGUE',
];
