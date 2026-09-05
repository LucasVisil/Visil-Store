<script setup lang="ts">
import { useCarrinhoStore } from '@/stores/carrinho';
import { moeda } from '@/composables/useFormato';

const carrinho = useCarrinhoStore();
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-8">
    <h1 class="text-xl font-bold">Sacola</h1>

    <div v-if="carrinho.vazio" class="py-20 text-center">
      <p class="text-sm text-neutral-500">Sua sacola está vazia.</p>
      <RouterLink :to="{ name: 'home' }" class="btn-primario mt-4">Ver produtos</RouterLink>
    </div>

    <div v-else class="mt-6 grid gap-8 lg:grid-cols-[1fr_320px]">
      <ul class="space-y-4">
        <li
          v-for="item in carrinho.itens"
          :key="item.variacaoProdutoId"
          class="flex gap-4 rounded-xl border border-neutral-200 p-3"
        >
          <RouterLink
            :to="{ name: 'produto', params: { slug: item.produtoSlug } }"
            class="h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-neutral-100"
          >
            <img v-if="item.imagem" :src="item.imagem" :alt="item.nome" class="h-full w-full object-cover" />
          </RouterLink>

          <div class="flex flex-1 flex-col">
            <RouterLink
              :to="{ name: 'produto', params: { slug: item.produtoSlug } }"
              class="text-sm font-medium hover:text-primaria"
            >
              {{ item.nome }}
            </RouterLink>
            <p class="mt-0.5 text-xs text-neutral-500">
              Tamanho {{ item.tamanho }} · Cor {{ item.cor }}
            </p>

            <div class="mt-auto flex items-center justify-between pt-2">
              <div class="flex items-center rounded-lg border border-neutral-300">
                <button
                  type="button"
                  class="px-2.5 py-1 text-lg"
                  aria-label="Diminuir quantidade"
                  @click="carrinho.alterarQuantidade(item.variacaoProdutoId, item.quantidade - 1)"
                >
                  −
                </button>
                <span class="w-8 text-center text-sm">{{ item.quantidade }}</span>
                <button
                  type="button"
                  class="px-2.5 py-1 text-lg"
                  aria-label="Aumentar quantidade"
                  :disabled="item.quantidade >= item.disponivel"
                  @click="carrinho.alterarQuantidade(item.variacaoProdutoId, item.quantidade + 1)"
                >
                  +
                </button>
              </div>

              <p class="text-sm font-semibold">{{ moeda(item.precoUnitario * item.quantidade) }}</p>
            </div>
          </div>

          <button
            type="button"
            class="self-start p-1 text-neutral-400 hover:text-red-600"
            aria-label="Remover item"
            @click="carrinho.remover(item.variacaoProdutoId)"
          >
            <svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </li>
      </ul>

      <aside class="h-fit lg:sticky lg:top-24">
        <div class="cartao">
          <h2 class="text-sm font-semibold">Resumo</h2>

          <dl class="mt-4 space-y-2 text-sm">
            <div class="flex justify-between">
              <dt class="text-neutral-600">Subtotal ({{ carrinho.totalItens }} itens)</dt>
              <dd class="font-medium">{{ moeda(carrinho.subtotal) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-neutral-600">Frete</dt>
              <dd class="text-neutral-500">calculado no checkout</dd>
            </div>
          </dl>

          <RouterLink :to="{ name: 'checkout' }" class="btn-primario mt-5 w-full">
            Finalizar compra
          </RouterLink>
          <RouterLink :to="{ name: 'home' }" class="btn-secundario mt-2 w-full">
            Continuar comprando
          </RouterLink>
        </div>
      </aside>
    </div>
  </div>
</template>
