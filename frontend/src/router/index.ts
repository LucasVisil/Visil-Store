import { createRouter, createWebHistory } from 'vue-router';
import { useAdminAuthStore, useAuthStore } from '@/stores/auth';

const rotas = [
  // ---------- Loja ----------
  {
    path: '/',
    component: () => import('@/components/LayoutLoja.vue'),
    children: [
      { path: '', name: 'home', component: () => import('@/views/HomeView.vue') },
      {
        path: 'categoria/:slug',
        name: 'categoria',
        component: () => import('@/views/CategoriaView.vue'),
      },
      { path: 'busca', name: 'busca', component: () => import('@/views/CategoriaView.vue') },
      {
        path: 'produto/:slug',
        name: 'produto',
        component: () => import('@/views/ProdutoView.vue'),
      },
      { path: 'carrinho', name: 'carrinho', component: () => import('@/views/CarrinhoView.vue') },
      { path: 'checkout', name: 'checkout', component: () => import('@/views/CheckoutView.vue') },
      {
        path: 'pedido/:protocolo',
        name: 'confirmacao',
        component: () => import('@/views/ConfirmacaoView.vue'),
      },
      { path: 'rastrear', name: 'rastrear', component: () => import('@/views/RastrearView.vue') },
      { path: 'login', name: 'login', component: () => import('@/views/LoginView.vue') },
      { path: 'cadastro', name: 'cadastro', component: () => import('@/views/CadastroView.vue') },
      {
        path: 'minha-conta',
        name: 'minha-conta',
        component: () => import('@/views/MinhaContaView.vue'),
        meta: { exigeCliente: true },
      },
      {
        path: 'privacidade',
        name: 'privacidade',
        component: () => import('@/views/PrivacidadeView.vue'),
      },
    ],
  },

  // ---------- Painel administrativo ----------
  {
    path: '/admin/login',
    name: 'admin-login',
    component: () => import('@/views/admin/AdminLoginView.vue'),
  },
  {
    path: '/admin',
    component: () => import('@/components/LayoutAdmin.vue'),
    meta: { exigeAdmin: true },
    children: [
      { path: '', name: 'admin-dashboard', component: () => import('@/views/admin/DashboardView.vue') },
      { path: 'produtos', name: 'admin-produtos', component: () => import('@/views/admin/ProdutosView.vue') },
      {
        path: 'produtos/novo',
        name: 'admin-produto-novo',
        component: () => import('@/views/admin/ProdutoFormView.vue'),
      },
      {
        path: 'produtos/:id',
        name: 'admin-produto-editar',
        component: () => import('@/views/admin/ProdutoFormView.vue'),
      },
      { path: 'categorias', name: 'admin-categorias', component: () => import('@/views/admin/CategoriasView.vue') },
      { path: 'banners', name: 'admin-banners', component: () => import('@/views/admin/BannersView.vue') },
      { path: 'pedidos', name: 'admin-pedidos', component: () => import('@/views/admin/PedidosView.vue') },
      {
        path: 'pedidos/:id',
        name: 'admin-pedido',
        component: () => import('@/views/admin/PedidoDetalheView.vue'),
      },
      { path: 'configuracoes', name: 'admin-config', component: () => import('@/views/admin/ConfiguracoesView.vue') },
    ],
  },

  { path: '/:pathMatch(.*)*', name: 'nao-encontrado', component: () => import('@/views/NaoEncontradoView.vue') },
];

export const router = createRouter({
  history: createWebHistory(),
  routes: rotas,
  scrollBehavior: (_para, _de, salvo) => salvo ?? { top: 0 },
});

router.beforeEach(async (para) => {
  if (para.meta.exigeAdmin) {
    const auth = useAdminAuthStore();
    if (auth.logado) return true;

    const ok = await auth.restaurar();
    return ok ? true : { name: 'admin-login', query: { destino: para.fullPath } };
  }

  if (para.meta.exigeCliente) {
    const auth = useAuthStore();
    if (auth.logado) return true;

    await auth.restaurar();
    return auth.logado ? true : { name: 'login', query: { destino: para.fullPath } };
  }

  return true;
});
