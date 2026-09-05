import { criarApp } from './app.js';
import { env } from './env.js';
import { prisma } from './lib/prisma.js';
import { iniciarJobDeReservas } from './jobs/liberarReservas.js';

const app = await criarApp();

iniciarJobDeReservas(app);

const encerrar = async (sinal: string) => {
  app.log.info(`Recebido ${sinal}, encerrando...`);
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};

process.on('SIGINT', () => void encerrar('SIGINT'));
process.on('SIGTERM', () => void encerrar('SIGTERM'));

try {
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
} catch (erro) {
  app.log.error(erro);
  process.exit(1);
}
