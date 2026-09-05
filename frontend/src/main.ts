import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router';
import { useConfigStore } from './stores/config';
import './style.css';

const app = createApp(App);

app.use(createPinia());
app.use(router);

// O tema (cores, logo, nome) é resolvido antes da primeira pintura para evitar
// que a loja apareça por um instante com as cores neutras de fallback.
// `carregar` nunca rejeita: se a API estiver fora, seguimos com o tema padrão.
void useConfigStore()
  .carregar()
  .finally(() => app.mount('#app'));
