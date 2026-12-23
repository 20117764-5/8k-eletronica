export interface VendaGarantiaEstoqueTermica {
  id: number;
  estoque_id: number | null;
  produto_nome: string | null;
  quantidade: number;
  valor_unitario: number | null;
  desconto: number | null;
  valor_total: number;
  forma_pagamento: string | null;
  data_venda: string;
  observacoes: string | null;
}

export interface ProdutoGarantiaEstoqueTermica {
  id: number;
  codigo_sku: string | null;
  nome: string | null;
  categoria: string | null;
  tipo_aparelho?: string | null;
  subcategoria?: string | null;
  marca: string | null;
  modelo_compativel: string | null;
  valor_venda: number | null;
  condicao: string | null;
  observacoes?: string | null;
}

interface GarantiaEstoqueTermicaPrintProps {
  venda: VendaGarantiaEstoqueTermica;
  produto?: ProdutoGarantiaEstoqueTermica;
  clienteNome: string;
  clienteTelefone: string;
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

function formatarMoeda(valor: number) {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function calcularDataGarantia(dataVenda: string) {
  const data = new Date(dataVenda);
  data.setDate(data.getDate() + 90);
  return data;
}

function LinhaTermica({ titulo, valor, forte = false }: { titulo: string; valor: string; forte?: boolean }) {
  return (
    <div style={{ display: 'flex', gap: '2mm', marginBottom: '1.25mm', alignItems: 'baseline' }}>
      <span style={{ flex: '0 0 auto', fontSize: '7px', fontWeight: 900 }}>{titulo}:</span>
      <span style={{ overflowWrap: 'anywhere', fontWeight: forte ? 900 : 400 }}>{valor}</span>
    </div>
  );
}

export function GarantiaEstoqueTermicaPrint({ venda, produto, clienteNome, clienteTelefone }: GarantiaEstoqueTermicaPrintProps) {
  const quantidade = venda.quantidade || 1;
  const desconto = Number(venda.desconto || 0);
  const valorUnitario = Number(venda.valor_unitario ?? produto?.valor_venda ?? 0);
  const subtotal = valorUnitario * quantidade;
  const total = Number(venda.valor_total || Math.max(subtotal - desconto, 0));
  const produtoNome = venda.produto_nome || produto?.nome || 'Produto não informado';
  const validade = calcularDataGarantia(venda.data_venda);

  return (
    <>
      <style>{`
        @page { size: 80mm auto; margin: 0; }
        .garantia-estoque-termica { display: none; }
        @media print {
          html, body { background: #ffffff !important; }
          body * { visibility: hidden !important; }
          .garantia-estoque-termica, .garantia-estoque-termica * { visibility: visible !important; }
          .garantia-estoque-termica {
            display: block !important;
            position: fixed !important;
            inset: 0 !important;
            color: #111111 !important;
            background: #ffffff !important;
          }
        }
      `}</style>

      <section className="garantia-estoque-termica">
        <div style={{ width: '80mm', boxSizing: 'border-box', padding: '4mm 4mm 5mm', fontFamily: 'Arial, sans-serif', fontSize: '10px', lineHeight: 1.35 }}>
          <header style={{ borderBottom: '1px dashed #111111', paddingBottom: '3mm', textAlign: 'center' }}>
            <div style={{ fontSize: '16px', fontWeight: 900, letterSpacing: '0.05em' }}>8K ELETRÔNICA</div>
            <div style={{ fontSize: '9px', fontWeight: 700 }}>ASSISTÊNCIA TÉCNICA</div>
            <div style={{ marginTop: '1mm', fontSize: '8px' }}>CNPJ 68.753.232/0001-54</div>
          </header>

          <div style={{ padding: '3mm 0', textAlign: 'center' }}>
            <div style={{ fontSize: '13px', fontWeight: 900 }}>CERTIFICADO DE GARANTIA</div>
            <div style={{ marginTop: '1mm', fontSize: '8px' }}>VENDA #{venda.id} · REIMPRESSO EM {new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</div>
          </div>

          <div style={{ borderTop: '1px dashed #111111', borderBottom: '1px dashed #111111', padding: '3mm 0' }}>
            <LinhaTermica titulo="CLIENTE" valor={clienteNome} />
            {clienteTelefone && <LinhaTermica titulo="TELEFONE" valor={clienteTelefone} />}
            <LinhaTermica titulo="PRODUTO" valor={produtoNome} forte />
            <LinhaTermica titulo="SKU" valor={produto?.codigo_sku || 'Não informado'} />
            <LinhaTermica titulo="MARCA / MODELO" valor={`${produto?.marca || 'Sem marca'} / ${produto?.modelo_compativel || 'Sem modelo'}`} />
            <LinhaTermica titulo="CONDIÇÃO" valor={produto?.condicao || 'Não informada'} />
            <LinhaTermica titulo="QTD." valor={String(quantidade)} />
            <LinhaTermica titulo="VALOR VENDIDO" valor={formatarMoeda(total)} />
            <LinhaTermica titulo="PAGAMENTO" valor={venda.forma_pagamento || 'Não informado'} />
          </div>

          <div style={{ margin: '3mm 0', border: '1px solid #111111', padding: '2.5mm', textAlign: 'center' }}>
            <div style={{ fontSize: '11px', fontWeight: 900 }}>GARANTIA DE 90 DIAS</div>
            <div style={{ marginTop: '1mm', fontWeight: 700 }}>Válida até {formatarData(validade)}</div>
            <div style={{ marginTop: '1mm', fontSize: '8px' }}>Venda em {formatarDataHora(venda.data_venda)}</div>
          </div>

          {venda.observacoes && <div style={{ marginBottom: '3mm', fontSize: '8px' }}><strong>OBSERVAÇÃO:</strong> {venda.observacoes}</div>}

          <div style={{ borderTop: '1px dashed #111111', paddingTop: '3mm', fontSize: '8px', textAlign: 'justify' }}>
            <strong>TERMOS:</strong> A garantia cobre defeito de fabricação confirmado em avaliação. Não cobre mau uso, queda, quebra, líquido, oxidação, queima, instalação inadequada, incompatibilidade de modelo, violação ou reparo por terceiros. Apresente este certificado e o produto para análise.
          </div>
          <footer style={{ marginTop: '4mm', borderTop: '1px dashed #111111', paddingTop: '3mm', textAlign: 'center', fontSize: '8px', fontWeight: 700 }}>
            Guarde este comprovante. Obrigado pela preferência!
          </footer>
        </div>
      </section>
    </>
  );
}
