import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { CHAVES, http } from '@/api/http';

interface Usuario {
  id: number;
  nome: string;
  email: string;
}

interface RespostaSessao {
  token: string;
  refreshToken: string;
  cliente?: Usuario;
  admin?: Usuario;
}

/** Sessão do cliente final (área do cliente). */
export const useAuthStore = defineStore('auth', () => {
  const usuario = ref<Usuario | null>(null);
  const logado = computed(() => Boolean(usuario.value));

  function guardar(dados: RespostaSessao) {
    localStorage.setItem(CHAVES.tokenCliente, dados.token);
    localStorage.setItem(CHAVES.refreshCliente, dados.refreshToken);
    usuario.value = dados.cliente ?? null;
  }

  async function entrar(email: string, senha: string) {
    const { data } = await http.post<RespostaSessao>('/clientes/login', { email, senha });
    guardar(data);
  }

  async function cadastrar(dados: {
    nome: string;
    email: string;
    senha: string;
    cpf?: string;
    telefone?: string;
  }) {
    const { data } = await http.post<RespostaSessao>('/clientes/cadastro', dados);
    guardar(data);
  }

  /** Reidrata a sessão no boot, se ainda houver token válido guardado. */
  async function restaurar() {
    if (!localStorage.getItem(CHAVES.tokenCliente)) return;
    try {
      const { data } = await http.get<Usuario>('/clientes/me');
      usuario.value = data;
    } catch {
      sair();
    }
  }

  function sair() {
    localStorage.removeItem(CHAVES.tokenCliente);
    localStorage.removeItem(CHAVES.refreshCliente);
    usuario.value = null;
  }

  return { usuario, logado, entrar, cadastrar, restaurar, sair };
});

/** Sessão do painel administrativo, separada da do cliente. */
export const useAdminAuthStore = defineStore('adminAuth', () => {
  const admin = ref<Usuario | null>(null);
  const logado = computed(() => Boolean(admin.value));

  async function entrar(email: string, senha: string) {
    const { data } = await http.post<RespostaSessao>('/admin/login', { email, senha });
    localStorage.setItem(CHAVES.tokenAdmin, data.token);
    localStorage.setItem(CHAVES.refreshAdmin, data.refreshToken);
    admin.value = data.admin ?? null;
  }

  async function restaurar(): Promise<boolean> {
    if (!localStorage.getItem(CHAVES.tokenAdmin)) return false;
    try {
      const { data } = await http.get<Usuario>('/admin/me');
      admin.value = data;
      return true;
    } catch {
      sair();
      return false;
    }
  }

  function sair() {
    localStorage.removeItem(CHAVES.tokenAdmin);
    localStorage.removeItem(CHAVES.refreshAdmin);
    admin.value = null;
  }

  return { admin, logado, entrar, restaurar, sair };
});
