"use client";

import { useCallback, useEffect, useState, Suspense } from 'react';
import { supabase } from '@/lib/supabase';
import ReceitaModal from './ReceitaModal';
import EditarLancamento, { type LancamentoEditavel } from './EditarLancamento';
import { liquidoRegistrado } from '@/lib/taxasCartao';
import { buildPdfHeader, getPdfBrandImage } from '@/lib/pdfBranding';

// PDFMake Configurações
import * as pdfMakeModule from 'pdfmake/build/pdfmake';
import * as pdfFontsModule from 'pdfmake/build/vfs_fonts';
import { TDocumentDefinitions } from 'pdfmake/interfaces';

interface PdfMakeType {
  vfs: Record<string, string>;
  createPdf: (docDefinition: TDocumentDefinitions) => { print: () => void; download: (name: string) => void; };
  default?: unknown;
}
interface PdfFontsType {
  pdfMake?: { vfs: Record<string, string> };
  vfs?: Record<string, string>;
  default?: unknown;
}

const pdfMakeImport = pdfMakeModule as unknown as PdfMakeType;
const pdfFontsImport = pdfFontsModule as unknown as PdfFontsType;
const pdfMake = (pdfMakeImport.default || pdfMakeImport) as PdfMakeType;
const pdfFonts = (pdfFontsImport.default || pdfFontsImport) as PdfFontsType;
if (pdfMake && !pdfMake.vfs) {
  pdfMake.vfs = pdfFonts.pdfMake ? pdfFonts.pdfMake.vfs : (pdfFonts.vfs || {});
}

interface Transacao {
  editavel?: LancamentoEditavel;
  id_unica: string;
  tipo: 'ENTRADA' | 'SAIDA';
  descricao: string;
  categoria: string;
  valor: number;
  data: string;
  os_id?: number;
  forma_pagamento?: string;
  observacoes?: string;
  numero_parcela?: number;
  total_parcelas?: number;
  valor_liquido?: number | null;
  valor_taxa_cartao?: number;
}

type NovaDespesa = {
  descricao: string;
  valor: number;
  categoria: string;
  data_despesa: string;
  forma_pagamento: string;
  parcelas: number;
};

const CATEGORIAS_DESPESA = [
  "Aluguel", "Energia Elétrica", "Água", "Internet / Telefone", 
  "Material de Limpeza", "Peças",
  "Salários / Comissões", "Impostos / Taxas", "Ferramentas / Equipamentos", "Outros"
];

const FORMAS_PAGAMENTO_DESPESA = [
  'Dinheiro', 'PIX', 'Cartão de Crédito', 'Cartão de Débito', 'Transferência', 'Boleto', 'Mercado Pago', 'Outro'
];

function criarNovaDespesa(): NovaDespesa {
  return {
    descricao: '',
    valor: 0,
    categoria: CATEGORIAS_DESPESA[0],
    data_despesa: new Date().toISOString().slice(0, 10),
    forma_pagamento: 'Dinheiro',
    parcelas: 1,
  };
}

function distribuirValorEmParcelas(valorTotal: number, parcelas: number) {
  const quantidade = Math.min(12, Math.max(1, Math.trunc(parcelas) || 1));
  const totalEmCentavos = Math.round((Number(valorTotal) || 0) * 100);
  const valorBase = Math.floor(totalEmCentavos / quantidade);
  const centavosRestantes = totalEmCentavos % quantidade;

  return Array.from({ length: quantidade }, (_, indice) =>
    (valorBase + (indice < centavosRestantes ? 1 : 0)) / 100
  );
}

function dataDaParcela(dataBase: string, indiceParcela: number) {
  const [ano, mes, dia] = dataBase.split('-').map(Number);
  const ultimoDiaDoMes = new Date(ano, mes + indiceParcela, 0).getDate();
  const data = new Date(ano, mes - 1 + indiceParcela, Math.min(dia, ultimoDiaDoMes), 12);
  return data.toISOString();
}

function normalizarTexto(valor?: string | null) {
  return (valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function isDespesaDeEstoque(categoria?: string | null) {
  const texto = normalizarTexto(categoria);
  return texto.includes('compra') && texto.includes('estoque') && texto.includes('pe');
}

function FinanceiroForm() {
  const [editando, setEditando] = useState<LancamentoEditavel | null>(null);
  const [avisoEdicao, setAvisoEdicao] = useState('');
  const [excluindoLancamento, setExcluindoLancamento] = useState<string | null>(null);
  const [isReceitaModalOpen, setIsReceitaModalOpen] = useState(false);
  const [erroFinanceiro, setErroFinanceiro] = useState('');
  const [mesAtual, setMesAtual] = useState(new Date());
  const [transacoes, setTransacoes] = useState<Transacao[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Estados do Modal de Nova Despesa
  const [isDespesaModalOpen, setIsDespesaModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [novaDespesa, setNovaDespesa] = useState<NovaDespesa>(criarNovaDespesa);

  const mesFormatado = mesAtual.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).toUpperCase();
  const mesAnterior = () => setMesAtual(new Date(mesAtual.getFullYear(), mesAtual.getMonth() - 1, 1));
  const proximoMes = () => setMesAtual(new Date(mesAtual.getFullYear(), mesAtual.getMonth() + 1, 1));

  const fetchFinanceiro = useCallback(async () => {
    setIsLoading(true);
    setErroFinanceiro('');
    const primeiroDia = new Date(mesAtual.getFullYear(), mesAtual.getMonth(), 1).toISOString();
    const ultimoDia = new Date(mesAtual.getFullYear(), mesAtual.getMonth() + 1, 0, 23, 59, 59).toISOString();

    try {
      // 1. Busca ENTRADAS (Ordens de Servico entregues e reparadas)
      const { data: osData, error: osError } = await supabase
        .from('ordens_servico')
        .select('*, cliente:clientes(nome_completo)')
        .gte('data_encerramento', primeiroDia)
        .lte('data_encerramento', ultimoDia)
        .not('valor_final', 'is', null);

      if (osError) throw osError;

      // 2. Busca SAÍDAS (Tabela de Despesas)
      const { data: despesasData, error: despError } = await supabase
        .from('despesas')
        .select('*')
        .gte('data_despesa', primeiroDia)
        .lte('data_despesa', ultimoDia);

      if (despError) throw despError;

      const ano = mesAtual.getFullYear();
      const mes = String(mesAtual.getMonth() + 1).padStart(2, '0');
      const fim = String(new Date(ano, mesAtual.getMonth() + 1, 0).getDate()).padStart(2, '0');
      const { data: receitasData, error: receitasError } = await supabase
        .from('receitas_manuais')
        .select('id, descricao, categoria, valor, data_receita, forma_pagamento, observacoes')
        .gte('data_receita', `${ano}-${mes}-01`)
        .lte('data_receita', `${ano}-${mes}-${fim}`);
      if (receitasError) {
        console.error('Erro ao carregar receitas manuais:', receitasError);
        setErroFinanceiro('As receitas manuais não puderam ser carregadas. Os totais abaixo estão incompletos. Verifique a conexão e a ativação do cadastro de receitas no banco de dados.');
      }

      // 3. Unifica e Ordena tudo
      const extrato: Transacao[] = [];

      receitasData?.forEach(receita => extrato.push({
        editavel: { id: String(receita.id), tabela: 'receitas_manuais', descricao: receita.descricao, valor: Number(receita.valor), categoria: receita.categoria, data: receita.data_receita, forma_pagamento: receita.forma_pagamento, observacoes: receita.observacoes || '' },
        id_unica: `receita-${receita.id}`,
        tipo: 'ENTRADA',
        descricao: receita.descricao,
        categoria: receita.categoria,
        valor: Number(receita.valor),
        data: `${receita.data_receita}T12:00:00`,
        forma_pagamento: receita.forma_pagamento,
        observacoes: receita.observacoes || undefined,
        valor_liquido: Number(receita.valor), // Receitas manuais já são valores recebidos.
        valor_taxa_cartao: 0,
      }));

      osData?.forEach(os => {
        const isEntregueReparado =
          os.condicao_encerramento === 'Entregue e Reparado' ||
          os.status === 'Entregue e Reparado';

        if (isEntregueReparado && os.valor_final && os.valor_final > 0) {
          // CORREÇÃO: Definindo o tipo exato em vez de usar 'any' para agradar o ESLint
          const clienteObj = os.cliente as { nome_completo: string } | { nome_completo: string }[] | null;
          const clienteNome = Array.isArray(clienteObj) ? clienteObj[0]?.nome_completo : clienteObj?.nome_completo;

          extrato.push({
            id_unica: `os-${os.id}`,
            tipo: 'ENTRADA',
            descricao: `O.S. ${String(os.id).padStart(5, '0')} - ${clienteNome || 'Desconhecido'} (${os.aparelho_tipo})`,
            categoria: 'Receita de Serviços',
            valor: Number(os.valor_final),
            data: os.data_encerramento as string,
            os_id: os.id,
            forma_pagamento: os.forma_pagamento === 'Cartão de Crédito'
              ? `${os.forma_pagamento} (${os.parcelas ? `${os.parcelas}x` : 'parcelas não registradas'})`
              : os.forma_pagamento || undefined,
            valor_liquido: liquidoRegistrado(Number(os.valor_final), os.forma_pagamento, os.valor_liquido),
            valor_taxa_cartao: Number(os.valor_taxa_cartao || 0),
          });
        }
      });

      despesasData?.forEach(desp => {
        if (isDespesaDeEstoque(desp.categoria)) {
          return;
        }

        extrato.push({
          id_unica: `desp-${desp.id}`,
          editavel: {
            id: String(desp.id),
            tabela: 'despesas',
            descricao: desp.descricao,
            valor: Number(desp.valor),
            categoria: desp.categoria,
            data: desp.data_despesa,
            forma_pagamento: desp.forma_pagamento || undefined,
            numero_parcela: desp.numero_parcela ? Number(desp.numero_parcela) : undefined,
            total_parcelas: desp.total_parcelas ? Number(desp.total_parcelas) : undefined,
          },
          tipo: 'SAIDA',
          descricao: desp.descricao,
          categoria: desp.categoria,
          valor: Number(desp.valor),
          data: desp.data_despesa,
          forma_pagamento: desp.forma_pagamento || undefined,
          numero_parcela: desp.numero_parcela ? Number(desp.numero_parcela) : undefined,
          total_parcelas: desp.total_parcelas ? Number(desp.total_parcelas) : undefined,
        });
      });

      // Ordena por data (mais recente primeiro)
      extrato.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
      
      setTransacoes(extrato);
    } catch (error) {
      console.error("Erro ao buscar dados financeiros:", error);
      setTransacoes([]);
      setErroFinanceiro('Não foi possível carregar o financeiro. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  }, [mesAtual]);

  useEffect(() => {
    fetchFinanceiro();
  }, [fetchFinanceiro]);

  const handleSalvarDespesa = async (e: React.FormEvent) => {
    e.preventDefault();
    const descricao = novaDespesa.descricao.trim();
    const parcelas = Math.min(12, Math.max(1, Math.trunc(Number(novaDespesa.parcelas) || 1)));
    const valor = Number(novaDespesa.valor);

    if (!descricao || !Number.isFinite(valor) || valor <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(novaDespesa.data_despesa)) {
      alert('Informe descrição, data e um valor maior que zero.');
      return;
    }

    setIsSubmitting(true);
    try {
      const valoresParcelas = distribuirValorEmParcelas(valor, parcelas);
      const grupoParcelamento = parcelas > 1
        ? `despesa-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
        : null;
      const despesas = valoresParcelas.map((valorParcela, indice) => ({
        descricao: parcelas > 1 ? `${descricao} — Parcela ${indice + 1}/${parcelas}` : descricao,
        valor: valorParcela,
        categoria: novaDespesa.categoria,
        data_despesa: dataDaParcela(novaDespesa.data_despesa, indice),
        forma_pagamento: novaDespesa.forma_pagamento,
        numero_parcela: indice + 1,
        total_parcelas: parcelas,
        grupo_parcelamento: grupoParcelamento,
      }));

      const { error } = await supabase.from('despesas').insert(despesas);

      if (error) throw error;

      setIsDespesaModalOpen(false);
      setNovaDespesa(criarNovaDespesa());
      const [ano, mes] = novaDespesa.data_despesa.split('-').map(Number);
      setMesAtual(new Date(ano, mes - 1, 1));
      alert(parcelas > 1 ? `${parcelas} parcelas foram lançadas nos respectivos meses.` : 'Despesa registrada com sucesso!');
    } catch (error) {
      console.error(error);
      alert('Erro ao registrar a despesa. Se esta é a primeira despesa parcelada, execute o arquivo ativar-despesas-parceladas.sql no Supabase e tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExcluirLancamento = async (lancamento: LancamentoEditavel) => {
    const ehReceita = lancamento.tabela === 'receitas_manuais';
    const tipo = ehReceita ? 'receita' : 'despesa';
    const chave = `${lancamento.tabela}-${lancamento.id}`;
    const parcela = !ehReceita && (lancamento.total_parcelas || 1) > 1
      ? ` (parcela ${lancamento.numero_parcela || 1} de ${lancamento.total_parcelas})`
      : '';

    if (!window.confirm(`Excluir definitivamente esta ${tipo}${parcela}?\n\n${lancamento.descricao}\nR$ ${lancamento.valor.toFixed(2)}\n\nEsta ação não pode ser desfeita.`)) {
      return;
    }

    setExcluindoLancamento(chave);
    try {
      const { data, error } = await supabase
        .from(lancamento.tabela)
        .delete()
        .eq('id', lancamento.id)
        .select('id');

      if (error) throw error;
      if (!data?.length) throw new Error('Lançamento não encontrado para exclusão.');

      setAvisoEdicao(`${ehReceita ? 'Receita' : 'Despesa'} excluída. Os totais e o extrato foram recalculados.`);
      await fetchFinanceiro();
    } catch (error) {
      console.error(`Erro ao excluir ${tipo}:`, error);
      alert(`Não foi possível excluir a ${tipo}. Execute o arquivo ativar-exclusao-financeiro.sql no Supabase e tente novamente.`);
    } finally {
      setExcluindoLancamento(null);
    }
  };

  // ==========================================
  // CÁLCULOS E KPI'S
  // ==========================================
  const totalEntradas = transacoes.filter(t => t.tipo === 'ENTRADA').reduce((acc, curr) => acc + curr.valor, 0);
  const entradas = transacoes.filter(t => t.tipo === 'ENTRADA');
  const totalReceitasLiquidas = entradas.reduce((acc, t) => acc + Math.round((t.valor_liquido ?? 0) * 100), 0) / 100;
  const totalTaxasCartao = entradas.reduce((acc, t) => acc + Math.round((t.valor_taxa_cartao || 0) * 100), 0) / 100;
  const receitasSemTaxa = entradas.filter(t => t.valor_liquido == null).length;
  const totalSaidas = transacoes.filter(t => t.tipo === 'SAIDA').reduce((acc, curr) => acc + curr.valor, 0);
  const saldoLiquido = totalEntradas - totalSaidas;
  const isPositivo = saldoLiquido >= 0;

  // Cálculos para o Gráfico de Barras CSS
  const maxBarValue = Math.max(totalEntradas, totalSaidas, 1); // Evita divisão por 0
  const percEntradas = (totalEntradas / maxBarValue) * 100;
  const percSaidas = (totalSaidas / maxBarValue) * 100;

  // Cálculo de Despesas por Categoria (Para o gráfico menor)
  const despesasPorCat = CATEGORIAS_DESPESA.map(cat => {
    const total = transacoes.filter(t => t.tipo === 'SAIDA' && t.categoria === cat).reduce((acc, curr) => acc + curr.valor, 0);
    return { categoria: cat, total };
  }).filter(d => d.total > 0).sort((a, b) => b.total - a.total);


  // ==========================================
  // GERAR EXTRATO EM PDF
  // ==========================================
  const imprimirExtrato = async () => {
    if (transacoes.length === 0) return alert("Não há transações para imprimir neste mês.");
    const brandImage = await getPdfBrandImage();

    const tableBody = transacoes.map(t => [
      new Date(t.data).toLocaleDateString('pt-BR'),
      [t.descricao, t.forma_pagamento, t.observacoes].filter(Boolean).join(' — '),
      t.categoria,
      { text: t.tipo === 'ENTRADA' ? `R$ ${t.valor.toFixed(2)}` : '', color: 'green', alignment: 'right' as const },
      { text: t.tipo === 'SAIDA' ? `R$ ${t.valor.toFixed(2)}` : '', color: 'red', alignment: 'right' as const }
    ]);

    const docDefinition: TDocumentDefinitions = {
      pageSize: 'A4', pageMargins: [30, 40, 30, 40],
      defaultStyle: { fontSize: 9 },
      content: [
        buildPdfHeader({
          brandImage,
          title: `EXTRATO FINANCEIRO - ${mesFormatado}`,
          rightLines: [
            { text: `Receitas: R$ ${totalEntradas.toFixed(2)}`, bold: true, color: '#047857' },
            { text: `Despesas: R$ ${totalSaidas.toFixed(2)}`, bold: true, color: '#b91c1c' },
            { text: `Saldo: R$ ${saldoLiquido.toFixed(2)}`, bold: true, color: isPositivo ? '#111111' : '#b91c1c' },
            { text: `Receitas após taxas${receitasSemTaxa ? ' (parcial)' : ''}: R$ ${totalReceitasLiquidas.toFixed(2)}`, bold: true, color: '#047857' },
            { text: `Taxas registradas: R$ ${totalTaxasCartao.toFixed(2)}`, color: '#b91c1c' },
          ],
        }),
        
        // Resumo
        {
          table: {
            widths: ['*', '*', '*'],
            body: [
              [
                { text: `RECEITAS (Entradas):\nR$ ${totalEntradas.toFixed(2)}`, bold: true, fillColor: '#ecfdf5', color: '#047857', margin: [5, 10, 5, 10], alignment: 'center' },
                { text: `DESPESAS (Saídas):\nR$ ${totalSaidas.toFixed(2)}`, bold: true, fillColor: '#fef2f2', color: '#b91c1c', margin: [5, 10, 5, 10], alignment: 'center' },
                { text: `SALDO:\nR$ ${saldoLiquido.toFixed(2)}`, bold: true, fillColor: isPositivo ? '#eff6ff' : '#fef2f2', color: isPositivo ? '#1d4ed8' : '#b91c1c', margin: [5, 10, 5, 10], alignment: 'center' }
              ]
            ]
          },
          layout: 'noBorders',
          margin: [0, 0, 0, 20]
        },

        ...(receitasSemTaxa ? [{ text: `${receitasSemTaxa} O.S. no cartão sem taxa registrada não incluída(s) no total após taxas.`, color: '#b45309', margin: [0, 0, 0, 10] as [number, number, number, number] }] : []),
        { text: 'MOVIMENTAÇÃO DETALHADA (VALORES ORIGINAIS)', bold: true, margin: [0, 0, 0, 10] },
        
        {
          table: {
            headerRows: 1,
            widths: ['auto', '*', 'auto', 'auto', 'auto'],
            body: [
              [
                { text: 'Data', bold: true, fillColor: '#0a6787', color: 'white' },
                { text: 'Descrição', bold: true, fillColor: '#0a6787', color: 'white' },
                { text: 'Categoria', bold: true, fillColor: '#0a6787', color: 'white' },
                { text: 'Entrada (+)', bold: true, fillColor: '#0a6787', color: 'white', alignment: 'right' as const },
                { text: 'Saída (-)', bold: true, fillColor: '#0a6787', color: 'white', alignment: 'right' as const }
              ],
              ...tableBody
            ]
          },
          layout: { fillColor: function (i) { return (i % 2 === 0 && i !== 0) ? '#f8fcff' : null; } }
        },
        
        { text: '\n\nGerado pelo Sistema 8K Eletrônica em: ' + new Date().toLocaleString('pt-BR'), fontSize: 8, alignment: 'right', color: 'gray' }
      ]
    };

    pdfMake.createPdf(docDefinition).print();
  };


  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12 relative">
      
      {/* HEADER E NAVEGAÇÃO DE MESES */}
      <div className="bg-[#0a6787] p-8 rounded-3xl shadow-lg relative overflow-hidden flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="absolute -right-10 -top-10 text-9xl opacity-10">💰</div>
        <div className="relative z-10 text-center md:text-left">
          <h2 className="text-3xl font-black text-white">Gestão Financeira</h2>
          <p className="text-[#a3d8e8] font-medium mt-1">Despesas, receitas de O.S., vendas e outros serviços.</p>
        </div>

        <div className="flex flex-col items-center gap-3 relative z-10">
          <div className="flex items-center gap-2 bg-white/10 p-1.5 rounded-2xl border border-white/20 backdrop-blur-sm">
            <button onClick={mesAnterior} className="w-10 h-10 flex items-center justify-center bg-white/20 rounded-xl text-white font-bold hover:bg-white hover:text-[#0a6787] transition-all">&lt;</button>
            <span className="w-40 text-center font-black text-white uppercase tracking-wider text-sm">{mesFormatado}</span>
            <button onClick={proximoMes} className="w-10 h-10 flex items-center justify-center bg-white/20 rounded-xl text-white font-bold hover:bg-white hover:text-[#0a6787] transition-all">&gt;</button>
          </div>
          <button onClick={() => setIsReceitaModalOpen(true)} className="px-6 py-3 w-full bg-emerald-600 text-white font-black rounded-xl hover:bg-emerald-700 transition-all shadow-lg">+ Adicionar receita</button>
          <button onClick={() => setIsDespesaModalOpen(true)} className="px-6 py-3 w-full bg-red-500 text-white font-black rounded-xl hover:bg-red-600 transition-all shadow-lg flex items-center justify-center gap-2">
            <span>💸</span> Lançar Despesa
          </button>
        </div>
      </div>

      {/* KPI'S E GRÁFICOS */}
      {avisoEdicao && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm font-bold text-emerald-700">{avisoEdicao}</p>}
      {erroFinanceiro && <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm font-bold text-red-700">{erroFinanceiro}<button type="button" onClick={fetchFinanceiro} className="ml-3 underline">Tentar novamente</button></div>}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* COLUNA 1: CARDS DE RESUMO */}
        <div className="xl:col-span-1 space-y-4">
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-emerald-100 flex justify-between items-center relative overflow-hidden">
            <div className="absolute right-[-10px] bottom-[-10px] text-6xl opacity-10">📈</div>
            <div>
              <p className="text-xs font-bold text-emerald-600 uppercase mb-1">Receitas (antes das taxas)</p>
              <h3 className="text-3xl font-black text-emerald-500">R$ {totalEntradas.toFixed(2)}</h3>
            </div>
          </div>
          
          <div className="bg-emerald-50 p-6 rounded-3xl shadow-sm border border-emerald-200">
            <p className="text-xs font-bold text-emerald-700 uppercase mb-1">Receitas após taxas do cartão{receitasSemTaxa ? ' (parcial)' : ''}</p>
            <h3 className="text-3xl font-black text-emerald-700">R$ {totalReceitasLiquidas.toFixed(2)}</h3>
            <p className="text-xs text-emerald-800 mt-2">Taxas descontadas: R$ {totalTaxasCartao.toFixed(2)}</p>
            <p className="text-xs text-gray-600 mt-1">O.S. após taxas + receitas manuais pelo valor recebido. Total do mês de encerramento, antes das despesas.</p>
            {receitasSemTaxa > 0 && <p className="text-xs font-bold text-amber-800 mt-2">{receitasSemTaxa} O.S. no cartão sem taxa registrada fora deste total. O histórico anterior permanece sem cálculo presumido.</p>}
          </div>
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-red-100 flex justify-between items-center relative overflow-hidden">
             <div className="absolute right-[-10px] bottom-[-10px] text-6xl opacity-10">📉</div>
            <div>
              <p className="text-xs font-bold text-red-500 uppercase mb-1">Despesas (Saídas)</p>
              <h3 className="text-3xl font-black text-red-500">R$ {totalSaidas.toFixed(2)}</h3>
            </div>
          </div>

          <div className={`p-6 rounded-3xl shadow-sm border flex justify-between items-center relative overflow-hidden ${isPositivo ? 'bg-blue-50 border-blue-200' : 'bg-red-50 border-red-200'}`}>
            <div>
              <p className={`text-xs font-bold uppercase mb-1 ${isPositivo ? 'text-blue-600' : 'text-red-600'}`}>Saldo</p>
              <h3 className={`text-4xl font-black ${isPositivo ? 'text-blue-600' : 'text-red-600'}`}>R$ {saldoLiquido.toFixed(2)}</h3>
            </div>
          </div>
        </div>

        {/* COLUNA 2: GRÁFICOS VISUAIS CSS */}
        <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Gráfico 1: Receitas vs Despesas */}
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-[#e0f1f7] flex flex-col justify-center">
            <h3 className="text-sm font-black text-[#0a6787] uppercase mb-6 border-b border-[#e0f1f7] pb-2">Saúde Financeira</h3>
            
            <div className="space-y-6">
              <div>
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span className="text-emerald-500">Receitas</span>
                  <span className="text-emerald-500">{totalEntradas > 0 ? '100%' : '0%'} da meta de equilíbrio</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-4 overflow-hidden">
                  <div className="bg-emerald-500 h-4 rounded-full transition-all duration-1000" style={{ width: `${percEntradas}%` }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span className="text-red-500">Despesas</span>
                  <span className="text-red-500">{maxBarValue > 1 ? Math.round((totalSaidas / maxBarValue)*100) : 0}% consumido</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-4 overflow-hidden relative">
                  {/* Linha de aviso (Se a despesa passar da receita, fica vermelho total) */}
                  <div className={`h-4 rounded-full transition-all duration-1000 ${totalSaidas > totalEntradas ? 'bg-red-600' : 'bg-red-400'}`} style={{ width: `${percSaidas}%` }}></div>
                </div>
              </div>
            </div>
          </div>

          {/* Gráfico 2: Top Categorias de Despesa */}
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-[#e0f1f7]">
            <h3 className="text-sm font-black text-[#0a6787] uppercase mb-4 border-b border-[#e0f1f7] pb-2">Top Despesas</h3>
            {despesasPorCat.length === 0 ? (
              <div className="text-center text-gray-400 font-medium text-sm mt-10">Nenhuma despesa registrada.</div>
            ) : (
              <div className="space-y-3">
                {despesasPorCat.slice(0, 4).map((d, idx) => (
                  <div key={idx}>
                    <div className="flex justify-between text-[11px] font-bold mb-1 text-gray-600 uppercase">
                      <span>{d.categoria}</span>
                      <span>R$ {d.total.toFixed(2)}</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                      <div className="bg-amber-400 h-2 rounded-full" style={{ width: `${(d.total / totalSaidas) * 100}%` }}></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>

      {/* EXTRATO (LISTA DE TRANSAÇÕES) */}
      <div className="bg-white rounded-3xl shadow-sm border border-[#e0f1f7] overflow-hidden">
        
        <div className="p-5 bg-gradient-to-r from-[#f0f9ff] to-white border-b border-[#e0f1f7] flex justify-between items-center">
          <h3 className="font-bold text-[#0a6787] flex items-center gap-2">
            <span className="w-2 h-6 bg-[#38bdf8] rounded-full"></span>
            Extrato Detalhado
          </h3>
          <button disabled={isLoading || !!erroFinanceiro} onClick={imprimirExtrato} className="disabled:opacity-50 px-5 py-2 bg-white border border-[#a3d8e8] text-[#0a6787] font-bold rounded-xl hover:bg-[#e0f7ff] transition-all text-xs flex items-center gap-2 shadow-sm">
            <span>🖨️</span> Imprimir Extrato
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#f0f9ff]/50 text-[10px] font-bold text-[#73a8bd] uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4 w-10"></th>
                <th className="px-6 py-4">Data</th>
                <th className="px-6 py-4">Descrição / Origem</th>
                <th className="px-6 py-4">Categoria</th>
                <th className="px-6 py-4 text-right">Valor</th>
                <th className="px-6 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f9ff]">
              {isLoading ? (
                <tr><td colSpan={6} className="px-6 py-10 text-center text-[#38bdf8] font-bold animate-pulse">Carregando transações...</td></tr>
              ) : transacoes.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-gray-400 font-medium">Nenhuma movimentação neste mês.</td></tr>
              ) : (
                transacoes.map((t) => (
                  <tr key={t.id_unica} className="hover:bg-[#f8fcff] transition-colors group">
                    <td className="px-6 py-4 text-center">
                      {t.tipo === 'ENTRADA' ? (
                        <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-black">↓</div>
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-black">↑</div>
                      )}
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-500">
                      {new Date(t.data).toLocaleDateString('pt-BR')}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-[#0a6787]">{t.descricao}</div>
                      {t.forma_pagamento && <div className="text-xs text-gray-500 mt-1">{t.os_id ? 'Pagamento' : t.tipo === 'SAIDA' ? 'Despesa' : 'Receita manual'} · {t.forma_pagamento}</div>}
                      {t.tipo === 'SAIDA' && t.total_parcelas && t.total_parcelas > 1 && <div className="text-xs text-gray-500 mt-1">Parcela {t.numero_parcela || 1} de {t.total_parcelas}</div>}
                      {t.os_id && t.valor_liquido != null && <div className="text-xs text-emerald-700 mt-1">Taxa: R$ {(t.valor_taxa_cartao || 0).toFixed(2)} · Líquido: R$ {t.valor_liquido.toFixed(2)}</div>}
                      {t.os_id && t.valor_liquido == null && <div className="text-xs text-amber-700 mt-1">Taxa não registrada neste encerramento.</div>}
                      {t.observacoes && <div className="text-xs text-gray-500 mt-1 whitespace-pre-wrap">{t.observacoes}</div>}
                      {t.os_id && <div className="text-[10px] text-gray-400 uppercase mt-0.5">Venda de Serviço Registrada</div>}
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-[10px] font-bold uppercase">{t.categoria}</span>
                    </td>
                    <td className={`px-6 py-4 text-right font-black ${t.tipo === 'ENTRADA' ? 'text-emerald-500' : 'text-red-500'}`}>
                      {t.tipo === 'ENTRADA' ? '+' : '-'} R$ {t.valor.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {t.editavel ? (
                        <div className="flex justify-end gap-2">
                          <button type="button" disabled={excluindoLancamento === `${t.editavel.tabela}-${t.editavel.id}`} onClick={() => { setAvisoEdicao(''); setEditando(t.editavel!); }} aria-label={`Editar ${t.descricao}`} className="rounded-lg bg-[#e0f7ff] px-4 py-2 text-xs font-bold text-[#0a6787] hover:bg-[#0a6787] hover:text-white disabled:cursor-not-allowed disabled:opacity-50">Editar</button>
                          <button type="button" disabled={excluindoLancamento === `${t.editavel.tabela}-${t.editavel.id}`} onClick={() => handleExcluirLancamento(t.editavel!)} aria-label={`Excluir ${t.descricao}`} className="rounded-lg bg-red-50 px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50">{excluindoLancamento === `${t.editavel.tabela}-${t.editavel.id}` ? 'Excluindo...' : 'Excluir'}</button>
                        </div>
                      ) : <span className="text-xs text-gray-500">Via O.S.</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: LANÇAR DESPESA */}
      {editando && <EditarLancamento lancamento={editando} categoriasDespesa={CATEGORIAS_DESPESA} onClose={() => setEditando(null)} onSaved={data => {
        setEditando(null);
        setAvisoEdicao('Lançamento atualizado. Os totais e o extrato serão recalculados no mês da data informada.');
        const [ano, mes] = data.split('-').map(Number);
        setMesAtual(new Date(ano, mes - 1, 1));
      }} />}
      {isReceitaModalOpen && <ReceitaModal onClose={() => setIsReceitaModalOpen(false)} onSaved={(data) => {
        setIsReceitaModalOpen(false);
        const [ano, mes] = data.split('-').map(Number);
        setMesAtual(new Date(ano, mes - 1, 1));
      }} />}
      {isDespesaModalOpen && (
        <div className="fixed inset-0 bg-[#0a6787]/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden transform transition-all">
            <div className="p-6 bg-red-500 text-white flex justify-between items-center">
              <h3 className="text-xl font-black flex items-center gap-2"><span>💸</span> Lançar Saída / Despesa</h3>
              <button onClick={() => setIsDespesaModalOpen(false)} className="text-white hover:text-red-200 font-bold text-xl">✕</button>
            </div>

            <form onSubmit={handleSalvarDespesa} className="p-6 space-y-5 bg-[#f8fcff]">
              <div>
                <label className="block text-xs font-bold text-[#73a8bd] uppercase mb-1">Descrição Breve *</label>
                <input type="text" value={novaDespesa.descricao} onChange={(e) => setNovaDespesa({...novaDespesa, descricao: e.target.value})} className="w-full px-4 py-3 bg-white border border-[#e0f1f7] rounded-xl text-[#0a6787] font-bold outline-none focus:border-red-400" required placeholder="Ex: Conta de Luz, Aluguel Loja..." />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#73a8bd] uppercase mb-1">Valor (R$) *</label>
                  <input type="number" step="0.01" value={novaDespesa.valor || ''} onChange={(e) => setNovaDespesa({...novaDespesa, valor: Number(e.target.value)})} className="w-full px-4 py-3 bg-white border border-[#e0f1f7] rounded-xl text-red-500 font-black outline-none focus:border-red-400" required min="0.01" placeholder="0,00" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#73a8bd] uppercase mb-1">Data *</label>
                  <input type="date" value={novaDespesa.data_despesa} onChange={(e) => setNovaDespesa({...novaDespesa, data_despesa: e.target.value})} className="w-full px-4 py-3 bg-white border border-[#e0f1f7] rounded-xl text-[#0a6787] font-bold outline-none focus:border-red-400" required />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-[#73a8bd] uppercase mb-1">Categoria de Custo *</label>
                  <select value={novaDespesa.categoria} onChange={(e) => setNovaDespesa({...novaDespesa, categoria: e.target.value})} className="w-full px-4 py-3 bg-white border border-[#e0f1f7] rounded-xl text-[#0a6787] font-bold outline-none focus:border-red-400" required>
                    {CATEGORIAS_DESPESA.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#73a8bd] uppercase mb-1">Forma de pagamento *</label>
                  <select value={novaDespesa.forma_pagamento} onChange={(e) => setNovaDespesa({...novaDespesa, forma_pagamento: e.target.value})} className="w-full px-4 py-3 bg-white border border-[#e0f1f7] rounded-xl text-[#0a6787] font-bold outline-none focus:border-red-400" required>
                    {FORMAS_PAGAMENTO_DESPESA.map(forma => <option key={forma} value={forma}>{forma}</option>)}
                  </select>
                </div>
              </div>

              <div className="rounded-2xl border border-[#dceef5] bg-white p-4">
                <label className="block text-xs font-bold text-[#73a8bd] uppercase mb-1">Parcelamento</label>
                <select value={novaDespesa.parcelas} onChange={(e) => setNovaDespesa({...novaDespesa, parcelas: Number(e.target.value)})} className="w-full px-4 py-3 bg-[#f8fcff] border border-[#e0f1f7] rounded-xl text-[#0a6787] font-bold outline-none focus:border-red-400">
                  {Array.from({ length: 12 }, (_, indice) => indice + 1).map(quantidade => <option key={quantidade} value={quantidade}>{quantidade === 1 ? 'À vista (1 parcela)' : `${quantidade} parcelas mensais`}</option>)}
                </select>
                {novaDespesa.parcelas > 1 && (
                  <p className="mt-3 text-xs font-semibold text-[#0a6787]">
                    O total será dividido em {novaDespesa.parcelas} lançamentos mensais. A primeira parcela ficará na data escolhida e as próximas, nos meses seguintes. Valor por parcela: R$ {distribuirValorEmParcelas(novaDespesa.valor, novaDespesa.parcelas)[0].toFixed(2)}.
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-[#e0f1f7] flex justify-end gap-3 mt-6">
                <button type="button" onClick={() => setIsDespesaModalOpen(false)} className="px-6 py-3 bg-gray-100 text-gray-600 font-bold rounded-xl hover:bg-gray-200">Cancelar</button>
                <button type="submit" disabled={isSubmitting} className="px-8 py-3 bg-red-500 text-white font-black rounded-xl hover:bg-red-600 shadow-lg disabled:opacity-50 flex items-center gap-2">
                  {isSubmitting ? "⏳ Registrando..." : "💾 Registrar Saída"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

export default function FinanceiroPage() {
  return (
    <Suspense fallback={<div className="text-center p-10 font-bold">A carregar interface...</div>}>
      <FinanceiroForm />
    </Suspense>
  );
}
