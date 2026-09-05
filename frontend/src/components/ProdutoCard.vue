<script setup lang="ts">
import { computed } from 'vue';
import type { ProdutoResumo } from '@/api/tipos';
import { moeda } from '@/composables/useFormato';

const props = defineProps<{ produto: ProdutoResumo }>();

const precoFinal = computed(() => props.produto.precoPromocional ?? props.produto.preco);
const temDesconto = computed(
  () => props.produto.precoPromocional !== null && props.produto.precoPromocional < props.produto.preco,
);
const percentualDesconto = computed(() =>
  temDesconto.value
    ? Math.round((1 - (props.produto.precoPromocional ?? 0) / props.produto.preco) * 100)
    : 0,
);
// Parcelamento sem juros é a referência de preço que o cliente de moda espera ver.
const parcela = computed(() => precoFinal.value / 3);
</script>

<template>
  <RouterLink
    :to="{ name: 'produto', params: { slug: produto.slug } }"
    class="group flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white transition hover:shadow-md"
  >
    <div class="relative aspect-[4/5] overflow-hidden bg-neutral-100">
      <img
        v-if="produto.imagens[0]"
        :src="produto.imagens[0]"
        :alt="produto.nome"
        loading="lazy"
        class="h-full w-full object-cover transition duration-300 group-hover:scale-105"
      />
      <div v-else class="flex h-full items-center justify-center text-xs text-neutral-400">
        Sem foto
      </div>

      <span
        v-if="temDesconto"
        class="absolute left-2 top-2 rounded-md bg-primaria px-2 py-1 text-[11px] font-bold text-primaria-contraste"
      >
        -{{ percentualDesconto }}%
      </span>

      <div
        v-if="!produto.emEstoque"
        class="absolute inset-0 flex items-center justify-center bg-white/70 text-sm font-semibold text-neutral-700"
      >
        Esgotado
      </div>
    </div>

    <div class="flex flex-1 flex-col p-3">
      <p class="text-[11px] uppercase tracking-wide text-neutral-500">
        {{ produto.categoria.nome }}
      </p>
      <h3 class="mt-1 line-clamp-2 text-sm font-medium text-neutral-800">{{ produto.nome }}</h3>

      <div class="mt-auto pt-3">
        <p v-if="temDesconto" class="text-xs text-neutral-400 line-through">
          {{ moeda(produto.preco) }}
        </p>
        <p class="text-base font-bold text-neutral-900">{{ moeda(precoFinal) }}</p>
        <p class="text-xs text-neutral-500">3x de {{ moeda(parcela) }} sem juros</p>
      </div>
    </div>
  </RouterLink>
</template>
