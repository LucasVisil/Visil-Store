/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const componente: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default componente;
}

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_APP_NOME: string;
  readonly VITE_APP_COR_TEMA: string;
  readonly VITE_APP_COR_FUNDO: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// SDK do Mercado Pago, carregado por <script> no index.html
declare class MercadoPago {
  constructor(publicKey: string, opcoes?: { locale?: string });
  bricks(): {
    create(tipo: string, container: string, config: unknown): Promise<{ unmount(): void }>;
  };
}
