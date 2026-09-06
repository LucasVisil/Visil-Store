import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/**
 * Define a senha de um administrador — cria a conta se ela ainda não existir.
 *
 * Existe porque o seed **não** troca a senha de um admin que já existe (o upsert
 * dele tem `update: {}`, para não sobrescrever a conta a cada deploy). Sem isto,
 * esquecer a senha do painel deixava como saída só editar o hash direto no banco.
 *
 *   npm run admin:senha -- lojista@dominio.com "senha-nova" "Nome do Lojista"
 *
 * Em produção, pelo Railway:
 *
 *   railway run --service <servico> npm run admin:senha -- lojista@dominio.com "senha-nova"
 *
 * A senha vale para entrar em /admin/login e pode ser trocada depois pelo próprio
 * painel, em Configurações › Sua conta.
 */
async function main() {
  const email = (process.argv[2] ?? process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  const senha = process.argv[3] ?? process.env.ADMIN_SENHA ?? '';
  const nome = process.argv[4] ?? process.env.ADMIN_NOME ?? 'Administrador';

  if (!email || !senha) {
    console.error('Uso: npm run admin:senha -- <email> "<senha>" ["<nome>"]');
    process.exit(1);
  }
  if (senha.length < 8) {
    console.error('A senha precisa de pelo menos 8 caracteres.');
    process.exit(1);
  }

  const senhaHash = await bcrypt.hash(senha, 10);
  const existente = await prisma.admin.findUnique({ where: { email } });

  await prisma.admin.upsert({
    where: { email },
    update: { senhaHash },
    create: { email, nome, senhaHash },
  });

  console.info(
    existente ? `Senha atualizada para ${email}.` : `Administrador ${email} criado.`,
  );
  console.info('Entre em /admin/login e troque a senha em Configurações › Sua conta.');
}

main()
  .catch((erro) => {
    console.error(erro);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
