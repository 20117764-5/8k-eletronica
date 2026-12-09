// Lista inicial para facilitar o balcão. "Outro parceiro" mantém o cadastro
// aberto para operações que não estejam nesta relação.
export const PARCEIROS_TOTAL_EXPRESS = [
  'SHEIN',
  'TikTok Shop',
  'Shopee',
  'Amazon',
  'AliExpress',
  'Temu',
  'Mercado Livre',
  'Magalu',
  'Americanas',
  'Casas Bahia',
  'Ponto',
  'Renner',
  'C&A',
  'KaBuM!',
  'Netshoes / Zattini',
  'Outro parceiro',
] as const;

export type ParceiroTotalExpress = (typeof PARCEIROS_TOTAL_EXPRESS)[number];

