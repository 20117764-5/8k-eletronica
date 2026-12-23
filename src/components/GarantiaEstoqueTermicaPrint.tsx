import Image from 'next/image';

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

function observacaoDaVenda(observacoes: string | null) {
  if (!observacoes) return '';

  return observacoes
    .split('|')
    .map((parte) => parte.trim())
    .filter((parte) => !/^cliente garantia:/i.test(parte) && !/^telefone garantia:/i.test(parte))
    .join(' | ');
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
  const observacao = observacaoDaVenda(venda.observacoes);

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
            <div style={{ marginTop: '1mm', borderTop: '1px solid #111111', paddingTop: '1mm', fontSize: '7.5px', fontWeight: 700 }}>VENDA #{venda.id} · REIMPRESSÃO</div>
          </div>

          <section style={{ borderTop: '1px solid #111111', paddingTop: '2.5mm' }}>
            <div style={{ marginBottom: '1.5mm', fontSize: '7px', fontWeight: 900, letterSpacing: '0.08em' }}>DADOS DO CLIENTE</div>
            <LinhaTermica titulo="NOME" valor={clienteNome} forte />
            {clienteTelefone && <LinhaTermica titulo="TELEFONE" valor={clienteTelefone} />}
          </section>

          <section style={{ marginTop: '3mm', border: '1.5px solid #111111', padding: '2.5mm' }}>
            <div style={{ marginBottom: '1.5mm', fontSize: '7px', fontWeight: 900, letterSpacing: '0.08em' }}>PRODUTO GARANTIDO</div>
            <div style={{ marginBottom: '2mm', fontSize: '11px', fontWeight: 900, lineHeight: 1.18 }}>{produtoNome}</div>
            <LinhaTermica titulo="SKU" valor={produto?.codigo_sku || 'Não informado'} />
            <LinhaTermica titulo="MARCA / MODELO" valor={`${produto?.marca || 'Sem marca'} / ${produto?.modelo_compativel || 'Sem modelo'}`} />
            <LinhaTermica titulo="CONDIÇÃO" valor={produto?.condicao || 'Não informada'} />
          </section>

          <section style={{ marginTop: '3mm', borderTop: '1px solid #111111', borderBottom: '1px solid #111111', padding: '2.5mm 0' }}>
            <LinhaTermica titulo="QUANTIDADE" valor={String(quantidade)} />
            <LinhaTermica titulo="VALOR VENDIDO" valor={formatarMoeda(total)} forte />
            <LinhaTermica titulo="PAGAMENTO" valor={venda.forma_pagamento || 'Não informado'} />
            <LinhaTermica titulo="DATA DA VENDA" valor={formatarDataHora(venda.data_venda)} />
          </section>

          <div style={{ margin: '3mm 0', border: '2px double #111111', padding: '2.5mm', textAlign: 'center' }}>
            <div style={{ fontSize: '11px', fontWeight: 900, letterSpacing: '0.03em' }}>GARANTIA 8K · 90 DIAS</div>
            <div style={{ marginTop: '1mm', borderTop: '1px solid #111111', paddingTop: '1mm', fontSize: '10px', fontWeight: 900 }}>VÁLIDA ATÉ {formatarData(validade)}</div>
          </div>

          {observacao && <div style={{ marginBottom: '3mm', border: '1px solid #111111', padding: '2mm', fontSize: '8px' }}><strong>OBSERVAÇÃO:</strong> {observacao}</div>}

          <div style={{ borderTop: '1px dashed #111111', paddingTop: '3mm', fontSize: '7.5px', textAlign: 'justify' }}>
            <strong>TERMOS DA GARANTIA:</strong> Cobre defeito de fabricação confirmado em avaliação. Não cobre mau uso, queda, quebra, líquido, oxidação, queima, instalação inadequada, incompatibilidade de modelo, violação ou reparo por terceiros. Apresente este certificado e o produto para análise.
          </div>
          <footer style={{ marginTop: '4mm', borderTop: '2px solid #111111', paddingTop: '3mm', textAlign: 'center' }}>
            <div style={{ fontSize: '9px', fontWeight: 900 }}>8K ELETRÔNICA · GARANTIA COM CONFIANÇA</div>
            <div style={{ marginTop: '1mm', fontSize: '7.5px', fontWeight: 700 }}>Guarde este comprovante. Obrigado pela preferência!</div>
          </footer>
        </div>
      </section>
    </>
  );
}
