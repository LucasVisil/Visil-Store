<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { http, mensagemDeErro } from '@/api/http';
import type { PedidoPublico } from '@/api/tipos';
import { dataHora, moeda, ROTULOS_STATUS } from '@/composables/useFormato';
import LinhaDoTempoPedido from '@/components/LinhaDoTempoPedido.vue';

const route = useRoute();

const formulario = reactive({ protocolo: '', identificacao: '' });
const pedido = ref<PedidoPublico | null>(null);
const carregando = ref(false);
const erro = ref('');

/** O mesmo campo aceita e-mail ou CPF — menos fricção para quem comprou sem cadastro. */
function paramsDeIdentificacao() {
  const valor = formulario.identificacao.trim();
  return valor.includes('@')
    ? { email: valor.toLowerCase() }
    : { cpf: valor.replace(/\D/g, '') };
}

async function consultar() {
  if (!formulario.protocolo.trim() || !formulario.identificacao.trim()) {
    erro.value = 'Informe o protocolo e o e-mail ou CPF usado na compra.';
    return;
  }

  carregando.value = true;
  erro.value = '';
  pedido.value = null;

  try {
    const { data } = await http.get<PedidoPublico>('/pedidos/rastrear', {
      params: { protocolo: formulario.protocolo.trim(), ...paramsDeIdentificacao() },
    });
    pedido.value = data;
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Pedido não encontrado. Confira o protocolo e os dados.');
  } finally {
    carregando.value = false;
  }
}

onMounted(() => {
  const protocolo = route.query.protocolo as string | undefined;
  if (protocolo) formulario.protocolo = protocolo;
});
</script>

<template>
  <div class="mx-auto max-w-2xl px-4 py-10">
    <h1 class="text-xl font-bold">Acompanhar pedido</h1>
    <p class="mt-1 text-sm text-neutral-600">
      Use o protocolo enviado por e-mail junto com o e-mail ou CPF da compra.
    </p>

    <form class="cartao mt-6 space-y-4" @submit.prevent="consultar">
      <div>
        <label class="rotulo" for="protocolo">Protocolo</label>
        <input
          id="protocolo"
          v-model="formulario.protocolo"
          class="campo font-mono uppercase"
          placeholder="20260904-4K2J9Q"
        />
      </div>

      <div>
        <label class="rotulo" for="identificacao">E-mail ou CPF</label>
        <input
          id="identificacao"
          v-model="formulario.identificacao"
          class="campo"
          placeholder="voce@email.com"
        />
      </div>

      <button type="submit" class="btn-primario w-full" :disabled="carregando">
        {{ carregando ? 'Consultando...' : 'Consultar pedido' }}
      </button>
    </form>

    <p v-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

    <section v-if="pedido" class="cartao mt-8">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p class="font-mono text-sm font-bold">{{ pedido.protocolo }}</p>
          <p class="text-xs text-neutral-500">Feito em {{ dataHora(pedido.criadoEm) }}</p>
        </div>
        <span class="rounded-full bg-neutral-100 px-3 py-1 text-xs font-semibold">
          {{ ROTULOS_STATUS[pedido.status] }}
        </span>
      </div>

      <div class="mt-6">
        <LinhaDoTempoPedido :status="pedido.status" />
      </div>

      <div v-if="pedido.codigoRastreio" class="mt-6 rounded-lg bg-neutral-50 p-3">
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

      <ul class="mt-6 space-y-3 border-t border-neutral-200 pt-4">
        <li v-for="(item, indice) in pedido.itens" :key="indice" class="flex gap-3">
          <div class="h-16 w-14 shrink-0 overflow-hidden rounded bg-neutral-100">
            <img v-if="item.imagem" :src="item.imagem" alt="" class="h-full w-full object-cover" />
          </div>
          <div class="flex-1 text-sm">
            <p class="font-medium">{{ item.produto }}</p>
            <p class="text-xs text-neutral-500">
              {{ item.tamanho }} · {{ item.cor }} · {{ item.quantidade }}x
            </p>
          </div>
          <p class="text-sm font-semibold">{{ moeda(item.precoUnitario * item.quantidade) }}</p>
        </li>
      </ul>

      <dl class="mt-4 space-y-1 border-t border-neutral-200 pt-4 text-sm">
        <div class="flex justify-between">
          <dt class="text-neutral-600">Subtotal</dt>
          <dd>{{ moeda(pedido.subtotal) }}</dd>
        </div>
        <div class="flex justify-between">
          <dt class="text-neutral-600">
            Frete<span v-if="pedido.freteServico"> ({{ pedido.freteServico }})</span>
          </dt>
          <dd>{{ moeda(pedido.frete) }}</dd>
        </div>
        <div class="flex justify-between pt-1 text-base font-bold">
          <dt>Total</dt>
          <dd>{{ moeda(pedido.total) }}</dd>
        </div>
      </dl>

      <p class="mt-4 text-xs text-neutral-500">
        Entrega para {{ pedido.entrega.cidade }}/{{ pedido.entrega.uf }}
      </p>
    </section>
  </div>
</template>
