<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { http, mensagemDeErro } from '@/api/http';
import type { PedidoPublico } from '@/api/tipos';
import { CORES_STATUS, dataHora, moeda, ROTULOS_STATUS } from '@/composables/useFormato';
import { useAuthStore } from '@/stores/auth';
import LinhaDoTempoPedido from '@/components/LinhaDoTempoPedido.vue';

const auth = useAuthStore();
const router = useRouter();

const pedidos = ref<PedidoPublico[]>([]);
const carregando = ref(true);
const erro = ref('');
const expandido = ref<string | null>(null);

onMounted(async () => {
  try {
    const { data } = await http.get<PedidoPublico[]>('/clientes/me/pedidos');
    pedidos.value = data;
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível carregar seus pedidos.');
  } finally {
    carregando.value = false;
  }
});

function sair() {
  auth.sair();
  void router.push({ name: 'home' });
}
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-10">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold">Olá, {{ auth.usuario?.nome.split(' ')[0] }}</h1>
        <p class="text-sm text-neutral-600">{{ auth.usuario?.email }}</p>
      </div>
      <button type="button" class="btn-secundario" @click="sair">Sair</button>
    </div>

    <h2 class="mt-8 text-sm font-semibold">Meus pedidos</h2>

    <p v-if="carregando" class="mt-4 text-sm text-neutral-500">Carregando...</p>
    <p v-else-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

    <div v-else-if="!pedidos.length" class="cartao mt-4 text-center">
      <p class="text-sm text-neutral-500">Você ainda não fez nenhum pedido.</p>
      <RouterLink :to="{ name: 'home' }" class="btn-primario mt-4">Ver produtos</RouterLink>
    </div>

    <ul v-else class="mt-4 space-y-3">
      <li v-for="pedido in pedidos" :key="pedido.protocolo" class="cartao">
        <button
          type="button"
          class="flex w-full flex-wrap items-center justify-between gap-3 text-left"
          @click="expandido = expandido === pedido.protocolo ? null : pedido.protocolo"
        >
          <div>
            <p class="font-mono text-sm font-bold">{{ pedido.protocolo }}</p>
            <p class="text-xs text-neutral-500">{{ dataHora(pedido.criadoEm) }}</p>
          </div>

          <div class="flex items-center gap-3">
            <span
              class="rounded-full px-3 py-1 text-xs font-semibold"
              :class="CORES_STATUS[pedido.status]"
            >
              {{ ROTULOS_STATUS[pedido.status] }}
            </span>
            <span class="text-sm font-bold">{{ moeda(pedido.total) }}</span>
          </div>
        </button>

        <div v-if="expandido === pedido.protocolo" class="mt-5 border-t border-neutral-200 pt-5">
          <LinhaDoTempoPedido :status="pedido.status" />

          <div v-if="pedido.codigoRastreio" class="mt-5 rounded-lg bg-neutral-50 p-3">
            <p class="text-xs text-neutral-500">Código de rastreio</p>
            <p class="font-mono text-sm font-semibold">{{ pedido.codigoRastreio }}</p>
            <a
              :href="`https://www.melhorrastreio.com.br/rastreio/${pedido.codigoRastreio}`"
              target="_blank"
              rel="noopener"
              class="mt-1 inline-block text-xs underline"
            >
              Rastrear na transportadora
            </a>
          </div>

          <ul class="mt-5 space-y-3">
            <li v-for="(item, indice) in pedido.itens" :key="indice" class="flex gap-3">
              <RouterLink
                :to="{ name: 'produto', params: { slug: item.produtoSlug } }"
                class="h-16 w-14 shrink-0 overflow-hidden rounded bg-neutral-100"
              >
                <img v-if="item.imagem" :src="item.imagem" alt="" class="h-full w-full object-cover" />
              </RouterLink>
              <div class="flex-1 text-sm">
                <p class="font-medium">{{ item.produto }}</p>
                <p class="text-xs text-neutral-500">
                  {{ item.tamanho }} · {{ item.cor }} · {{ item.quantidade }}x
                </p>
              </div>
              <p class="text-sm font-semibold">
                {{ moeda(item.precoUnitario * item.quantidade) }}
              </p>
            </li>
          </ul>

          <dl class="mt-4 space-y-1 border-t border-neutral-200 pt-4 text-sm">
            <div class="flex justify-between">
              <dt class="text-neutral-600">Subtotal</dt>
              <dd>{{ moeda(pedido.subtotal) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-neutral-600">Frete</dt>
              <dd>{{ moeda(pedido.frete) }}</dd>
            </div>
          </dl>
        </div>
      </li>
    </ul>
  </div>
</template>
