<script setup lang="ts">
import { onMounted } from 'vue';
import { useAuthStore } from '@/stores/auth';
import AvisosPwa from '@/components/AvisosPwa.vue';

// Reidrata a sessão do cliente, se houver, sem bloquear a renderização.
onMounted(() => {
  void useAuthStore().restaurar();
});
</script>

<template>
  <RouterView />
  <AvisosPwa />
</template>
