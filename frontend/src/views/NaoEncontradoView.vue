<template>
  <div class="flex min-h-screen flex-col items-center justify-center px-4 text-center">
    <p class="text-5xl font-bold text-neutral-300">404</p>
    <h1 class="mt-4 text-xl font-bold">Página não encontrada</h1>
    <p class="mt-2 text-sm text-neutral-600">
      O endereço que você acessou não existe ou foi movido.
    </p>
    <RouterLink :to="{ name: 'home' }" class="btn-primario mt-6">Voltar para a loja</RouterLink>
  </div>
</template>
