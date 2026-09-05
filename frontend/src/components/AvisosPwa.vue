<script setup lang="ts">
import { computed, ref } from 'vue';
import { usePwa } from '@/composables/usePwa';

/**
 * Faixa única no rodapé para os três avisos do app instalável:
 * sem conexão, nova versão disponível e convite para instalar.
 * Fica acima da safe area para não sumir sob a barra de gestos do iOS.
 */
const { online, atualizacaoDisponivel, podeInstalar, atualizar, instalar } = usePwa();

const conviteDispensado = ref(sessionStorage.getItem('loja:convite-instalar') === 'dispensado');

const mostrarConvite = computed(() => Boolean(podeInstalar.value) && !conviteDispensado.value);

function dispensarConvite() {
  conviteDispensado.value = true;
  try {
    // Só nesta sessão: se o cliente voltar depois, oferecemos de novo.
    sessionStorage.setItem('loja:convite-instalar', 'dispensado');
  } catch {
    // Navegação privada pode bloquear; o estado em memória já resolve.
  }
}
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-3"
    style="padding-bottom: calc(0.75rem + env(safe-area-inset-bottom))"
  >
    <p
      v-if="!online"
      class="pointer-events-auto rounded-full bg-neutral-900 px-4 py-2 text-xs font-medium text-white shadow-lg"
      role="status"
    >
      Você está sem conexão. Navegue no que já foi carregado; pedidos precisam de internet.
    </p>

    <div
      v-if="atualizacaoDisponivel"
      class="pointer-events-auto flex items-center gap-3 rounded-full bg-neutral-900 py-2 pl-4 pr-2 text-xs text-white shadow-lg"
      role="status"
    >
      <span>Nova versão da loja disponível.</span>
      <button
        type="button"
        class="rounded-full bg-white px-3 py-1.5 font-semibold text-neutral-900"
        @click="atualizar"
      >
        Atualizar
      </button>
    </div>

    <div
      v-if="mostrarConvite"
      class="pointer-events-auto flex items-center gap-3 rounded-full bg-primaria py-2 pl-4 pr-2 text-xs text-primaria-contraste shadow-lg"
    >
      <span>Instale a loja no seu aparelho.</span>
      <button
        type="button"
        class="rounded-full bg-white/20 px-3 py-1.5 font-semibold"
        @click="instalar"
      >
        Instalar
      </button>
      <button
        type="button"
        class="px-2 opacity-70"
        aria-label="Dispensar convite de instalação"
        @click="dispensarConvite"
      >
        ✕
      </button>
    </div>
  </div>
</template>
