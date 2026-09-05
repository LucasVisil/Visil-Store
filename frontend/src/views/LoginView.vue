<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { mensagemDeErro } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

const formulario = reactive({ email: '', senha: '' });
const erro = ref('');
const enviando = ref(false);

async function entrar() {
  enviando.value = true;
  erro.value = '';
  try {
    await auth.entrar(formulario.email, formulario.senha);
    const destino = (route.query.destino as string) ?? { name: 'minha-conta' };
    await router.replace(destino as never);
  } catch (e) {
    erro.value = mensagemDeErro(e, 'E-mail ou senha incorretos.');
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-md px-4 py-12">
    <h1 class="text-xl font-bold">Entrar</h1>
    <p class="mt-1 text-sm text-neutral-600">
      Acesse sua conta para ver seus pedidos e comprar mais rápido.
    </p>

    <form class="cartao mt-6 space-y-4" @submit.prevent="entrar">
      <div>
        <label class="rotulo" for="email">E-mail</label>
        <input
          id="email"
          v-model="formulario.email"
          type="email"
          class="campo"
          autocomplete="email"
          required
        />
      </div>

      <div>
        <label class="rotulo" for="senha">Senha</label>
        <input
          id="senha"
          v-model="formulario.senha"
          type="password"
          class="campo"
          autocomplete="current-password"
          required
        />
      </div>

      <p v-if="erro" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

      <button type="submit" class="btn-primario w-full" :disabled="enviando">
        {{ enviando ? 'Entrando...' : 'Entrar' }}
      </button>
    </form>

    <p class="mt-4 text-center text-sm text-neutral-600">
      Não tem conta?
      <RouterLink :to="{ name: 'cadastro' }" class="font-medium underline">Cadastre-se</RouterLink>
    </p>
    <p class="mt-2 text-center text-sm text-neutral-500">
      Comprou sem cadastro?
      <RouterLink :to="{ name: 'rastrear' }" class="underline">Consulte pelo protocolo</RouterLink>
    </p>
  </div>
</template>
