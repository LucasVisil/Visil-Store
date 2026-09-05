import axios, { AxiosError } from 'axios';

export const http = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL ?? 'http://localhost:3333'}/api`,
  timeout: 30_000,
});

/** Chaves do localStorage. O painel e a loja usam sessões independentes. */
export const CHAVES = {
  tokenCliente: 'loja:token-cliente',
  refreshCliente: 'loja:refresh-cliente',
  tokenAdmin: 'loja:token-admin',
  refreshAdmin: 'loja:refresh-admin',
  carrinho: 'loja:carrinho',
} as const;

function ehRotaAdmin(url?: string): boolean {
  return Boolean(url && url.includes('/admin/'));
}

http.interceptors.request.use((config) => {
  const chave = ehRotaAdmin(config.url) ? CHAVES.tokenAdmin : CHAVES.tokenCliente;
  const token = localStorage.getItem(chave);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let renovando: Promise<string | null> | null = null;

async function renovarToken(admin: boolean): Promise<string | null> {
  const refreshToken = localStorage.getItem(admin ? CHAVES.refreshAdmin : CHAVES.refreshCliente);
  if (!refreshToken) return null;

  try {
    const rota = admin ? '/admin/refresh' : '/clientes/refresh';
    const { data } = await axios.post(`${http.defaults.baseURL}${rota}`, { refreshToken });
    localStorage.setItem(admin ? CHAVES.tokenAdmin : CHAVES.tokenCliente, data.token);
    localStorage.setItem(admin ? CHAVES.refreshAdmin : CHAVES.refreshCliente, data.refreshToken);
    return data.token as string;
  } catch {
    localStorage.removeItem(admin ? CHAVES.tokenAdmin : CHAVES.tokenCliente);
    localStorage.removeItem(admin ? CHAVES.refreshAdmin : CHAVES.refreshCliente);
    return null;
  }
}

// 401 uma vez: tenta o refresh e repete a requisição. Falhou de novo, cai para o login.
http.interceptors.response.use(
  (resposta) => resposta,
  async (erro: AxiosError) => {
    const original = erro.config as (typeof erro.config & { _repetida?: boolean }) | undefined;

    if (erro.response?.status === 401 && original && !original._repetida) {
      original._repetida = true;
      const admin = ehRotaAdmin(original.url);

      renovando = renovando ?? renovarToken(admin);
      const token = await renovando;
      renovando = null;

      if (token) {
        original.headers = original.headers ?? {};
        original.headers.Authorization = `Bearer ${token}`;
        return http.request(original);
      }

      const destino = admin ? '/admin/login' : '/login';
      if (!window.location.pathname.startsWith(destino)) {
        window.location.assign(destino);
      }
    }

    return Promise.reject(erro);
  },
);

/** Extrai a mensagem que o backend mandou, com fallback legível. */
export function mensagemDeErro(erro: unknown, padrao = 'Não foi possível concluir a operação.'): string {
  if (erro instanceof AxiosError) {
    const dados = erro.response?.data as { mensagem?: string; campos?: Record<string, string[]> } | undefined;
    if (dados?.campos) {
      const primeiro = Object.values(dados.campos)[0];
      if (primeiro?.[0]) return primeiro[0];
    }
    if (dados?.mensagem) return dados.mensagem;
    if (erro.code === 'ECONNABORTED') return 'A conexão demorou demais. Tente novamente.';
    if (!erro.response) return 'Sem conexão com o servidor.';
  }
  return padrao;
}
