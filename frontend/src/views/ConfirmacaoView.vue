<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { http, mensagemDeErro } from '@/api/http';
import type { RespostaPagamento, StatusPedido } from '@/api/tipos';
import { moeda, ROTULOS_STATUS } from '@/composables/useFormato';

const route = useRoute();
const protocolo = route.params.protocolo as string;

const statusPedido = ref<StatusPedido>('PENDENTE');
const pagamento = ref<RespostaPagamento | null>(null);
const erro = ref('');
const copiado = ref(false);

let sondagem: ReturnType<typeof setInterval> | null = null;

const pago = computed(() => statusPedido.value !== 'PENDENTE' && statusPedido.value !== 'CANCELADO');

async function consultar() {
  try {
    const { data } = await http.get<{ statusPedido: StatusPedido; pagamento: RespostaPagamento | null }>(
      `/pagamentos/${protocolo}`,
    );
    statusPedido.value = data.statusPedido;
    pagamento.value = data.pagamento;

    // Confirmado pelo webhook: não há mais o que sondar.
    if (data.statusPedido !== 'PENDENTE' && sondagem) {
      clearInterval(sondagem);
      sondagem = null;
    }
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível consultar o pedido.');
  }
}

async function copiarPix() {
  if (!pagamento.value?.qrCode) return;
  try {
    await navigator.clipboard.writeText(pagamento.value.qrCode);
    copiado.value = true;
    setTimeout(() => (copiado.value = false), 2500);
  } catch {
    erro.value = 'Não foi possível copiar. Selecione o código manualmente.';
  }
}

onMounted(async () => {
  await consultar();
  // O status só muda quando o webhook do Mercado Pago confirma: sondamos a cada 5s.
  sondagem = setInterval(consultar, 5000);
});

onBeforeUnmount(() => {
  if (sondagem) clearInterval(sondagem);
});
</script>

<template>
  <div class="mx-auto max-w-2xl px-4 py-12">
    <div class="text-center">
      <div
        class="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
        :class="pago ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'"
      >
        <svg class="h-7 w-7" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path v-if="pago" stroke-linecap="round" stroke-linejoin="round" d="m5 13 4 4L19 7" />
          <path v-else stroke-linecap="round" d="M12 8v5l3 2" />
        </svg>
      </div>

      <h1 class="mt-4 text-xl font-bold">
        {{ pago ? 'Pagamento confirmado!' : 'Pedido registrado' }}
      </h1>
      <p class="mt-2 text-sm text-neutral-600">
        Guarde seu protocolo para acompanhar o pedido a qualquer momento.
      </p>

      <p class="mt-4 inline-block rounded-lg bg-neutral-100 px-4 py-2 font-mono text-lg font-bold">
        {{ protocolo }}
      </p>

      <p class="mt-3 text-sm text-neutral-500">
        Status atual: <strong>{{ ROTULOS_STATUS[statusPedido] }}</strong>
      </p>
    </div>

    <p v-if="erro" class="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

    <!-- Pix -->
    <section v-if="pagamento?.metodo === 'pix' && !pago" class="cartao mt-8">
      <h2 class="text-sm font-semibold">Pague com Pix para liberar seu pedido</h2>

      <img
        v-if="pagamento.qrCodeBase64"
        :src="`data:image/png;base64,${pagamento.qrCodeBase64}`"
        alt="QR Code do Pix"
        class="mx-auto mt-4 h-56 w-56"
      />

      <div v-if="pagamento.qrCode" class="mt-4">
        <p class="rotulo">Pix copia e cola</p>
        <textarea
          readonly
          rows="3"
          class="campo font-mono text-xs"
          :value="pagamento.qrCode"
        />
        <button type="button" class="btn-primario mt-2 w-full" @click="copiarPix">
          {{ copiado ? 'Código copiado!' : 'Copiar código Pix' }}
        </button>
      </div>

      <p class="mt-4 text-xs text-neutral-500">
        Esta página atualiza sozinha assim que o pagamento for confirmado. O estoque fica reservado
        por 15 minutos.
      </p>
    </section>

    <!-- Boleto -->
    <section v-else-if="pagamento?.metodo === 'boleto' && !pago" class="cartao mt-8">
      <h2 class="text-sm font-semibold">Boleto gerado</h2>
      <p class="mt-2 text-sm text-neutral-600">
        A compensação de boleto leva até 3 dias úteis. Seu pedido é separado assim que o pagamento
        for confirmado.
      </p>
      <a
        v-if="pagamento.linkBoleto"
        :href="pagamento.linkBoleto"
        target="_blank"
        rel="noopener"
        class="btn-primario mt-4 w-full"
      >
        Abrir boleto
      </a>
    </section>

    <!-- Cartão em análise -->
    <section v-else-if="!pago" class="cartao mt-8">
      <h2 class="text-sm font-semibold">Aguardando confirmação</h2>
      <p class="mt-2 text-sm text-neutral-600">
        Estamos aguardando a confirmação do seu pagamento. Isso costuma levar poucos segundos —
        esta página se atualiza sozinha.
      </p>
    </section>

    <div class="mt-8 flex flex-col gap-3 sm:flex-row">
      <RouterLink
        :to="{ name: 'rastrear', query: { protocolo } }"
        class="btn-secundario flex-1"
      >
        Acompanhar pedido
      </RouterLink>
      <RouterLink :to="{ name: 'home' }" class="btn-primario flex-1">
        Continuar comprando
      </RouterLink>
    </div>
  </div>
</template>
