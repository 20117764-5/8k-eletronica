"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  GarantiaPecaVendaPrint,
  type FormatoImpressaoGarantia,
  type GarantiaPecaVenda,
} from '@/components/GarantiaPecaVendaPrint';
import { enviarCupomDiretoParaElgin } from '@/lib/elginPrint';

type CondicaoPeca = 'Nova' | 'Usada';
type EstadoPeca = 'Boa' | 'Ruim';
type StatusPeca = 'Disponível' | 'Vendido';
type FiltroStatus = 'disponiveis' | 'vendidos' | 'todos';

interface PecaVenda {
  id: number;
  data_cadastro: string;
  nome_peca: string;
  marca: string;
  modelo: string;
  versao: string | null;
  codigo: string | null;
  condicao: CondicaoPeca;
  estado: EstadoPeca | null;
  local_armazenamento: string;
  status: StatusPeca;
  data_venda: string | null;
}

interface PecaForm {
  data_cadastro: string;
  nome_peca: string;
  marca: string;
  modelo: string;
  versao: string;
  codigo: string;
  condicao: CondicaoPeca;
  estado: EstadoPeca | '';
  local_armazenamento: string;
}

interface VendaPecaForm {
  data_venda: string;
  emitir_garantia: boolean;
  cliente_nome: string;
  cliente_telefone: string;
  cliente_cpf: string;
  prazo_garantia_dias: string;
  valor_venda: string;
  observacoes: string;
}

interface GarantiaSelecionada {
  garantia: GarantiaPecaVenda;
  peca: PecaVenda;
}

interface ImpressaoGarantia extends GarantiaSelecionada {
  formato: FormatoImpressaoGarantia;
}

function dataHojeLocal() {
  const agora = new Date();
  const local = new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function dataHoraAgoraLocal() {
  const agora = new Date();
  const local = new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function criarFormInicial(): PecaForm {
  return {
    data_cadastro: dataHojeLocal(),
    nome_peca: '',
    marca: '',
    modelo: '',
    versao: '',
    codigo: '',
    condicao: 'Usada',
    estado: '',
    local_armazenamento: '',
  };
}

function criarVendaInicial(): VendaPecaForm {
  return {
    data_venda: dataHoraAgoraLocal(),
    emitir_garantia: true,
    cliente_nome: '',
    cliente_telefone: '',
    cliente_cpf: '',
    prazo_garantia_dias: '90',
    valor_venda: '',
    observacoes: '',
  };
}

function normalizarTexto(valor: string) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function formatarData(valor: string) {
  if (!valor) return 'Não informada';
  const data = new Date(`${valor.slice(0, 10)}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : data.toLocaleDateString('pt-BR');
}

function formatarDataHora(valor: string | null) {
  if (!valor) return '';
  const data = new Date(valor);
  return Number.isNaN(data.getTime())
    ? valor
    : data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function formatarMoeda(valor: number | null) {
  if (valor === null) return 'Não informado';
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function mensagemDoErro(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message);
  }
  return 'Erro desconhecido';
}

function normalizarPeca(item: Record<string, unknown>): PecaVenda {
  return {
    id: Number(item.id),
    data_cadastro: String(item.data_cadastro || ''),
    nome_peca: String(item.nome_peca || ''),
    marca: String(item.marca || ''),
    modelo: String(item.modelo || ''),
    versao: item.versao ? String(item.versao) : null,
    codigo: item.codigo ? String(item.codigo) : null,
    condicao: item.condicao === 'Nova' ? 'Nova' : 'Usada',
    estado: item.estado === 'Boa' || item.estado === 'Ruim' ? item.estado : null,
    local_armazenamento: String(item.local_armazenamento || ''),
    status: item.status === 'Vendido' ? 'Vendido' : 'Disponível',
    data_venda: item.data_venda ? String(item.data_venda) : null,
  };
}

function normalizarGarantia(item: Record<string, unknown>): GarantiaPecaVenda {
  return {
    id: Number(item.id),
    peca_venda_id: Number(item.peca_venda_id),
    produto_nome: String(item.produto_nome || ''),
    produto_marca: item.produto_marca ? String(item.produto_marca) : null,
    produto_modelo: item.produto_modelo ? String(item.produto_modelo) : null,
    produto_versao: item.produto_versao ? String(item.produto_versao) : null,
    produto_codigo: item.produto_codigo ? String(item.produto_codigo) : null,
    produto_condicao: item.produto_condicao ? String(item.produto_condicao) : null,
    produto_estado: item.produto_estado ? String(item.produto_estado) : null,
    cliente_nome: String(item.cliente_nome || ''),
    cliente_telefone: item.cliente_telefone ? String(item.cliente_telefone) : null,
    cliente_cpf: item.cliente_cpf ? String(item.cliente_cpf) : null,
    data_venda: String(item.data_venda || ''),
    prazo_garantia_dias: Number(item.prazo_garantia_dias || 90),
    valor_venda: item.valor_venda === null || item.valor_venda === undefined ? null : Number(item.valor_venda),
    observacoes: item.observacoes ? String(item.observacoes) : null,
  };
}

export default function EstoquePecasVendaPage() {
  const [pecas, setPecas] = useState<PecaVenda[]>([]);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('disponiveis');
  const [isLoading, setIsLoading] = useState(true);
  const [erroCarregamento, setErroCarregamento] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pecaEditando, setPecaEditando] = useState<PecaVenda | null>(null);
  const [formData, setFormData] = useState<PecaForm>(criarFormInicial());
  const [isSalvando, setIsSalvando] = useState(false);
  const [idProcessando, setIdProcessando] = useState<number | null>(null);
  const recuperando = useRef(false);
  const [aviso, setAviso] = useState('');
  const [garantiasPorPeca, setGarantiasPorPeca] = useState<Record<number, GarantiaPecaVenda>>({});
  const [erroGarantias, setErroGarantias] = useState('');
  const [isModalVendaOpen, setIsModalVendaOpen] = useState(false);
  const [pecaParaVender, setPecaParaVender] = useState<PecaVenda | null>(null);
  const [formVenda, setFormVenda] = useState<VendaPecaForm>(criarVendaInicial());
  const [isSalvandoVenda, setIsSalvandoVenda] = useState(false);
  const [garantiaConcluida, setGarantiaConcluida] = useState<GarantiaSelecionada | null>(null);
  const [garantiaParaImpressao, setGarantiaParaImpressao] = useState<ImpressaoGarantia | null>(null);
  const [imprimindoElgin, setImprimindoElgin] = useState(false);

  async function carregarPecas() {
    setIsLoading(true);
    setErroCarregamento('');

    try {
      const [pecasResult, garantiasResult] = await Promise.all([
        supabase
          .from('estoque_pecas_venda')
          .select('*')
          .order('data_cadastro', { ascending: false })
          .order('id', { ascending: false }),
        supabase
          .from('garantias_pecas_venda')
          .select('*')
          .is('cancelada_em', null)
          .order('data_venda', { ascending: false }),
      ]);

      if (pecasResult.error) throw pecasResult.error;
      setPecas((pecasResult.data || []).map((item) => normalizarPeca(item as Record<string, unknown>)));

      if (garantiasResult.error) {
        if (garantiasResult.error.code !== 'PGRST205') {
          console.error('Erro ao carregar garantias das peças vendidas:', garantiasResult.error);
        }
        setGarantiasPorPeca({});
        setErroGarantias('As garantias ainda não estão ativadas. Execute o arquivo ativar-garantia-pecas-venda.sql no Supabase para emitir e reimprimir certificados.');
      } else {
        const mapaGarantias = (garantiasResult.data || []).reduce<Record<number, GarantiaPecaVenda>>((acumulado, item) => {
          const garantia = normalizarGarantia(item as Record<string, unknown>);
          if (!acumulado[garantia.peca_venda_id]) acumulado[garantia.peca_venda_id] = garantia;
          return acumulado;
        }, {});
        setGarantiasPorPeca(mapaGarantias);
        setErroGarantias('');
      }
    } catch (error) {
      console.error('Erro ao carregar estoque de peças para venda:', error);
      setErroCarregamento(
        `Não foi possível carregar este estoque. Execute o arquivo supabase-estoque-pecas-venda.sql no Supabase. Detalhe: ${mensagemDoErro(error)}`,
      );
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    carregarPecas();
  }, []);

  useEffect(() => {
    if (!garantiaParaImpressao) return;

    const temporizador = window.setTimeout(() => window.print(), 420);
    const finalizarImpressao = () => setGarantiaParaImpressao(null);
    window.addEventListener('afterprint', finalizarImpressao, { once: true });

    return () => {
      window.clearTimeout(temporizador);
      window.removeEventListener('afterprint', finalizarImpressao);
    };
  }, [garantiaParaImpressao]);

  const pecasFiltradas = useMemo(() => {
    const termo = normalizarTexto(busca);

    return pecas.filter((peca) => {
      const atendeStatus =
        filtroStatus === 'todos'
        || (filtroStatus === 'disponiveis' && peca.status === 'Disponível')
        || (filtroStatus === 'vendidos' && peca.status === 'Vendido');

      const dadosPesquisaveis = normalizarTexto([
        peca.nome_peca,
        peca.marca,
        peca.modelo,
        peca.versao,
        peca.codigo,
        peca.condicao,
        peca.estado,
        peca.local_armazenamento,
        peca.status,
        formatarData(peca.data_cadastro),
      ].filter(Boolean).join(' '));

      return atendeStatus && (termo === '' || dadosPesquisaveis.includes(termo));
    });
  }, [busca, filtroStatus, pecas]);

  const disponiveis = pecas.filter((peca) => peca.status === 'Disponível');
  const vendidas = pecas.filter((peca) => peca.status === 'Vendido');
  const novasDisponiveis = disponiveis.filter((peca) => peca.condicao === 'Nova').length;
  const usadasDisponiveis = disponiveis.filter((peca) => peca.condicao === 'Usada').length;

  function abrirCadastro() {
    setPecaEditando(null);
    setFormData(criarFormInicial());
    setIsModalOpen(true);
  }

  function abrirEdicao(peca: PecaVenda) {
    setPecaEditando(peca);
    setFormData({
      data_cadastro: peca.data_cadastro.slice(0, 10),
      nome_peca: peca.nome_peca,
      marca: peca.marca,
      modelo: peca.modelo,
      versao: peca.versao || '',
      codigo: peca.codigo || '',
      condicao: peca.condicao,
      estado: peca.estado || '',
      local_armazenamento: peca.local_armazenamento,
    });
    setIsModalOpen(true);
  }

  function fecharModal() {
    if (isSalvando) return;
    setIsModalOpen(false);
    setPecaEditando(null);
    setFormData(criarFormInicial());
  }

  async function salvarPeca(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSalvando) return;
    if (formData.estado !== 'Boa' && formData.estado !== 'Ruim') {
      alert('Informe se a peça está boa ou ruim.');
      return;
    }
    setIsSalvando(true);

    const payload = {
      data_cadastro: formData.data_cadastro,
      nome_peca: formData.nome_peca.trim(),
      marca: formData.marca.trim(),
      modelo: formData.modelo.trim(),
      versao: formData.versao.trim() || null,
      codigo: formData.codigo.trim() || null,
      condicao: formData.condicao,
      estado: formData.estado,
      local_armazenamento: formData.local_armazenamento.trim(),
    };

    try {
      if (pecaEditando) {
        const { error } = await supabase
          .from('estoque_pecas_venda')
          .update(payload)
          .eq('id', pecaEditando.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('estoque_pecas_venda')
          .insert([{ ...payload, status: 'Disponível' }]);
        if (error) throw error;
      }

      setIsModalOpen(false);
      setPecaEditando(null);
      setFormData(criarFormInicial());
      await carregarPecas();
    } catch (error) {
      console.error('Erro ao salvar peça:', error);
      alert(`Não foi possível salvar a peça. ${mensagemDoErro(error)}`);
    } finally {
      setIsSalvando(false);
    }
  }

  function abrirVenda(peca: PecaVenda) {
    setPecaParaVender(peca);
    setFormVenda(criarVendaInicial());
    setGarantiaConcluida(null);
    setIsModalVendaOpen(true);
  }

  function fecharModalVenda() {
    if (isSalvandoVenda) return;
    setIsModalVendaOpen(false);
    setPecaParaVender(null);
    setGarantiaConcluida(null);
    setFormVenda(criarVendaInicial());
  }

  async function registrarVenda(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pecaParaVender || isSalvandoVenda) return;

    const prazoGarantia = Number(formVenda.prazo_garantia_dias);
    const valorVenda = formVenda.valor_venda.trim() === '' ? null : Number(formVenda.valor_venda);

    if (formVenda.emitir_garantia && !formVenda.cliente_nome.trim()) {
      alert('Informe o nome do cliente para emitir a garantia.');
      return;
    }
    if (formVenda.emitir_garantia && (!Number.isInteger(prazoGarantia) || prazoGarantia < 1 || prazoGarantia > 1095)) {
      alert('Informe um prazo de garantia entre 1 e 1095 dias.');
      return;
    }
    if (valorVenda !== null && (!Number.isFinite(valorVenda) || valorVenda < 0)) {
      alert('Informe um valor de venda válido ou deixe o campo em branco.');
      return;
    }

    setIsSalvandoVenda(true);
    setAviso('');

    try {
      const dataVenda = new Date(formVenda.data_venda);
      if (Number.isNaN(dataVenda.getTime())) throw new Error('Informe a data e hora da venda.');

      const { data, error } = await supabase.rpc('registrar_venda_peca_com_garantia', {
        p_peca_id: pecaParaVender.id,
        p_emitir_garantia: formVenda.emitir_garantia,
        p_data_venda: dataVenda.toISOString(),
        p_cliente_nome: formVenda.cliente_nome.trim() || null,
        p_cliente_telefone: formVenda.cliente_telefone.trim() || null,
        p_cliente_cpf: formVenda.cliente_cpf.trim() || null,
        p_prazo_garantia_dias: formVenda.emitir_garantia ? prazoGarantia : null,
        p_valor_venda: valorVenda,
        p_observacoes: formVenda.observacoes.trim() || null,
      });

      if (error) throw error;

      const resultado = Array.isArray(data) ? data[0] : data;
      if (!resultado || !resultado.peca) throw new Error('A venda foi salva, mas o retorno da peça não foi encontrado. Atualize a lista.');

      const pecaVendida = normalizarPeca(resultado.peca as Record<string, unknown>);
      setPecas((lista) => lista.map((item) => (item.id === pecaVendida.id ? pecaVendida : item)));

      if (formVenda.emitir_garantia && resultado.garantia) {
        const garantia = normalizarGarantia(resultado.garantia as Record<string, unknown>);
        setGarantiasPorPeca((mapa) => ({ ...mapa, [garantia.peca_venda_id]: garantia }));
        setGarantiaConcluida({ garantia, peca: pecaVendida });
        setAviso(`Venda registrada. A garantia #${garantia.id} está pronta para impressão.`);
      } else {
        fecharModalVenda();
        setAviso(`“${pecaVendida.nome_peca}” foi registrada como vendida.`);
      }
    } catch (error) {
      console.error('Erro ao registrar venda de peça:', error);
      alert(`Não foi possível registrar a venda. ${mensagemDoErro(error)}`);
    } finally {
      setIsSalvandoVenda(false);
    }
  }

  async function imprimirGarantia(selecao: GarantiaSelecionada, formato: FormatoImpressaoGarantia) {
    if (formato === 'termica') {
      setImprimindoElgin(true);
      try {
        const { garantia, peca } = selecao;
        await enviarCupomDiretoParaElgin({
          titulo: 'Certificado de garantia',
          referencia: `Garantia #${garantia.id} · Emitida em ${formatarDataHora(garantia.data_venda)}`,
          cliente: garantia.cliente_nome,
          telefone: garantia.cliente_telefone || undefined,
          produto: garantia.produto_nome || peca.nome_peca,
          dadosProduto: [
            { titulo: 'Marca / modelo', valor: `${garantia.produto_marca || peca.marca} / ${garantia.produto_modelo || peca.modelo}` },
            { titulo: 'Versão', valor: garantia.produto_versao || peca.versao || 'Não informada' },
            { titulo: 'Código', valor: garantia.produto_codigo || peca.codigo || 'Não informado' },
            { titulo: 'Condição / estado', valor: `${garantia.produto_condicao || peca.condicao} / ${garantia.produto_estado || peca.estado || 'Não informado'}` },
          ],
          dadosVenda: [
            { titulo: 'Valor da venda', valor: formatarMoeda(garantia.valor_venda), destaque: true },
            { titulo: 'Data da venda', valor: formatarDataHora(garantia.data_venda) },
          ],
          garantia: `Garantia 8K · ${garantia.prazo_garantia_dias} dias`,
          validade: formatarData(new Date(new Date(garantia.data_venda).setDate(new Date(garantia.data_venda).getDate() + garantia.prazo_garantia_dias)).toISOString()),
          observacao: garantia.observacoes || undefined,
        });
        setAviso(`Cupom da garantia #${garantia.id} enviado diretamente para a Elgin i7.`);
        fecharModalVenda();
        return;
      } catch (error) {
        console.warn('Impressão direta da Elgin indisponível; abrindo impressão padrão.', error);
        setAviso('O serviço de impressão direta não está ligado. A impressão padrão será aberta como alternativa.');
      } finally {
        setImprimindoElgin(false);
      }
    }

    setGarantiaParaImpressao({ ...selecao, formato });
  }

  async function recuperarPeca(peca: PecaVenda) {
    if (recuperando.current || idProcessando !== null || peca.status !== 'Vendido') return;
    if (!window.confirm(`Recuperar “${peca.nome_peca}” para o estoque?\n\nA peça voltará para Disponíveis e a data da venda será removida. Confira o estado e o local de armazenamento em Editar após a devolução. Esta ação não altera lançamentos financeiros.`)) return;

    recuperando.current = true;
    setIdProcessando(peca.id);
    setAviso('');
    try {
      const { data, error } = await supabase
        .from('estoque_pecas_venda')
        .update({ status: 'Disponível', data_venda: null })
        .eq('id', peca.id)
        .eq('status', 'Vendido')
        .select('*')
        .single();
      if (error) throw error;
      const recuperada = normalizarPeca(data as Record<string, unknown>);
      setPecas(lista => lista.map(item => item.id === peca.id ? recuperada : item));
      setAviso(`“${peca.nome_peca}” recuperada. Ela está na lista de Disponíveis. Confira seu estado e local em Editar.`);
    } catch (error) {
      alert(`Não foi possível recuperar a peça. Atualize a lista e tente novamente. ${mensagemDoErro(error)}`);
    } finally {
      recuperando.current = false;
      setIdProcessando(null);
    }
  }

  async function excluirPeca(peca: PecaVenda) {
    const confirmou = window.confirm(
      `Excluir permanentemente “${peca.nome_peca}”?\n\nEssa ação não poderá ser desfeita.`,
    );
    if (!confirmou) return;

    setIdProcessando(peca.id);
    try {
      const { error } = await supabase
        .from('estoque_pecas_venda')
        .delete()
        .eq('id', peca.id);

      if (error) throw error;
      setPecas((lista) => lista.filter((item) => item.id !== peca.id));
    } catch (error) {
      console.error('Erro ao excluir peça:', error);
      alert(`Não foi possível excluir a peça. ${mensagemDoErro(error)}`);
    } finally {
      setIdProcessando(null);
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <section className="rounded-3xl bg-[#0a6787] p-6 text-white shadow-lg md:p-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.25em] text-[#a3d8e8]">Controle separado</p>
            <h2 className="mt-2 text-3xl font-black">Estoque de Peças para Venda</h2>
            <p className="mt-2 max-w-3xl text-sm font-medium text-[#d8f3fc]">
              Cadastre placas, barras de LED e outras peças novas ou usadas anunciadas na internet.
            </p>
          </div>
          <button
            type="button"
            onClick={abrirCadastro}
            className="h-12 rounded-xl bg-[#f4c400] px-6 font-black text-[#0a0a0a] shadow-lg transition-all hover:bg-white"
          >
            + Cadastrar peça
          </button>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-black uppercase text-gray-400">Disponíveis</p>
          <p className="mt-1 text-3xl font-black text-emerald-600">{disponiveis.length}</p>
        </div>
        <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-black uppercase text-gray-400">Novas</p>
          <p className="mt-1 text-3xl font-black text-blue-600">{novasDisponiveis}</p>
        </div>
        <div className="rounded-2xl border border-amber-100 bg-white p-5 shadow-sm">
          <p className="text-xs font-black uppercase text-gray-400">Usadas</p>
          <p className="mt-1 text-3xl font-black text-amber-600">{usadasDisponiveis}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-black uppercase text-gray-400">Vendidas</p>
          <p className="mt-1 text-3xl font-black text-gray-700">{vendidas.length}</p>
        </div>
      </section>

      <section className="rounded-3xl border border-[#e0f1f7] bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <label className="mb-2 block text-xs font-black uppercase text-[#0a6787]">Buscar peça</label>
            <input
              type="search"
              value={busca}
              onChange={(event) => setBusca(event.target.value)}
              placeholder="Nome, marca, modelo, versão, código ou local (ex.: caixa 1)..."
              className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-medium text-[#0a6787] outline-none focus:border-[#38bdf8]"
            />
          </div>
          <div className="lg:col-span-3">
            <label className="mb-2 block text-xs font-black uppercase text-[#0a6787]">Situação</label>
            <select
              value={filtroStatus}
              onChange={(event) => setFiltroStatus(event.target.value as FiltroStatus)}
              className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]"
            >
              <option value="disponiveis">Disponíveis</option>
              <option value="vendidos">Vendidos</option>
              <option value="todos">Todos</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => { setBusca(''); setFiltroStatus('disponiveis'); }}
            className="rounded-xl border border-[#e0f1f7] bg-white px-4 py-3 font-bold text-[#0a6787] hover:bg-[#f0f9ff] lg:col-span-1"
          >
            Limpar
          </button>
        </div>
      </section>

      {aviso && <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm font-bold text-emerald-700">{aviso}</div>}
      {erroCarregamento && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm font-bold text-red-700">
          {erroCarregamento}
        </div>
      )}
      {erroGarantias && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm font-bold text-amber-800">
          {erroGarantias}
        </div>
      )}

      <section className="overflow-hidden rounded-3xl border border-[#e0f1f7] bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f0f9ff] text-[10px] font-black uppercase tracking-wider text-[#73a8bd]">
              <tr>
                <th className="px-5 py-4">Cadastro / status</th>
                <th className="px-5 py-4">Peça</th>
                <th className="px-5 py-4">Aplicação</th>
                <th className="px-5 py-4">Condição / Estado</th>
                <th className="px-5 py-4">Local</th>
                <th className="px-5 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f9ff]">
              {isLoading ? (
                <tr><td colSpan={6} className="px-5 py-12 text-center font-bold text-[#38bdf8]">Carregando peças...</td></tr>
              ) : pecasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center">
                    <p className="text-lg font-black text-[#0a6787]">Nenhuma peça encontrada</p>
                    <p className="mt-1 text-sm text-gray-500">Ajuste a busca ou cadastre uma nova peça.</p>
                  </td>
                </tr>
              ) : pecasFiltradas.map((peca) => {
                const foiVendida = peca.status === 'Vendido';
                return (
                  <tr key={peca.id} className={`transition-colors hover:bg-[#f8fcff] ${foiVendida ? 'bg-gray-50/70' : ''}`}>
                    <td className="min-w-[155px] px-5 py-4">
                      <div className="font-bold text-gray-700">{formatarData(peca.data_cadastro)}</div>
                      <span className={`mt-2 inline-flex rounded-full border px-2 py-1 text-[10px] font-black uppercase ${
                        foiVendida
                          ? 'border-gray-300 bg-gray-100 text-gray-600'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-600'
                      }`}>
                        {peca.status}
                      </span>
                      {peca.data_venda && <div className="mt-1 text-[10px] text-gray-400">{formatarDataHora(peca.data_venda)}</div>}
                    </td>
                    <td className="min-w-[220px] px-5 py-4">
                      <div className="font-black text-[#0a6787]">{peca.nome_peca}</div>
                      <div className="mt-1 text-xs text-gray-500">{peca.marca}</div>
                      <div className="mt-1 font-mono text-[11px] text-gray-400">Código: {peca.codigo || 'Não informado'}</div>
                    </td>
                    <td className="min-w-[190px] px-5 py-4">
                      <div className="font-bold text-gray-800">{peca.modelo}</div>
                      <div className="mt-1 text-xs text-gray-500">Versão: {peca.versao || 'Não informada'}</div>
                    </td>
                    <td className="px-5 py-4">
                      <span className={`rounded-lg px-2.5 py-1 text-xs font-black ${
                        peca.condicao === 'Nova' ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600'
                      }`}>
                        {peca.condicao}
                      </span>
                      <div className={`mt-3 text-xs font-bold ${peca.estado === 'Boa' ? 'text-emerald-700' : peca.estado === 'Ruim' ? 'text-red-600' : 'text-gray-500'}`}>
                        Estado: {peca.estado || 'Não informado'}
                      </div>
                    </td>
                    <td className="min-w-[150px] px-5 py-4 font-bold text-gray-700">{peca.local_armazenamento}</td>
                    <td className="min-w-[230px] px-5 py-4">
                      <div className="flex flex-wrap justify-end gap-2">
                        {foiVendida && (
                          <>
                            {garantiasPorPeca[peca.id] && (
                              <button
                                type="button"
                                onClick={() => setGarantiaConcluida({ garantia: garantiasPorPeca[peca.id], peca })}
                                disabled={idProcessando !== null}
                                className="rounded-lg bg-[#0a6787] px-4 py-2 text-xs font-black text-white hover:bg-[#08526c] disabled:opacity-50"
                              >
                                Garantia
                              </button>
                            )}
                            <button type="button" onClick={() => recuperarPeca(peca)} disabled={idProcessando !== null} className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-black text-white hover:bg-amber-600 disabled:opacity-50">
                              {idProcessando === peca.id ? 'Aguarde...' : 'Recuperar'}
                            </button>
                          </>
                        )}
                        {!foiVendida && (
                          <button
                            type="button"
                            onClick={() => abrirVenda(peca)}
                            disabled={idProcessando === peca.id}
                            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-black text-white hover:bg-emerald-600 disabled:opacity-50"
                          >
                            Registrar venda
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => abrirEdicao(peca)}
                          disabled={idProcessando === peca.id}
                          className="rounded-lg bg-[#e0f7ff] px-4 py-2 text-xs font-bold text-[#0a6787] hover:bg-[#0a6787] hover:text-white disabled:opacity-50"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => excluirPeca(peca)}
                          disabled={idProcessando === peca.id}
                          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-500 hover:text-white disabled:opacity-50"
                        >
                          Excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a6787]/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0a6787] p-6 text-white">
              <div>
                <h3 className="text-xl font-black">{pecaEditando ? 'Editar peça' : 'Cadastrar peça para venda'}</h3>
                <p className="mt-1 text-sm font-medium text-[#a3d8e8]">Identificação e localização física do item.</p>
              </div>
              <button type="button" onClick={fecharModal} className="h-10 w-10 rounded-full bg-white/10 text-xl font-black hover:bg-white/20" aria-label="Fechar">×</button>
            </div>

            <form onSubmit={salvarPeca} className="overflow-y-auto p-6 md:p-8">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Data do cadastro *</label>
                  <input type="date" required value={formData.data_cadastro} onChange={(event) => setFormData({ ...formData, data_cadastro: event.target.value })} className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Condição *</label>
                  <select required value={formData.condicao} onChange={(event) => setFormData({ ...formData, condicao: event.target.value as CondicaoPeca })} className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]">
                    <option value="Nova">Nova</option>
                    <option value="Usada">Usada</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Nome da peça *</label>
                  <input type="text" required value={formData.nome_peca} onChange={(event) => setFormData({ ...formData, nome_peca: event.target.value })} placeholder="Ex.: Placa principal, placa da fonte, T-Con, barras de LED..." className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Marca *</label>
                  <input type="text" required value={formData.marca} onChange={(event) => setFormData({ ...formData, marca: event.target.value })} placeholder="Ex.: LG, Samsung, Philips" className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-medium text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Modelo do aparelho *</label>
                  <input type="text" required value={formData.modelo} onChange={(event) => setFormData({ ...formData, modelo: event.target.value })} placeholder="Ex.: 43LM6300" className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-medium text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                </div>
                <div>
                  <label htmlFor="estado-peca" className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Estado da peça *</label>
                  <select id="estado-peca" required value={formData.estado} onChange={event => setFormData({ ...formData, estado: event.target.value as EstadoPeca | '' })} className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]">
                    <option value="" disabled>Selecione o estado</option>
                    <option value="Boa">Boa</option>
                    <option value="Ruim">Ruim</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Versão</label>
                  <input type="text" value={formData.versao} onChange={(event) => setFormData({ ...formData, versao: event.target.value })} placeholder="Ex.: REV 1.2" className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-medium text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Código da peça</label>
                  <input type="text" value={formData.codigo} onChange={(event) => setFormData({ ...formData, codigo: event.target.value })} placeholder="Código impresso na placa ou etiqueta" className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-mono text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Local de armazenamento *</label>
                  <input type="text" required value={formData.local_armazenamento} onChange={(event) => setFormData({ ...formData, local_armazenamento: event.target.value })} placeholder="Ex.: Caixa 1, Gaveta 2, Prateleira B" className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                </div>
              </div>

              <div className="mt-8 flex justify-end gap-3 border-t border-[#e0f1f7] pt-6">
                <button type="button" onClick={fecharModal} className="rounded-xl px-5 py-3 font-bold text-gray-500 hover:bg-gray-100">Cancelar</button>
                <button type="submit" disabled={isSalvando} className="rounded-xl bg-[#0a6787] px-8 py-3 font-black text-white shadow-lg hover:bg-[#08526c] disabled:opacity-50">
                  {isSalvando ? 'Salvando...' : pecaEditando ? 'Salvar alterações' : 'Cadastrar peça'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isModalVendaOpen && pecaParaVender && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a6787]/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 bg-[#0a6787] p-6 text-white">
              <div className="min-w-0">
                <h3 className="text-xl font-black">{garantiaConcluida ? 'Garantia pronta para impressão' : 'Registrar venda da peça'}</h3>
                <p className="mt-1 break-words text-sm font-medium text-[#a3d8e8]">
                  {garantiaConcluida
                    ? 'Escolha o formato de impressão que será entregue ao cliente.'
                    : 'A baixa da peça e a garantia serão registradas juntas.'}
                </p>
              </div>
              <button type="button" onClick={fecharModalVenda} disabled={isSalvandoVenda} className="h-10 w-10 shrink-0 rounded-full bg-white/10 text-xl font-black hover:bg-white/20 disabled:opacity-50" aria-label="Fechar">×</button>
            </div>

            {garantiaConcluida ? (
              <div className="overflow-y-auto p-6 md:p-8">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
                  <p className="text-lg font-black">Garantia #{garantiaConcluida.garantia.id} registrada</p>
                  <p className="mt-1 text-sm font-medium">
                    Cliente: {garantiaConcluida.garantia.cliente_nome} · Prazo: {garantiaConcluida.garantia.prazo_garantia_dias} dias.
                  </p>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => imprimirGarantia(garantiaConcluida, 'termica')}
                    disabled={imprimindoElgin}
                    className="rounded-2xl bg-[#0a6787] p-5 text-left text-white shadow-lg transition-colors hover:bg-[#08526c] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="block text-base font-black">{imprimindoElgin ? 'Enviando para a Elgin...' : 'Imprimir direto na Elgin 80 mm'}</span>
                    <span className="mt-1 block text-sm font-medium text-[#d8f3fc]">Cupom personalizado enviado sem PDF.</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => imprimirGarantia(garantiaConcluida, 'a4')}
                    className="rounded-2xl border border-[#d8a900] bg-[#f4c400] p-5 text-left text-[#0a0a0a] shadow-lg transition-colors hover:bg-[#ffd84d]"
                  >
                    <span className="block text-base font-black">Imprimir em folha A4</span>
                    <span className="mt-1 block text-sm font-medium text-[#514b35]">Versão completa para impressora comum.</span>
                  </button>
                </div>

                <p className="mt-5 text-sm font-medium text-gray-500">
                  Com o serviço local da Elgin ligado, o cupom de 80 mm é enviado direto para a impressora. A folha A4 continua abrindo a janela de impressão comum.
                </p>

                <div className="mt-8 flex justify-end border-t border-[#e0f1f7] pt-6">
                  <button type="button" onClick={fecharModalVenda} className="rounded-xl bg-[#0a6787] px-7 py-3 font-black text-white shadow-lg hover:bg-[#08526c]">Concluir</button>
                </div>
              </div>
            ) : (
              <form onSubmit={registrarVenda} className="overflow-y-auto p-6 md:p-8">
                <div className="rounded-2xl border border-[#e0f1f7] bg-[#f8fcff] p-4">
                  <p className="font-black text-[#0a6787]">{pecaParaVender.nome_peca}</p>
                  <p className="mt-1 text-sm font-medium text-gray-600">
                    {pecaParaVender.marca} · Modelo {pecaParaVender.modelo} · Código {pecaParaVender.codigo || 'não informado'}
                  </p>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div>
                    <label htmlFor="data-venda-peca" className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Data e hora da venda *</label>
                    <input id="data-venda-peca" type="datetime-local" required value={formVenda.data_venda} onChange={(event) => setFormVenda({ ...formVenda, data_venda: event.target.value })} className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                  </div>
                  <div>
                    <label htmlFor="valor-venda-peca" className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Valor da venda</label>
                    <input id="valor-venda-peca" type="number" min="0" step="0.01" inputMode="decimal" value={formVenda.valor_venda} onChange={(event) => setFormVenda({ ...formVenda, valor_venda: event.target.value })} placeholder="Ex.: 150,00" className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                  </div>
                </div>

                <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-[#cfe5ee] bg-[#f0f9ff] p-4 text-[#0a6787]">
                  <input type="checkbox" checked={formVenda.emitir_garantia} onChange={(event) => setFormVenda({ ...formVenda, emitir_garantia: event.target.checked })} className="mt-1 h-4 w-4 accent-[#0a6787]" />
                  <span>
                    <span className="block font-black">Emitir certificado de garantia para esta venda</span>
                    <span className="mt-1 block text-sm font-medium text-[#39728a]">Ao registrar, os dados desta peça ficam gravados no certificado, mesmo que o estoque seja alterado depois.</span>
                  </span>
                </label>

                {formVenda.emitir_garantia && (
                  <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="md:col-span-2">
                      <label htmlFor="cliente-garantia-peca" className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Nome do cliente *</label>
                      <input id="cliente-garantia-peca" type="text" required value={formVenda.cliente_nome} onChange={(event) => setFormVenda({ ...formVenda, cliente_nome: event.target.value })} placeholder="Nome de quem comprou a peça" className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                    </div>
                    <div>
                      <label htmlFor="telefone-garantia-peca" className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Telefone</label>
                      <input id="telefone-garantia-peca" type="tel" value={formVenda.cliente_telefone} onChange={(event) => setFormVenda({ ...formVenda, cliente_telefone: event.target.value })} placeholder="(00) 00000-0000" className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-medium text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                    </div>
                    <div>
                      <label htmlFor="cpf-garantia-peca" className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">CPF</label>
                      <input id="cpf-garantia-peca" type="text" value={formVenda.cliente_cpf} onChange={(event) => setFormVenda({ ...formVenda, cliente_cpf: event.target.value })} placeholder="Opcional" className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-medium text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                    </div>
                    <div>
                      <label htmlFor="prazo-garantia-peca" className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Prazo da garantia (dias) *</label>
                      <input id="prazo-garantia-peca" type="number" min="1" max="1095" required value={formVenda.prazo_garantia_dias} onChange={(event) => setFormVenda({ ...formVenda, prazo_garantia_dias: event.target.value })} className="w-full rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-bold text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                    </div>
                    <div className="md:col-span-2">
                      <label htmlFor="observacoes-garantia-peca" className="mb-1 block text-xs font-black uppercase text-[#73a8bd]">Observação da venda</label>
                      <textarea id="observacoes-garantia-peca" rows={3} value={formVenda.observacoes} onChange={(event) => setFormVenda({ ...formVenda, observacoes: event.target.value })} placeholder="Ex.: Produto testado antes da entrega; observações combinadas com o cliente." className="w-full resize-y rounded-xl border border-[#e0f1f7] bg-[#f8fcff] px-4 py-3 font-medium text-[#0a6787] outline-none focus:border-[#38bdf8]" />
                    </div>
                  </div>
                )}

                <div className="mt-8 flex flex-col-reverse gap-3 border-t border-[#e0f1f7] pt-6 sm:flex-row sm:justify-end">
                  <button type="button" onClick={fecharModalVenda} disabled={isSalvandoVenda} className="rounded-xl px-5 py-3 font-bold text-gray-500 hover:bg-gray-100 disabled:opacity-50">Cancelar</button>
                  <button type="submit" disabled={isSalvandoVenda} className="rounded-xl bg-emerald-500 px-7 py-3 font-black text-white shadow-lg hover:bg-emerald-600 disabled:opacity-50">
                    {isSalvandoVenda ? 'Registrando...' : formVenda.emitir_garantia ? 'Registrar e preparar garantia' : 'Registrar venda'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {garantiaParaImpressao && (
        <GarantiaPecaVendaPrint
          garantia={garantiaParaImpressao.garantia}
          peca={garantiaParaImpressao.peca}
          formato={garantiaParaImpressao.formato}
        />
      )}
    </div>
  );
}
