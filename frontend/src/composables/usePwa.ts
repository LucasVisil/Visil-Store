import { onBeforeUnmount, onMounted, readonly, ref } from 'vue';
import { registerSW } from 'virtual:pwa-register';

/** Evento não padronizado do Chromium que permite oferecer a instalação do app. */
interface EventoInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const atualizacaoDisponivel = ref(false);
const prontoParaOffline = ref(false);
const online = ref(navigator.onLine);
const eventoInstalacao = ref<EventoInstalacao | null>(null);
const instalado = ref(false);

let aplicarAtualizacao: ((recarregar?: boolean) => Promise<void>) | null = null;
let registrado = false;

/**
 * Registra o service worker uma única vez por sessão.
 * Usamos `prompt` em vez de atualização automática: recarregar a página no meio
 * de um checkout perderia o estado do formulário de pagamento.
 */
function registrarUmaVez() {
  if (registrado) return;
  registrado = true;

  aplicarAtualizacao = registerSW({
    immediate: true,
    onNeedRefresh: () => {
      atualizacaoDisponivel.value = true;
    },
    onOfflineReady: () => {
      prontoParaOffline.value = true;
    },
  });
}

export function usePwa() {
  function aoAlterarConexao() {
    online.value = navigator.onLine;
  }

  function aoPoderInstalar(evento: Event) {
    // Impede o banner nativo para oferecermos a instalação no momento certo.
    evento.preventDefault();
    eventoInstalacao.value = evento as EventoInstalacao;
  }

  function aoInstalar() {
    instalado.value = true;
    eventoInstalacao.value = null;
  }

  onMounted(() => {
    registrarUmaVez();

    // `standalone` cobre o iOS, que não dispara os eventos de instalação.
    instalado.value =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;

    window.addEventListener('online', aoAlterarConexao);
    window.addEventListener('offline', aoAlterarConexao);
    window.addEventListener('beforeinstallprompt', aoPoderInstalar);
    window.addEventListener('appinstalled', aoInstalar);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('online', aoAlterarConexao);
    window.removeEventListener('offline', aoAlterarConexao);
    window.removeEventListener('beforeinstallprompt', aoPoderInstalar);
    window.removeEventListener('appinstalled', aoInstalar);
  });

  async function atualizar() {
    atualizacaoDisponivel.value = false;
    await aplicarAtualizacao?.(true);
  }

  async function instalar() {
    const evento = eventoInstalacao.value;
    if (!evento) return;

    await evento.prompt();
    const escolha = await evento.userChoice;
    // O evento só pode ser usado uma vez; o navegador dispara outro se couber.
    eventoInstalacao.value = null;
    if (escolha.outcome === 'accepted') instalado.value = true;
  }

  return {
    atualizacaoDisponivel: readonly(atualizacaoDisponivel),
    prontoParaOffline: readonly(prontoParaOffline),
    online: readonly(online),
    podeInstalar: readonly(eventoInstalacao),
    instalado: readonly(instalado),
    atualizar,
    instalar,
  };
}
