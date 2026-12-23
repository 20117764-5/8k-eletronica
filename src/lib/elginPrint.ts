export interface LinhaCupomElgin {
  titulo: string;
  valor: string;
  destaque?: boolean;
}

export interface CupomElgin {
  titulo: string;
  referencia: string;
  cliente: string;
  telefone?: string;
  produto: string;
  dadosProduto: LinhaCupomElgin[];
  dadosVenda: LinhaCupomElgin[];
  garantia: string;
  validade: string;
  observacao?: string;
}

const ENDPOINT_ELGIN = 'http://127.0.0.1:8765/print';

function mensagemDeErro(resposta: unknown) {
  if (resposta && typeof resposta === 'object' && 'erro' in resposta) {
    return String(resposta.erro);
  }
  return 'A impressora não confirmou o recebimento do cupom.';
}

export async function enviarCupomDiretoParaElgin(cupom: CupomElgin) {
  const controlador = new AbortController();
  const limite = window.setTimeout(() => controlador.abort(), 5_000);

  try {
    const resposta = await fetch(ENDPOINT_ELGIN, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cupom),
      signal: controlador.signal,
    });

    const conteudo = await resposta.json().catch(() => null);
    if (!resposta.ok) throw new Error(mensagemDeErro(conteudo));

    return conteudo as { ok: true; job?: number };
  } finally {
    window.clearTimeout(limite);
  }
}
