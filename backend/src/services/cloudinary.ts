// ORDEM IMPORTA: env.js precisa ser avaliado antes do SDK, que lê CLOUDINARY_URL
// no próprio import e lança se ela estiver malformada. É lá que o valor é validado.
import { env } from '../env.js';
import { v2 as cloudinary } from 'cloudinary';
import { ErroHttp } from '../lib/erros.js';

// A CLOUDINARY_URL é lida automaticamente do ambiente pelo SDK.
cloudinary.config({ secure: true });

// Valores que vêm no .env.example: existem, mas não valem nada. Sem esta lista o
// upload sairia daqui "assinado" e só quebraria no Cloudinary, com erro opaco.
const EXEMPLOS = new Set(['cloud_name', 'api_key', 'api_secret']);

export function cloudinaryConfigurado(): boolean {
  // Lemos o que o SDK conseguiu extrair da CLOUDINARY_URL: uma URL malformada
  // deixa os campos vazios e também precisa contar como "não configurado".
  if (!env.CLOUDINARY_URL) return false;

  const { cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret } = cloudinary.config();
  return [cloudName, apiKey, apiSecret].every(
    (valor) => typeof valor === 'string' && valor.length > 0 && !EXEMPLOS.has(valor),
  );
}

export interface AssinaturaUpload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  pasta: string;
  assinatura: string;
}

/**
 * Assina um upload para o navegador enviar o arquivo direto ao Cloudinary,
 * sem que a imagem trafegue pelo backend (e sem base64 no banco).
 */
export function assinarUpload(pasta: string): AssinaturaUpload {
  if (!cloudinaryConfigurado()) {
    throw new ErroHttp(
      503,
      'Envio de imagens indisponível: a conta do Cloudinary ainda não foi configurada. ' +
        'Defina CLOUDINARY_URL no ambiente do backend e reinicie o serviço.',
    );
  }

  const { cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret } = cloudinary.config();
  const timestamp = Math.floor(Date.now() / 1000);
  const assinatura = cloudinary.utils.api_sign_request(
    { timestamp, folder: pasta },
    apiSecret as string,
  );

  return { cloudName: cloudName as string, apiKey: apiKey as string, timestamp, pasta, assinatura };
}

export async function removerImagem(publicId: string): Promise<void> {
  if (!cloudinaryConfigurado()) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch {
    // Imagem órfã no Cloudinary não deve derrubar a operação no banco.
  }
}
