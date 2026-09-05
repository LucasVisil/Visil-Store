/**
 * Catálogo inicial da loja.
 *
 * É a fonte única de verdade do `npm run seed`: descreve categorias, produtos,
 * grades de tamanho e estoque. As fotos vivem na pasta `catalogo/` da raiz do
 * repositório e são publicadas em `frontend/public/catalogo/` por
 * `prisma/imagensCatalogo.ts`, que casa cada produto pelo campo `origem`
 * (o prefixo numérico do nome do arquivo).
 *
 * Para trocar o catálogo de um cliente novo, edite este arquivo e a pasta de
 * fotos — nada mais precisa mudar.
 */

export interface CategoriaSemente {
  nome: string;
  slug: string;
  ordem: number;
}

export interface ProdutoSemente {
  /** Prefixo numérico dos arquivos em `catalogo/` que pertencem a este produto. */
  origem: string;
  nome: string;
  slug: string;
  descricao: string;
  preco: number;
  precoPromocional?: number;
  categoria: string;
  destaque?: boolean;
  cor: string;
  corHex: string;
  /** Prefixo do SKU; o tamanho vira o sufixo (CAM-BIC-M, CAL-JOG-42...). */
  sku: string;
  /** Chave da grade de tamanhos em `GRADES`. */
  grade: keyof typeof GRADES;
  pesoGramas: number;
  alturaCm: number;
  larguraCm: number;
  comprimentoCm: number;
}

/**
 * Grades de tamanho com o estoque inicial de cada uma. Os números seguem a
 * curva real de venda em moda masculina: M e G giram mais que P e GG.
 */
export const GRADES = {
  camiseta: [
    { tamanho: 'P', estoque: 6 },
    { tamanho: 'M', estoque: 14 },
    { tamanho: 'G', estoque: 12 },
    { tamanho: 'GG', estoque: 5 },
  ],
  numerica: [
    { tamanho: '38', estoque: 4 },
    { tamanho: '40', estoque: 9 },
    { tamanho: '42', estoque: 9 },
    { tamanho: '44', estoque: 6 },
    { tamanho: '46', estoque: 3 },
  ],
} as const;

export const categorias: CategoriaSemente[] = [
  { nome: 'Camisetas', slug: 'camisetas', ordem: 1 },
  { nome: 'Polos', slug: 'polos', ordem: 2 },
  { nome: 'Calças', slug: 'calcas', ordem: 3 },
  { nome: 'Bermudas', slug: 'bermudas', ordem: 4 },
];

export const produtos: ProdutoSemente[] = [
  {
    origem: '28967',
    nome: 'Polo Waffle Verde Musgo com Zíper',
    slug: 'polo-waffle-verde-musgo-ziper',
    descricao:
      'Polo em malha waffle de toque seco, com gola estruturada que não perde o caimento e fechamento em zíper curto. Modelagem reta, ombro marcado e comprimento na medida para usar por dentro ou por fora da calça.',
    preco: 189.9,
    categoria: 'polos',
    destaque: true,
    cor: 'Verde Musgo',
    corHex: '#6B6A4B',
    sku: 'POL-WAF',
    grade: 'camiseta',
    pesoGramas: 320,
    alturaCm: 5,
    larguraCm: 22,
    comprimentoCm: 30,
  },
  {
    origem: '31183',
    nome: 'Bermuda Jeans Destroyed Azul Escuro',
    slug: 'bermuda-jeans-destroyed-azul-escuro',
    descricao:
      'Bermuda em jeans escuro com lavagem marmorizada, puídos e rasgos aplicados à mão. Barra dobrada, cinco bolsos e elastano na composição para acompanhar o movimento sem perder a forma.',
    preco: 219.9,
    precoPromocional: 179.9,
    categoria: 'bermudas',
    destaque: true,
    cor: 'Azul Escuro',
    corHex: '#2F4257',
    sku: 'BER-DES',
    grade: 'numerica',
    pesoGramas: 520,
    alturaCm: 7,
    larguraCm: 26,
    comprimentoCm: 34,
  },
  {
    origem: '31198',
    nome: 'Calça Slim Jeans Puídos Azul Escuro',
    slug: 'calca-slim-jeans-puidos-azul-escuro',
    descricao:
      'Calça slim em jeans escuro com puídos discretos e bigodes naturais. Cintura média, perna afunilada até a barra e lavagem que combina tanto com tênis quanto com bota.',
    preco: 279.9,
    categoria: 'calcas',
    cor: 'Azul Escuro',
    corHex: '#2C3E55',
    sku: 'CAL-PUI',
    grade: 'numerica',
    pesoGramas: 700,
    alturaCm: 8,
    larguraCm: 28,
    comprimentoCm: 36,
  },
  {
    origem: '32038',
    nome: 'Camiseta Bicolor Authentic Denim',
    slug: 'camiseta-bicolor-authentic-denim',
    descricao:
      'Camiseta gola O em recorte bicolor preto e branco, com estampa em relevo e assinatura Authentic Denim no peito. Algodão penteado, costura aparente na barra e modelagem reta.',
    preco: 129.9,
    categoria: 'camisetas',
    cor: 'Preto e Branco',
    corHex: '#1A1A1A',
    sku: 'CAM-BIC',
    grade: 'camiseta',
    pesoGramas: 250,
    alturaCm: 4,
    larguraCm: 20,
    comprimentoCm: 28,
  },
  {
    origem: '32043',
    nome: 'Camiseta com Capuz Verde Militar',
    slug: 'camiseta-capuz-verde-militar',
    descricao:
      'Camiseta manga curta com capuz e cordão encerado, em malha verde militar de gramatura média. Etiqueta emborrachada no peito e punho na manga, para um visual urbano sem esforço.',
    preco: 149.9,
    categoria: 'camisetas',
    cor: 'Verde Militar',
    corHex: '#4A5D3A',
    sku: 'CAM-CAP',
    grade: 'camiseta',
    pesoGramas: 280,
    alturaCm: 5,
    larguraCm: 21,
    comprimentoCm: 29,
  },
  {
    origem: '32653',
    nome: 'Bermuda Jeans Puídos Azul Médio',
    slug: 'bermuda-jeans-puidos-azul-medio',
    descricao:
      'Bermuda jeans de lavagem média com puídos suaves nas laterais e barra dobrada. Tecido com elastano, cintura confortável e caimento que não aperta na coxa.',
    preco: 209.9,
    categoria: 'bermudas',
    cor: 'Azul Médio',
    corHex: '#3B5578',
    sku: 'BER-PUI',
    grade: 'numerica',
    pesoGramas: 500,
    alturaCm: 7,
    larguraCm: 26,
    comprimentoCm: 34,
  },
  {
    origem: '32738',
    nome: 'Camiseta Premium Branca com Plaquinha',
    slug: 'camiseta-premium-plaquinha-branca',
    descricao:
      'Camiseta gola O branca em algodão premium, com plaquinha metalizada aplicada no peito. Malha firme que não transparece, gola reforçada e acabamento em ponto duplo.',
    preco: 139.9,
    categoria: 'camisetas',
    destaque: true,
    cor: 'Branco',
    corHex: '#FFFFFF',
    sku: 'CAM-PLA',
    grade: 'camiseta',
    pesoGramas: 250,
    alturaCm: 4,
    larguraCm: 20,
    comprimentoCm: 28,
  },
  {
    origem: '32906',
    nome: 'Camiseta Logomania em Relevo Off White',
    slug: 'camiseta-logomania-relevo-off-white',
    descricao:
      'Camiseta off white com logomania em relevo tom sobre tom no peito. Barra arredondada, malha penteada e caimento versátil, fácil de compor com jeans ou alfaiataria.',
    preco: 139.9,
    categoria: 'camisetas',
    cor: 'Off White',
    corHex: '#F2EFE6',
    sku: 'CAM-LOG',
    grade: 'camiseta',
    pesoGramas: 250,
    alturaCm: 4,
    larguraCm: 20,
    comprimentoCm: 28,
  },
  {
    origem: '33098',
    nome: 'Camiseta Recorte Lateral Branca',
    slug: 'camiseta-recorte-lateral-branca',
    descricao:
      'Camiseta branca da linha Luxo, com faixa preta contrastante nas laterais e no ombro, etiqueta emborrachada no peito e elástico personalizado na gola. Tecido leve com toque acetinado.',
    preco: 159.9,
    categoria: 'camisetas',
    cor: 'Branco',
    corHex: '#FFFFFF',
    sku: 'CAM-REC',
    grade: 'camiseta',
    pesoGramas: 240,
    alturaCm: 4,
    larguraCm: 20,
    comprimentoCm: 28,
  },
  {
    origem: '33132',
    nome: 'Calça Slim Jeans Claro Destroyed',
    slug: 'calca-slim-jeans-claro-destroyed',
    descricao:
      'Calça slim em jeans claro com destroyed marcante nas coxas e joelhos, respaldo em tela branca. Cintura média, alto teor de elastano e barra reta.',
    preco: 299.9,
    precoPromocional: 249.9,
    categoria: 'calcas',
    destaque: true,
    cor: 'Azul Claro',
    corHex: '#A9C4DE',
    sku: 'CAL-DES',
    grade: 'numerica',
    pesoGramas: 680,
    alturaCm: 8,
    larguraCm: 28,
    comprimentoCm: 36,
  },
  {
    origem: '33351',
    nome: 'Bermuda Resinada Preta',
    slug: 'bermuda-resinada-preta',
    descricao:
      'Bermuda preta com acabamento resinado e brilho sutil, modelagem reta e cinco bolsos. Peça da linha Luxo, pensada para a noite sem abrir mão do conforto.',
    preco: 229.9,
    categoria: 'bermudas',
    cor: 'Preto',
    corHex: '#111111',
    sku: 'BER-RES',
    grade: 'numerica',
    pesoGramas: 480,
    alturaCm: 7,
    larguraCm: 26,
    comprimentoCm: 34,
  },
  {
    origem: '33576',
    nome: 'Calça Jogger Preta com Amarração',
    slug: 'calca-jogger-preta-amarracao',
    descricao:
      'Jogger preta com amarração funcional no cós e caimento moderno afunilado. Sarja com elastano, bolsos embutidos e barra ajustada — confortável o dia inteiro.',
    preco: 259.9,
    categoria: 'calcas',
    destaque: true,
    cor: 'Preto',
    corHex: '#111111',
    sku: 'CAL-JOG',
    grade: 'numerica',
    pesoGramas: 600,
    alturaCm: 8,
    larguraCm: 28,
    comprimentoCm: 36,
  },
  {
    origem: '35541',
    nome: 'Camiseta The Pit Bull Off White',
    slug: 'camiseta-the-pit-bull-off-white',
    descricao:
      'Camiseta off white com assinatura The Pit Bull Since 1998 no peito e faixa logomania nos ombros. Malha macia, barra arredondada e modelagem levemente alongada.',
    preco: 149.9,
    precoPromocional: 119.9,
    categoria: 'camisetas',
    cor: 'Off White',
    corHex: '#F5F1E8',
    sku: 'CAM-TPB',
    grade: 'camiseta',
    pesoGramas: 250,
    alturaCm: 4,
    larguraCm: 20,
    comprimentoCm: 28,
  },
  {
    origem: '35576',
    nome: 'Bermuda Jeans Clara Premium',
    slug: 'bermuda-jeans-clara-premium',
    descricao:
      'Bermuda jeans de lavagem clara e uniforme, sem rasgos, com barra reta e cinco bolsos. A peça mais versátil do verão: vai bem com camiseta branca e tênis casual.',
    preco: 199.9,
    categoria: 'bermudas',
    cor: 'Azul Claro',
    corHex: '#9FC1E0',
    sku: 'BER-CLA',
    grade: 'numerica',
    pesoGramas: 480,
    alturaCm: 7,
    larguraCm: 26,
    comprimentoCm: 34,
  },
  {
    origem: '36131',
    nome: 'Calça Slim Alfaiataria Azul Grafite',
    slug: 'calca-slim-alfaiataria-azul-grafite',
    descricao:
      'Calça de alfaiataria em tecido azul grafite com toque encorpado, bolso faca e acabamento sem pregas. Modelagem slim de cintura média — a alternativa social ao jeans.',
    preco: 269.9,
    categoria: 'calcas',
    destaque: true,
    cor: 'Azul Grafite',
    corHex: '#4A5468',
    sku: 'CAL-ALF',
    grade: 'numerica',
    pesoGramas: 550,
    alturaCm: 8,
    larguraCm: 28,
    comprimentoCm: 36,
  },
  {
    origem: '36769',
    nome: 'Camiseta Gola V Azul Marinho',
    slug: 'camiseta-gola-v-azul-marinho',
    descricao:
      'Camiseta gola V azul marinho com faixa logomania na manga, emblema bordado no peito e elástico personalizado na gola. Tecido com leve brilho e caimento fluido.',
    preco: 139.9,
    categoria: 'camisetas',
    cor: 'Azul Marinho',
    corHex: '#1F2A4A',
    sku: 'CAM-GOV',
    grade: 'camiseta',
    pesoGramas: 240,
    alturaCm: 4,
    larguraCm: 20,
    comprimentoCm: 28,
  },
];
