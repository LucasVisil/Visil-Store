<script setup lang="ts">
import { computed } from 'vue';
import type { StatusPedido } from '@/api/tipos';
import { ETAPAS_PEDIDO, ROTULOS_STATUS } from '@/composables/useFormato';

const props = defineProps<{ status: StatusPedido }>();

const indiceAtual = computed(() => ETAPAS_PEDIDO.indexOf(props.status));
const cancelado = computed(() => props.status === 'CANCELADO');
</script>

<template>
  <div>
    <p v-if="cancelado" class="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
      Este pedido foi cancelado. Se o pagamento chegou a ser feito, o estorno é automático.
    </p>

    <ol v-else class="flex items-start">
      <li
        v-for="(etapa, indice) in ETAPAS_PEDIDO"
        :key="etapa"
        class="relative flex flex-1 flex-col items-center text-center"
      >
        <span
          v-if="indice > 0"
          class="absolute left-0 top-3 h-0.5 w-1/2 -translate-x-1/2"
          :class="indice <= indiceAtual ? 'bg-primaria' : 'bg-neutral-200'"
        />
        <span
          v-if="indice < ETAPAS_PEDIDO.length - 1"
          class="absolute right-0 top-3 h-0.5 w-1/2 translate-x-1/2"
          :class="indice < indiceAtual ? 'bg-primaria' : 'bg-neutral-200'"
        />

        <span
          class="relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-bold"
          :class="
            indice <= indiceAtual
              ? 'border-primaria bg-primaria text-primaria-contraste'
              : 'border-neutral-300 bg-white text-neutral-400'
          "
        >
          {{ indice + 1 }}
        </span>

        <span
          class="mt-2 px-1 text-[11px] leading-tight"
          :class="indice <= indiceAtual ? 'font-semibold text-neutral-800' : 'text-neutral-400'"
        >
          {{ ROTULOS_STATUS[etapa] }}
        </span>
      </li>
    </ol>
  </div>
</template>
