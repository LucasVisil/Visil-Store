<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { http, mensagemDeErro } from '@/api/http';
import type { ResumoDashboard } from '@/api/tipos';
import { CORES_STATUS, dataHora, moeda, ROTULOS_STATUS } from '@/composables/useFormato';

const resumo = ref<ResumoDashboard | null>(null);
const carregando = ref(true);
const erro = ref('');

onMounted(async () => {
  try {
    const { data } = await http.get<ResumoDashboard>('/admin/dashboard');
    resumo.value = data;
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível carregar o painel.');
  } finally {
    carregando.value = false;
  }
});
</script>

<template>
  <div>
    <h1 class="text-lg font-bold">Visão geral</h1>

    <p v-if="carregando" class="mt-6 text-sm text-neutral-500">Carregando...</p>
    <p v-else-if="erro" class="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

    <template v-else-if="resumo">
      <div class="mt-6 grid gap-4 sm:grid-cols-3">
        <RouterLink
          :to="{ name: 'admin-pedidos', query: { status: 'PENDENTE' } }"
          class="cartao transition hover:shadow-md"
        >
          <p class="text-xs uppercase tracking-wide text-neutral-500">Aguardando pagamento</p>
          <p class="mt-2 text-3xl font-bold">{{ resumo.pedidosPendentes }}</p>
        </RouterLink>

        <RouterLink
          :to="{ name: 'admin-pedidos', query: { status: 'PAGO' } }"
          class="cartao transition hover:shadow-md"
        >
          <p class="text-xs uppercase tracking-wide text-neutral-500">A separar / enviar</p>
          <p class="mt-2 text-3xl font-bold">{{ resumo.pedidosASeparar }}</p>
        </RouterLink>

        <div class="cartao">
          <p class="text-xs uppercase tracking-wide text-neutral-500">Vendas de hoje</p>
          <p class="mt-2 text-3xl font-bold">{{ moeda(resumo.vendasHoje.valor) }}</p>
          <p class="text-xs text-neutral-500">{{ resumo.vendasHoje.quantidade }} pedido(s)</p>
        </div>
      </div>

      <section v-if="resumo.alertaEstoqueBaixo.length" class="cartao mt-6 border-amber-300 bg-amber-50">
        <h2 class="flex items-center gap-2 text-sm font-semibold text-amber-900">
          <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
          </svg>
          Estoque baixo ({{ resumo.alertaEstoqueBaixo.length }})
        </h2>

        <div class="mt-3 overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="text-xs uppercase text-amber-800">
              <tr>
                <th class="py-1 pr-4">Produto</th>
                <th class="py-1 pr-4">Variação</th>
                <th class="py-1 pr-4">SKU</th>
                <th class="py-1 text-right">Disponível</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="variacao in resumo.alertaEstoqueBaixo"
                :key="variacao.variacaoId"
                class="border-t border-amber-200"
              >
                <td class="py-2 pr-4">
                  <RouterLink
                    :to="{ name: 'admin-produto-editar', params: { id: variacao.produtoId } }"
                    class="font-medium underline"
                  >
                    {{ variacao.produto }}
                  </RouterLink>
                </td>
                <td class="py-2 pr-4">{{ variacao.tamanho }} · {{ variacao.cor }}</td>
                <td class="py-2 pr-4 font-mono text-xs">{{ variacao.sku }}</td>
                <td class="py-2 text-right font-bold" :class="variacao.disponivel === 0 && 'text-red-700'">
                  {{ variacao.disponivel }}
                  <span class="font-normal text-amber-700">/ mín. {{ variacao.estoqueMinimo }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="cartao mt-6">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold">Últimos pedidos</h2>
          <RouterLink :to="{ name: 'admin-pedidos' }" class="text-xs underline">Ver todos</RouterLink>
        </div>

        <p v-if="!resumo.ultimosPedidos.length" class="mt-4 text-sm text-neutral-500">
          Nenhum pedido ainda.
        </p>

        <div v-else class="mt-3 overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="text-xs uppercase text-neutral-500">
              <tr>
                <th class="py-1 pr-4">Protocolo</th>
                <th class="py-1 pr-4">Cliente</th>
                <th class="py-1 pr-4">Data</th>
                <th class="py-1 pr-4">Status</th>
                <th class="py-1 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="pedido in resumo.ultimosPedidos" :key="pedido.id" class="border-t border-neutral-100">
                <td class="py-2 pr-4">
                  <RouterLink
                    :to="{ name: 'admin-pedido', params: { id: pedido.id } }"
                    class="font-mono text-xs font-medium underline"
                  >
                    {{ pedido.protocolo }}
                  </RouterLink>
                </td>
                <td class="py-2 pr-4">{{ pedido.nomeCliente }}</td>
                <td class="py-2 pr-4 text-xs text-neutral-500">{{ dataHora(pedido.criadoEm) }}</td>
                <td class="py-2 pr-4">
                  <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="CORES_STATUS[pedido.status]">
                    {{ ROTULOS_STATUS[pedido.status] }}
                  </span>
                </td>
                <td class="py-2 text-right font-semibold">{{ moeda(pedido.total) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
