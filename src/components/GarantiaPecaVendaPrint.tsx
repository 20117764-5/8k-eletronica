import Image from 'next/image';

export type FormatoImpressaoGarantia = 'termica' | 'a4';

export interface DadosPecaGarantia {
  id: number;
  nome_peca: string;
  marca: string;
  modelo: string;
  versao: string | null;
  codigo: string | null;
  condicao: string;
  estado: string | null;
}
export interface GarantiaPecaVenda {
  id: number;
  peca_venda_id: number;
  produto_nome: string;
  produto_marca: string | null;
  produto_modelo: string | null;
  produto_versao: string | null;
  produto_codigo: string | null;
  produto_condicao: string | null;
  produto_estado: string | null;
  cliente_nome: string;
  cliente_telefone: string | null;
  cliente_cpf: string | null;
  data_venda: string;
  prazo_garantia_dias: number;
  valor_venda: number | null;
  observacoes: string | null;
}
interface GarantiaPecaVendaPrintProps {
  garantia: GarantiaPecaVenda;
  peca: DadosPecaGarantia;
  formato: FormatoImpressaoGarantia;
}

function formatarData(data: string | Date) {
  return new Date(data).toLocaleDateString('pt-BR');
}

function formatarDataHora(data: string) {
  return new Date(data).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function formatarMoeda(valor: number | null) {
  if (valor === null) return 'Não informado';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function calcularFimGarantia(dataVenda: string, prazoDias: number) {
  const data = new Date(dataVenda);
  data.setDate(data.getDate() + prazoDias);
  return data;
}

function valorOuNaoInformado(valor: string | null | undefined) {
  return valor?.trim() || 'Não informado';
}

export function GarantiaPecaVendaPrint({ garantia, peca, formato }: GarantiaPecaVendaPrintProps) {
  const termica = formato === 'termica';
  const produto = {
    nome: garantia.produto_nome || peca.nome_peca,
    marca: garantia.produto_marca || peca.marca,
    modelo: garantia.produto_modelo || peca.modelo,
    versao: garantia.produto_versao || peca.versao,
    codigo: garantia.produto_codigo || peca.codigo,
    condicao: garantia.produto_condicao || peca.condicao,
    estado: garantia.produto_estado || peca.estado,
  };
  const fimGarantia = calcularFimGarantia(garantia.data_venda, garantia.prazo_garantia_dias);

  return (
    <>
      <style>{`
        @page {
          size: ${termica ? '80mm auto' : 'A4 portrait'};
          margin: ${termica ? '0' : '12mm'};
        }

        .garantia-peca-impressao { display: none; }

        @media print {
          html, body { background: #ffffff !important; }
          body * { visibility: hidden !important; }
          .garantia-peca-impressao, .garantia-peca-impressao * { visibility: visible !important; }
          .garantia-peca-impressao {
            display: block !important;
            position: fixed !important;
            inset: 0 !important;
            color: #111111 !important;
            background: #ffffff !important;
          }
        }
      `}</style>

      <section className={`garantia-peca-impressao ${termica ? 'garantia-peca-termica' : 'garantia-peca-a4'}`}>
        {termica ? (
          <div style={{ width: '80mm', boxSizing: 'border-box', padding: '3.5mm 4mm 5mm', fontFamily: 'Arial, sans-serif', fontSize: '10px', lineHeight: 1.35 }}>
            <header style={{ display: 'flex', alignItems: 'center', gap: '3mm', borderBottom: '2px solid #111111', paddingBottom: '3mm' }}>
              <Image src="/logo.png" alt="8K Eletrônica" width={64} height={64} priority unoptimized style={{ width: '16mm', height: '16mm', flex: '0 0 auto', objectFit: 'contain', filter: 'grayscale(1) contrast(1.8) brightness(1.45)' }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '15px', fontWeight: 900, letterSpacing: '0.02em' }}>8K ELETRÔNICA</div>
                <div style={{ fontSize: '7.5px', fontWeight: 700, letterSpacing: '0.06em' }}>ASSISTÊNCIA TÉCNICA ESPECIALIZADA</div>
                <div style={{ marginTop: '0.8mm', fontSize: '7px' }}>CNPJ 68.753.232/0001-54</div>
              </div>
            </header>

            <div style={{ margin: '3mm 0', border: '1.5px solid #111111', padding: '2.5mm', textAlign: 'center' }}>
              <div style={{ fontSize: '12px', fontWeight: 900, letterSpacing: '0.04em' }}>CERTIFICADO DE GARANTIA</div>
              <div style={{ marginTop: '1mm', borderTop: '1px solid #111111', paddingTop: '1mm', fontSize: '7.5px', fontWeight: 700 }}>GARANTIA #{garantia.id} · EMITIDA EM {formatarDataHora(garantia.data_venda)}</div>
            </div>

            <section style={{ borderTop: '1px solid #111111', paddingTop: '2.5mm' }}>
              <div style={{ marginBottom: '1.5mm', fontSize: '7px', fontWeight: 900, letterSpacing: '0.08em' }}>DADOS DO CLIENTE</div>
              <LinhaTermica titulo="NOME" valor={garantia.cliente_nome} forte />
              {garantia.cliente_telefone && <LinhaTermica titulo="TELEFONE" valor={garantia.cliente_telefone} />}
              {garantia.cliente_cpf && <LinhaTermica titulo="CPF" valor={garantia.cliente_cpf} />}
            </section>

            <section style={{ marginTop: '3mm', border: '1.5px solid #111111', padding: '2.5mm' }}>
              <div style={{ marginBottom: '1.5mm', fontSize: '7px', fontWeight: 900, letterSpacing: '0.08em' }}>PRODUTO GARANTIDO</div>
              <div style={{ marginBottom: '2mm', fontSize: '11px', fontWeight: 900, lineHeight: 1.18 }}>{produto.nome}</div>
              <LinhaTermica titulo="MARCA / MODELO" valor={`${valorOuNaoInformado(produto.marca)} / ${valorOuNaoInformado(produto.modelo)}`} />
              <LinhaTermica titulo="VERSÃO" valor={valorOuNaoInformado(produto.versao)} />
              <LinhaTermica titulo="CÓDIGO" valor={valorOuNaoInformado(produto.codigo)} />
              <LinhaTermica titulo="CONDIÇÃO / ESTADO" valor={`${valorOuNaoInformado(produto.condicao)} / ${valorOuNaoInformado(produto.estado)}`} />
            </section>

            <section style={{ marginTop: '3mm', borderTop: '1px solid #111111', borderBottom: '1px solid #111111', padding: '2.5mm 0' }}>
              <LinhaTermica titulo="VALOR DA VENDA" valor={formatarMoeda(garantia.valor_venda)} forte />
              <LinhaTermica titulo="DATA DA VENDA" valor={formatarDataHora(garantia.data_venda)} />
            </section>

            <div style={{ margin: '3mm 0', border: '2px double #111111', padding: '2.5mm', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.03em' }}>GARANTIA 8K · {garantia.prazo_garantia_dias} DIAS</div>
              <div style={{ marginTop: '1mm', borderTop: '1px solid #111111', paddingTop: '1mm', fontSize: '10px', fontWeight: 900 }}>VÁLIDA ATÉ {formatarData(fimGarantia)}</div>
            </div>

            {garantia.observacoes && <div style={{ marginBottom: '3mm', border: '1px solid #111111', padding: '2mm', fontSize: '8px' }}><strong>OBSERVAÇÃO:</strong> {garantia.observacoes}</div>}

            <div style={{ borderTop: '1px dashed #111111', paddingTop: '3mm', fontSize: '7.5px', textAlign: 'justify' }}>
              <strong>TERMOS DA GARANTIA:</strong> Cobre defeito técnico do produto vendido, confirmado em avaliação. Não cobre mau uso, queda, quebra, líquido, oxidação, queima, instalação inadequada, incompatibilidade de modelo, violação ou reparo por terceiros. Apresente este certificado e o produto para análise.
            </div>
            <footer style={{ marginTop: '4mm', borderTop: '2px solid #111111', paddingTop: '3mm', textAlign: 'center' }}>
              <div style={{ fontSize: '9px', fontWeight: 900 }}>8K ELETRÔNICA · GARANTIA COM CONFIANÇA</div>
              <div style={{ marginTop: '1mm', fontSize: '7.5px', fontWeight: 700 }}>Guarde este comprovante. Obrigado pela preferência!</div>
            </footer>
          </div>
        ) : (
          <div style={{ boxSizing: 'border-box', minHeight: '273mm', padding: '4mm', color: '#171717', fontFamily: 'Arial, sans-serif' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '3px solid #f4c400', paddingBottom: '7mm' }}>
              <div>
                <div style={{ color: '#0a6787', fontSize: '22px', fontWeight: 900, letterSpacing: '0.025em' }}>8K ELETRÔNICA</div>
                <div style={{ color: '#4b5563', fontSize: '10px', fontWeight: 700 }}>ASSISTÊNCIA TÉCNICA · CNPJ 68.753.232/0001-54</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ color: '#0a6787', fontSize: '17px', fontWeight: 900 }}>CERTIFICADO DE GARANTIA</div>
                <div style={{ color: '#4b5563', fontSize: '9px' }}>Garantia #{garantia.id} · Emissão: {formatarDataHora(garantia.data_venda)}</div>
              </div>
            </header>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8mm', marginTop: '8mm' }}>
              <BlocoA4 titulo="Dados do cliente">
                <CampoA4 titulo="Nome" valor={garantia.cliente_nome} />
                <CampoA4 titulo="Telefone" valor={valorOuNaoInformado(garantia.cliente_telefone)} />
                <CampoA4 titulo="CPF" valor={valorOuNaoInformado(garantia.cliente_cpf)} />
              </BlocoA4>

              <BlocoA4 titulo="Cobertura da garantia">
                <CampoA4 titulo="Data da venda" valor={formatarDataHora(garantia.data_venda)} />
                <CampoA4 titulo="Prazo" valor={`${garantia.prazo_garantia_dias} dias`} />
                <CampoA4 titulo="Válida até" valor={formatarData(fimGarantia)} destaque />
                <CampoA4 titulo="Valor da venda" valor={formatarMoeda(garantia.valor_venda)} />
              </BlocoA4>
            </div>

            <div style={{ marginTop: '8mm', border: '1px solid #cfe5ee', borderRadius: '8px', overflow: 'hidden' }}>
              <div style={{ background: '#0a6787', color: '#ffffff', padding: '3.5mm 5mm', fontSize: '12px', fontWeight: 900 }}>Produto vendido</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0', padding: '4mm 5mm' }}>
                <CampoA4 titulo="Peça" valor={produto.nome} destaque />
                <CampoA4 titulo="Marca" valor={valorOuNaoInformado(produto.marca)} />
                <CampoA4 titulo="Modelo" valor={valorOuNaoInformado(produto.modelo)} />
                <CampoA4 titulo="Versão" valor={valorOuNaoInformado(produto.versao)} />
                <CampoA4 titulo="Código" valor={valorOuNaoInformado(produto.codigo)} />
                <CampoA4 titulo="Condição / estado" valor={`${valorOuNaoInformado(produto.condicao)} / ${valorOuNaoInformado(produto.estado)}`} />
              </div>
            </div>

            {garantia.observacoes && (
              <div style={{ marginTop: '6mm', borderRadius: '8px', background: '#fff9d8', padding: '4mm 5mm', fontSize: '10px' }}>
                <strong>Observação da venda:</strong> {garantia.observacoes}
              </div>
            )}

            <section style={{ marginTop: '8mm', fontSize: '10px', lineHeight: 1.55 }}>
              <h2 style={{ margin: '0 0 3mm', color: '#0a6787', fontSize: '13px' }}>Termos da garantia</h2>
              <p style={{ margin: '0 0 2.5mm' }}>Esta garantia cobre exclusivamente defeitos técnicos do produto descrito neste certificado, identificados durante avaliação pela 8K Eletrônica, dentro do prazo informado acima.</p>
              <p style={{ margin: '0 0 2.5mm' }}>Não estão cobertos mau uso, queda, quebra, trinca, riscos, líquido, oxidação, queima, curto, instalação inadequada, adaptação, incompatibilidade causada por modelo informado incorretamente, violação de etiqueta ou tentativa de reparo por terceiros.</p>
              <p style={{ margin: 0 }}>Para solicitar análise, apresente este certificado e o produto completo. A solução poderá ocorrer por reparo, troca por item equivalente ou reembolso, conforme avaliação técnica e disponibilidade.</p>
            </section>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14mm', marginTop: '28mm', fontSize: '10px', textAlign: 'center' }}>
              <div style={{ borderTop: '1px solid #171717', paddingTop: '3mm' }}>Assinatura do cliente</div>
              <div style={{ borderTop: '1px solid #171717', paddingTop: '3mm' }}>Assinatura do responsável</div>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

function LinhaTermica({ titulo, valor, forte = false }: { titulo: string; valor: string; forte?: boolean }) {
  return (
    <div style={{ display: 'flex', gap: '2mm', marginBottom: '1.25mm', alignItems: 'baseline' }}>
      <span style={{ flex: '0 0 auto', fontSize: '7px', fontWeight: 900 }}>{titulo}:</span>
      <span style={{ overflowWrap: 'anywhere', fontWeight: forte ? 900 : 400 }}>{valor}</span>
    </div>
  );
}
function BlocoA4({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section style={{ border: '1px solid #cfe5ee', borderRadius: '8px', overflow: 'hidden' }}>
      <h2 style={{ margin: 0, background: '#f0f9ff', color: '#0a6787', padding: '3mm 4mm', fontSize: '11px' }}>{titulo}</h2>
      <div style={{ padding: '3mm 4mm' }}>{children}</div>
    </section>
  );
}

function CampoA4({ titulo, valor, destaque = false }: { titulo: string; valor: string; destaque?: boolean }) {
  return (
    <div style={{ marginBottom: '2.5mm', paddingRight: '3mm' }}>
      <div style={{ color: '#64748b', fontSize: '8px', fontWeight: 700, textTransform: 'uppercase' }}>{titulo}</div>
      <div style={{ color: destaque ? '#0a6787' : '#171717', fontSize: destaque ? '11px' : '10px', fontWeight: destaque ? 900 : 600, overflowWrap: 'anywhere' }}>{valor}</div>
    </div>
  );
}
