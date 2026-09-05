<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import type { Banner } from '@/api/tipos';

const props = defineProps<{ banners: Banner[] }>();

const atual = ref(0);
let temporizador: ReturnType<typeof setInterval> | null = null;

/** Link para outra página da loja abre pelo router; link externo, como <a>. */
function destino(banner: Banner) {
  if (!banner.linkUrl) return { componente: 'div' as const, props: {} };
  if (banner.linkUrl.startsWith('/')) {
    return { componente: RouterLink, props: { to: banner.linkUrl } };
  }
  return { componente: 'a' as const, props: { href: banner.linkUrl, rel: 'noopener' } };
}

function ir(indice: number) {
  atual.value = (indice + props.banners.length) % props.banners.length;
}

function iniciarRotacao() {
  if (props.banners.length < 2) return;
  temporizador = setInterval(() => ir(atual.value + 1), 6000);
}

function pausarRotacao() {
  if (temporizador) clearInterval(temporizador);
  temporizador = null;
}

onMounted(iniciarRotacao);
onBeforeUnmount(pausarRotacao);
</script>

<template>
  <section
    v-if="banners.length"
    class="relative overflow-hidden bg-neutral-100"
    aria-roledescription="carrossel"
    @mouseenter="pausarRotacao"
    @mouseleave="iniciarRotacao"
  >
    <!-- Mesma proporção dos banners (3:1) em toda largura: no celular o antigo
         16/9 cortava cerca de 20% de cada lado, comendo o texto da peça. -->
    <div class="relative aspect-[3/1]">
      <template v-for="(banner, indice) in banners" :key="banner.id">
        <component
          :is="destino(banner).componente"
          v-show="indice === atual"
          v-bind="destino(banner).props"
          class="absolute inset-0 block"
        >
          <img
            :src="banner.imagemUrl"
            alt=""
            class="h-full w-full object-contain"
            :loading="indice === 0 ? 'eager' : 'lazy'"
          />
        </component>
      </template>
    </div>

    <div v-if="banners.length > 1" class="absolute inset-x-0 bottom-3 flex justify-center gap-2">
      <button
        v-for="(banner, indice) in banners"
        :key="banner.id"
        type="button"
        class="h-2 rounded-full transition-all"
        :class="indice === atual ? 'w-6 bg-white' : 'w-2 bg-white/60'"
        :aria-label="`Ir para o banner ${indice + 1}`"
        @click="ir(indice)"
      />
    </div>
  </section>
</template>
