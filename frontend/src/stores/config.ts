import { defineStore } from 'pinia';
import { ref } from 'vue';
import { http } from '@/api/http';
import type { ConfigLoja } from '@/api/tipos';

/** Preto sobre fundo claro, branco sobre fundo escuro. */
function corDeContraste(hex: string): string {
  const valor = hex.replace('#', '');
  const r = parseInt(valor.slice(0, 2), 16);
  const g = parseInt(valor.slice(2, 4), 16);
  const b = parseInt(valor.slice(4, 6), 16);
  // Luminância relativa aproximada (ITU-R BT.601).
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminancia > 0.6 ? '#111111' : '#FFFFFF';
}

export const useConfigStore = defineStore('config', () => {
  const config = ref<ConfigLoja | null>(null);
  const carregando = ref(true);

  function aplicarTema(dados: ConfigLoja) {
    const raiz = document.documentElement;
    raiz.style.setProperty('--color-primary', dados.corPrimaria);
    raiz.style.setProperty('--color-secondary', dados.corSecundaria);
    raiz.style.setProperty('--color-primary-contrast', corDeContraste(dados.corPrimaria));
    document.title = dados.nomeLoja;

    // Pinta a barra do navegador e a status bar do app instalado. O manifest é
    // estático (definido no build), então esta é a parte do tema que consegue
    // acompanhar uma troca de cor feita no painel.
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dados.corPrimaria);
  }

  /** Chamada uma vez no boot: define tema, logo e contatos da instância. */
  async function carregar() {
    try {
      const { data } = await http.get<ConfigLoja>('/config');
      config.value = data;
      aplicarTema(data);
    } catch {
      // Sem a configuração a loja ainda renderiza, com o tema neutro do CSS.
      config.value = null;
    } finally {
      carregando.value = false;
    }
  }

  return { config, carregando, carregar, aplicarTema };
});
