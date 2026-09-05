<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { mensagemDeErro } from '@/api/http';
import { cpf as formatarCpf, telefone as formatarTelefone } from '@/composables/useFormato';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();

const formulario = reactive({ nome: '', email: '', senha: '', cpf: '', telefone: '' });
const erro = ref('');
const enviando = ref(false);

async function cadastrar() {
  if (formulario.senha.length < 8) {
    erro.value = 'A senha precisa de ao menos 8 caracteres.';
    return;
  }

  enviando.value = true;
  erro.value = '';
  try {
    await auth.cadastrar({
      nome: formulario.nome.trim(),
      email: formulario.email.trim().toLowerCase(),
      senha: formulario.senha,
      cpf: formulario.cpf.replace(/\D/g, '') || undefined,
      telefone: formulario.telefone.replace(/\D/g, '') || undefined,
    });
    await router.replace({ name: 'minha-conta' });
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível criar a conta.');
  } finally {
    enviando.value = false;
  }
}

watch(() => formulario.cpf, (valor) => {
  formulario.cpf = formatarCpf(valor);
});
watch(() => formulario.telefone, (valor) => {
  formulario.telefone = formatarTelefone(valor);
});
</script>

<template>
  <div class="mx-auto max-w-md px-4 py-12">
    <h1 class="text-xl font-bold">Criar conta</h1>
    <p class="mt-1 text-sm text-neutral-600">
      O cadastro é opcional — você pode comprar sem ele. Com conta, seus pedidos ficam reunidos em
      um só lugar.
    </p>

    <form class="cartao mt-6 space-y-4" @submit.prevent="cadastrar">
      <div>
        <label class="rotulo" for="nome">Nome completo</label>
        <input id="nome" v-model="formulario.nome" class="campo" autocomplete="name" required />
      </div>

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
          autocomplete="new-password"
          minlength="8"
          required
        />
        <p class="mt-1 text-xs text-neutral-500">Mínimo de 8 caracteres.</p>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="rotulo" for="cpf">CPF (opcional)</label>
          <input id="cpf" v-model="formulario.cpf" class="campo" inputmode="numeric" />
        </div>
        <div>
          <label class="rotulo" for="telefone">Telefone (opcional)</label>
          <input id="telefone" v-model="formulario.telefone" class="campo" inputmode="tel" />
        </div>
      </div>

      <p v-if="erro" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

      <button type="submit" class="btn-primario w-full" :disabled="enviando">
        {{ enviando ? 'Criando conta...' : 'Criar conta' }}
      </button>

      <p class="text-xs text-neutral-500">
        Ao criar a conta você concorda com nossa
        <RouterLink :to="{ name: 'privacidade' }" class="underline">política de privacidade</RouterLink>.
      </p>
    </form>

    <p class="mt-4 text-center text-sm text-neutral-600">
      Já tem conta?
      <RouterLink :to="{ name: 'login' }" class="font-medium underline">Entrar</RouterLink>
    </p>
  </div>
</template>
