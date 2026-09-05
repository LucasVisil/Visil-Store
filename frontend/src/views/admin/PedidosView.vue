<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { http, mensagemDeErro } from '@/api/http';
import type { PedidoAdminResumo, StatusPedido } from '@/api/tipos';
import { CORES_STATUS, dataHora, moeda, ROTULOS_STATUS } from '@/composables/useFormato';

const route = useRoute();
const router = useRouter();

const pedidos = ref<PedidoAdminResumo[]>([]);
const carregando = ref(true);
const erro = ref('');
const busca = ref('');
const pagina = ref(1);
const totalPaginas = ref(1);
const total = ref(0);

const filtros: { valor: StatusPedido | ''; rotulo: string }[] = [
  { valor: '', rotulo: 'Todos' },
  { valor: 'PENDENTE', rotulo: 'Aguardando pagamento' },
  { valor: 'PAGO', rotulo: 'Pagos' },
  { valor: 'SEPARACAO', rotulo: 'Em separação' },
  { valor: 'ENVIADO', rotulo: 'Enviados' },
  { valor: 'ENTREGUE', rotulo: 'Entregues' },
  { valor: 'CANCELADO', rotulo: 'Cancelados' },
];

const statusAtivo = ref<StatusPedido | ''>((route.query.status as StatusPedido) ?? '');

async function carregar() {
  carregando.value = true;
  erro.value = '';
  try {
    const { data } = await http.get<{
      itens: PedidoAdminResumo[];
      total: number;
      totalPaginas: number;
    }>('/admin/pedidos', {
      params: {
        status: statusAtivo.value || undefined,
        busca: busca.value || undefined,
        pagina: pagina.value,
        porPagina: 20,
      },
    });
    pedidos.value = data.itens;
    total.value = data.total;
    totalPaginas.value = data.totalPaginas;
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível carregar os pedidos.');
  } finally {
    carregando.value = false;
  }
}

function filtrar(status: StatusPedido | '') {
  statusAtivo.value = status;
  pagina.value = 1;
  void router.replace({ query: status ? { status } : {} });
  void carregar();
}

watch(() => route.query.status, (valor) => {
  statusAtivo.value = (valor as StatusPedido) ?? '';
  void carregar();
});

onMounted(carregar);
</script>

<template>
  <div>
    <h1 class="text-lg font-bold">Pedidos</h1>

    <div class="mt-4 flex flex-wrap gap-2">
      <button
        v-for="filtro in filtros"
        :key="filtro.valor"
        type="button"
        class="rounded-full px-3 py-1.5 text-xs font-semibold transition"
        :class="
          statusAtivo === filtro.valor
            ? 'bg-primaria text-primaria-contraste'
            : 'bg-white text-neutral-600 ring-1 ring-neutral-200 hover:bg-neutral-100'
        "
        @click="filtrar(filtro.valor)"
      >
        {{ filtro.rotulo }}
      </button>
    </div>

    <form class="mt-4 flex max-w-md gap-2" @submit.prevent="((pagina = 1), carregar())">
      <input v-model="busca" class="campo" type="search" placeholder="Protocolo, nome ou e-mail" />
      <button type="submit" class="btn-secundario">Buscar</button>
    </form>

    <p v-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>
    <p v-if="carregando" class="mt-6 text-sm text-neutral-500">Carregando...</p>

    <p v-else-if="!pedidos.length" class="cartao mt-6 text-center text-sm text-neutral-500">
      Nenhum pedido neste filtro.
    </p>

    <template v-else>
      <p class="mt-6 text-xs text-neutral-500">{{ total }} pedido(s)</p>

      <div class="cartao mt-2 overflow-x-auto p-0">
        <table class="w-full text-left text-sm">
          <thead class="bg-neutral-50 text-xs uppercase text-neutral-500">
            <tr>
              <th class="px-4 py-3">Protocolo</th>
              <th class="px-4 py-3">Cliente</th>
              <th class="px-4 py-3">Data</th>
              <th class="px-4 py-3">Pagamento</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="pedido in pedidos"
              :key="pedido.id"
              class="cursor-pointer border-t border-neutral-100 hover:bg-neutral-50"
              @click="router.push({ name: 'admin-pedido', params: { id: pedido.id } })"
            >
              <td class="px-4 py-3 font-mono text-xs font-medium">{{ pedido.protocolo }}</td>
              <td class="px-4 py-3">
                {{ pedido.nomeCliente }}
                <span class="block text-xs text-neutral-500">{{ pedido.totalItens }} item(ns)</span>
              </td>
              <td class="px-4 py-3 text-xs text-neutral-500">{{ dataHora(pedido.criadoEm) }}</td>
              <td class="px-4 py-3 text-xs">
                <span v-if="pedido.pagamento" class="capitalize">
                  {{ pedido.pagamento.metodo }} · {{ pedido.pagamento.status }}
                </span>
                <span v-else class="text-neutral-400">—</span>
              </td>
              <td class="px-4 py-3">
                <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="CORES_STATUS[pedido.status]">
                  {{ ROTULOS_STATUS[pedido.status] }}
                </span>
              </td>
              <td class="px-4 py-3 text-right font-semibold">{{ moeda(pedido.total) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <nav v-if="totalPaginas > 1" class="mt-6 flex items-center justify-center gap-3">
        <button
          type="button"
          class="btn-secundario px-3 py-2"
          :disabled="pagina <= 1"
          @click="((pagina -= 1), carregar())"
        >
          Anterior
        </button>
        <span class="text-sm text-neutral-600">{{ pagina }} de {{ totalPaginas }}</span>
        <button
          type="button"
          class="btn-secundario px-3 py-2"
          :disabled="pagina >= totalPaginas"
          @click="((pagina += 1), carregar())"
        >
          Próxima
        </button>
      </nav>
    </template>
  </div>
</template>
