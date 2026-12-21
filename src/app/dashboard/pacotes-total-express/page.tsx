"use client";

import { useCallback, useEffect, useMemo, useState, type SVGProps } from 'react';
import { supabase } from '@/lib/supabase';
import { PARCEIROS_TOTAL_EXPRESS, type ParceiroTotalExpress } from '@/data/totalExpressParceiros';
import LeitorEtiquetaCelularModal from '@/components/LeitorEtiquetaCelularModal';
import { calcularPrevisaoColeta } from '@/lib/coletaTotalExpress';

const STATUS_PACOTE = [
  'Recebido no ponto',
  'Retirado pelo destinatário',
  'Devolvido à Total Express',
  'Cancelado',
] as const;

type StatusPacote = (typeof STATUS_PACOTE)[number];
type FiltroStatus = StatusPacote | 'Todos';
type FiltroParceiro = ParceiroTotalExpress | 'Todos';

type Pacote = {
  id: number;
  codigo_rastreio: string;
  parceiro: ParceiroTotalExpress;
  parceiro_outro: string | null;
  data_bipagem: string;
  destinatario_nome: string | null;
  destinatario_telefone: string | null;
  status: StatusPacote;
  data_retirada: string | null;
  data_coleta_prevista: string | null;
  observacoes: string | null;
};

type PacoteForm = {
  codigo_rastreio: string;
  parceiro: ParceiroTotalExpress;
  parceiro_outro: string;
  data_bipagem: string;
  destinatario_nome: string;
  destinatario_telefone: string;
  status: StatusPacote;
  data_retirada: string;
  observacoes: string;
};

type IconeNome = 'pacote' | 'mais' | 'calendario' | 'dinheiro' | 'relogio' | 'lupa' | 'editar' | 'lixeira' | 'check' | 'download' | 'seta-esquerda' | 'seta-direita' | 'fechar' | 'camera';

function Icone({ nome, className = 'h-5 w-5' }: { nome: IconeNome; className?: string }) {
  const atributos: SVGProps<SVGSVGElement> = {
    className,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };

  if (nome === 'pacote') return <svg {...atributos}><path d="m21 8-9 5-9-5" /><path d="M3 8l9-5 9 5v8l-9 5-9-5Z" /><path d="M12 13v8" /></svg>;
  if (nome === 'mais') return <svg {...atributos}><path d="M12 5v14M5 12h14" /></svg>;
  if (nome === 'calendario') return <svg {...atributos}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></svg>;
  if (nome === 'dinheiro') return <svg {...atributos}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 12h.01M17 12h.01M12 8v8M14 10.5c0-1-1-1.5-2-1.5s-2 .5-2 1.5 1 1.5 2 1.5 2 .5 2 1.5-1 1.5-2 1.5-2-.5-2-1.5" /></svg>;
  if (nome === 'relogio') return <svg {...atributos}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
  if (nome === 'lupa') return <svg {...atributos}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
  if (nome === 'editar') return <svg {...atributos}><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>;
  if (nome === 'lixeira') return <svg {...atributos}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" /></svg>;
  if (nome === 'check') return <svg {...atributos}><path d="m5 12 4 4L19 6" /></svg>;
  if (nome === 'download') return <svg {...atributos}><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></svg>;
  if (nome === 'camera') return <svg {...atributos}><path d="M4 7h3l1.5-2h7L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" /><circle cx="12" cy="13" r="3.5" /></svg>;
  if (nome === 'seta-esquerda') return <svg {...atributos}><path d="m15 18-6-6 6-6" /></svg>;
  if (nome === 'seta-direita') return <svg {...atributos}><path d="m9 18 6-6-6-6" /></svg>;
  return <svg {...atributos}><path d="m6 6 12 12M18 6 6 18" /></svg>;
}

function agoraLocalParaInput() {
  const agora = new Date();
  return new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function mesLocalAtual() {
  return agoraLocalParaInput().slice(0, 7);
}

function criarFormulario(): PacoteForm {
  return {
    codigo_rastreio: '',
    parceiro: 'SHEIN',
    parceiro_outro: '',
    data_bipagem: agoraLocalParaInput(),
    destinatario_nome: '',
    destinatario_telefone: '',
    status: 'Recebido no ponto',
    data_retirada: '',
    observacoes: '',
  };
}

function normalizarTexto(valor: string | null | undefined) {
  return (valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function mensagemDoErro(error: unknown) {
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return 'Erro desconhecido';
}

function moeda(valor: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(valor) || 0);
}

function dataHora(valor: string | null) {
  if (!valor) return '—';
  const data = new Date(valor);
  return Number.isNaN(data.getTime())
    ? valor
    : data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function formatarData(valor: string | null) {
  if (!valor) return 'Não informada';
  const data = new Date(`${valor.slice(0, 10)}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : data.toLocaleDateString('pt-BR');
}

function dadosDaColeta(pacote: Pick<Pacote, 'data_bipagem' | 'data_coleta_prevista'>) {
  const calculada = calcularPrevisaoColeta(pacote.data_bipagem);
  return {
    data: pacote.data_coleta_prevista || calculada?.dataColeta || '',
    coletaNoMesmoDia: calculada?.coletaNoMesmoDia || false,
  };
}

function tituloParceiro(pacote: Pick<Pacote, 'parceiro' | 'parceiro_outro'>) {
  return pacote.parceiro === 'Outro parceiro' ? (pacote.parceiro_outro || 'Outro parceiro') : pacote.parceiro;
}

function normalizarPacote(item: Record<string, unknown>): Pacote {
  const parceiro = PARCEIROS_TOTAL_EXPRESS.includes(item.parceiro as ParceiroTotalExpress)
    ? item.parceiro as ParceiroTotalExpress
    : 'Outro parceiro';
  const status = STATUS_PACOTE.includes(item.status as StatusPacote)
    ? item.status as StatusPacote
    : 'Recebido no ponto';

  return {
    id: Number(item.id),
    codigo_rastreio: String(item.codigo_rastreio || ''),
    parceiro,
    parceiro_outro: item.parceiro_outro ? String(item.parceiro_outro) : null,
    data_bipagem: String(item.data_bipagem || ''),
    destinatario_nome: item.destinatario_nome ? String(item.destinatario_nome) : null,
    destinatario_telefone: item.destinatario_telefone ? String(item.destinatario_telefone) : null,
    status,
    data_retirada: item.data_retirada ? String(item.data_retirada) : null,
    data_coleta_prevista: item.data_coleta_prevista ? String(item.data_coleta_prevista) : null,
    observacoes: item.observacoes ? String(item.observacoes) : null,
  };
}

function calcularFaixa(quantidade: number) {
  if (quantidade <= 500) return { valorUnitario: 0.8, nome: 'Até 500 pacotes' };
  if (quantidade <= 2000) return { valorUnitario: 0.6, nome: 'De 501 a 2.000 pacotes' };
  return { valorUnitario: 0.4, nome: 'A partir de 2.001 pacotes' };
}

function classeStatus(status: StatusPacote) {
  if (status === 'Retirado pelo destinatário') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (status === 'Devolvido à Total Express') return 'border-amber-200 bg-amber-50 text-amber-700';
  if (status === 'Cancelado') return 'border-slate-200 bg-slate-100 text-slate-600';
  return 'border-sky-200 bg-sky-50 text-sky-700';
}

function periodoLegivel(periodo: string) {
  const [ano, mes] = periodo.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(ano, mes - 1, 1));
}

function periodoAnterior(periodo: string, deslocamento: number) {
  const [ano, mes] = periodo.split('-').map(Number);
  const data = new Date(ano, mes - 1 + deslocamento, 1);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
}

function ColetaPrevista({ pacote }: { pacote: Pacote }) {
  const coleta = dadosDaColeta(pacote);
  return (
    <td className="whitespace-nowrap px-4 py-4">
      <p className="font-black text-[#0a6787]">{formatarData(coleta.data)}</p>
      <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-black ${coleta.coletaNoMesmoDia ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
        {coleta.coletaNoMesmoDia ? 'Mesmo dia' : 'Dia seguinte'}
      </span>
    </td>
  );
}

export default function PacotesTotalExpressPage() {
  const [periodo, setPeriodo] = useState(mesLocalAtual);
  const [pacotes, setPacotes] = useState<Pacote[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [filtroParceiro, setFiltroParceiro] = useState<FiltroParceiro>('Todos');
  const [filtroStatus, setFiltroStatus] = useState<FiltroStatus>('Todos');
  const [modalAberto, setModalAberto] = useState(false);
  const [leitorCelularAberto, setLeitorCelularAberto] = useState(false);
  const [pacoteEditando, setPacoteEditando] = useState<Pacote | null>(null);
  const [form, setForm] = useState<PacoteForm>(criarFormulario);
  const [salvando, setSalvando] = useState(false);
  const [idProcessando, setIdProcessando] = useState<number | null>(null);

  const carregarPacotes = useCallback(async () => {
    const [ano, mes] = periodo.split('-').map(Number);
    const inicio = new Date(ano, mes - 1, 1);
    const fim = new Date(ano, mes, 1);

    setCarregando(true);
    setErro('');
    try {
      const { data, error } = await supabase
        .from('pacotes_total_express')
        .select('*')
        .gte('data_bipagem', inicio.toISOString())
        .lt('data_bipagem', fim.toISOString())
        .order('data_bipagem', { ascending: false })
        .order('id', { ascending: false });

      if (error) throw error;
      setPacotes((data || []).map((item) => normalizarPacote(item as Record<string, unknown>)));
    } catch (error) {
      console.error('Erro ao carregar pacotes da Total Express:', error);
      setPacotes([]);
      setErro(`Não foi possível carregar os pacotes. Execute o arquivo supabase-pacotes-total-express.sql no Supabase. Detalhe: ${mensagemDoErro(error)}`);
    } finally {
      setCarregando(false);
    }
  }, [periodo]);

  useEffect(() => {
    void carregarPacotes();
  }, [carregarPacotes]);

  const pacotesContabilizados = useMemo(
    () => pacotes.filter((pacote) => pacote.status !== 'Cancelado'),
    [pacotes],
  );
  const faixa = calcularFaixa(pacotesContabilizados.length);
  const fechamentoEstimado = pacotesContabilizados.length * faixa.valorUnitario;
  const pendentes = pacotes.filter((pacote) => pacote.status === 'Recebido no ponto').length;
  const previsaoDaBipagem = useMemo(
    () => form.data_bipagem ? calcularPrevisaoColeta(form.data_bipagem) : null,
    [form.data_bipagem],
  );

  const pacotesFiltrados = useMemo(() => {
    const termo = normalizarTexto(busca);
    return pacotes.filter((pacote) => {
      const parceiroVisivel = tituloParceiro(pacote);
      const correspondeParceiro = filtroParceiro === 'Todos' || pacote.parceiro === filtroParceiro;
      const correspondeStatus = filtroStatus === 'Todos' || pacote.status === filtroStatus;
      const pesquisavel = normalizarTexto([
        pacote.codigo_rastreio,
        parceiroVisivel,
        pacote.destinatario_nome,
        pacote.destinatario_telefone,
        pacote.status,
        pacote.observacoes,
        dataHora(pacote.data_bipagem),
      ].filter(Boolean).join(' '));
      return correspondeParceiro && correspondeStatus && (!termo || pesquisavel.includes(termo));
    });
  }, [busca, filtroParceiro, filtroStatus, pacotes]);

  const resumoPorParceiro = useMemo(() => {
    const agrupado = new Map<string, number>();
    pacotesContabilizados.forEach((pacote) => {
      const parceiro = tituloParceiro(pacote);
      agrupado.set(parceiro, (agrupado.get(parceiro) || 0) + 1);
    });
    return Array.from(agrupado.entries()).sort((a, b) => b[1] - a[1]);
  }, [pacotesContabilizados]);

  function abrirCadastro() {
    setPacoteEditando(null);
    setForm(criarFormulario());
    setErro('');
    setModalAberto(true);
  }

  function abrirEdicao(pacote: Pacote) {
    const dataBipagem = new Date(pacote.data_bipagem);
    const dataRetirada = pacote.data_retirada ? new Date(pacote.data_retirada) : null;
    const paraInput = (data: Date | null) => data && !Number.isNaN(data.getTime())
      ? new Date(data.getTime() - data.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
      : '';
    setPacoteEditando(pacote);
    setForm({
      codigo_rastreio: pacote.codigo_rastreio,
      parceiro: pacote.parceiro,
      parceiro_outro: pacote.parceiro_outro || '',
      data_bipagem: paraInput(dataBipagem) || agoraLocalParaInput(),
      destinatario_nome: pacote.destinatario_nome || '',
      destinatario_telefone: pacote.destinatario_telefone || '',
      status: pacote.status,
      data_retirada: paraInput(dataRetirada),
      observacoes: pacote.observacoes || '',
    });
    setErro('');
    setModalAberto(true);
  }

  function fecharModal() {
    if (salvando) return;
    setModalAberto(false);
    setPacoteEditando(null);
  }

  function atualizarForm<K extends keyof PacoteForm>(campo: K, valor: PacoteForm[K]) {
    setForm((anterior) => ({ ...anterior, [campo]: valor }));
  }

  const receberCodigoDoCelular = useCallback((codigo: string) => {
    setForm((anterior) => ({ ...anterior, codigo_rastreio: codigo.trim().toUpperCase() }));
    setLeitorCelularAberto(false);
    setErro('');
  }, []);

  async function salvarPacote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (salvando) return;

    const codigo = form.codigo_rastreio.trim().toUpperCase();
    const parceiroOutro = form.parceiro_outro.trim();
    const previsaoColeta = calcularPrevisaoColeta(form.data_bipagem);
    if (!codigo || !form.data_bipagem) {
      setErro('Informe o código de rastreio e a data/hora da bipagem.');
      return;
    }
    if (!previsaoColeta) {
      setErro('A data e a hora da bipagem não são válidas. Corrija para calcular a coleta.');
      return;
    }
    if (form.parceiro === 'Outro parceiro' && !parceiroOutro) {
      setErro('Informe o nome do parceiro para continuar.');
      return;
    }
    if (form.status === 'Retirado pelo destinatário' && !form.data_retirada) {
      setErro('Informe a data e a hora em que o pacote foi retirado.');
      return;
    }

    setSalvando(true);
    setErro('');
    const payload = {
      codigo_rastreio: codigo,
      parceiro: form.parceiro,
      parceiro_outro: form.parceiro === 'Outro parceiro' ? parceiroOutro : null,
      data_bipagem: new Date(form.data_bipagem).toISOString(),
      destinatario_nome: form.destinatario_nome.trim() || null,
      destinatario_telefone: form.destinatario_telefone.trim() || null,
      status: form.status,
      data_retirada: form.status === 'Retirado pelo destinatário' && form.data_retirada
        ? new Date(form.data_retirada).toISOString()
        : null,
      data_coleta_prevista: previsaoColeta.dataColeta,
      observacoes: form.observacoes.trim() || null,
    };

    try {
      const consulta = pacoteEditando
        ? supabase.from('pacotes_total_express').update(payload).eq('id', pacoteEditando.id)
        : supabase.from('pacotes_total_express').insert([payload]);
      const { error } = await consulta;
      if (error) throw error;
      setModalAberto(false);
      setPacoteEditando(null);
      setForm(criarFormulario());
      await carregarPacotes();
    } catch (error) {
      const detalhe = mensagemDoErro(error);
      console.error('Erro ao salvar pacote da Total Express:', error);
      setErro(detalhe.toLowerCase().includes('codigo_rastreio_unico') || detalhe.toLowerCase().includes('duplicate')
        ? 'Este código de rastreio já está registrado. Edite o pacote existente caso precise corrigir algum dado.'
        : `Não foi possível salvar o pacote. ${detalhe}`);
    } finally {
      setSalvando(false);
    }
  }

  async function marcarComoRetirado(pacote: Pacote) {
    const confirmou = window.confirm(`Confirmar a retirada do pacote ${pacote.codigo_rastreio}?`);
    if (!confirmou) return;
    const retirada = new Date().toISOString();
    setIdProcessando(pacote.id);
    try {
      const { error } = await supabase
        .from('pacotes_total_express')
        .update({ status: 'Retirado pelo destinatário', data_retirada: retirada })
        .eq('id', pacote.id);
      if (error) throw error;
      setPacotes((lista) => lista.map((item) => item.id === pacote.id
        ? { ...item, status: 'Retirado pelo destinatário', data_retirada: retirada }
        : item));
    } catch (error) {
      console.error('Erro ao marcar pacote como retirado:', error);
      setErro(`Não foi possível registrar a retirada. ${mensagemDoErro(error)}`);
    } finally {
      setIdProcessando(null);
    }
  }

  async function excluirPacote(pacote: Pacote) {
    const confirmou = window.confirm(`Excluir o pacote ${pacote.codigo_rastreio}?\n\nEle deixará de constar no fechamento do mês. Esta ação não pode ser desfeita.`);
    if (!confirmou) return;
    setIdProcessando(pacote.id);
    try {
      const { error } = await supabase.from('pacotes_total_express').delete().eq('id', pacote.id);
      if (error) throw error;
      setPacotes((lista) => lista.filter((item) => item.id !== pacote.id));
    } catch (error) {
      console.error('Erro ao excluir pacote da Total Express:', error);
      setErro(`Não foi possível excluir o pacote. ${mensagemDoErro(error)}`);
    } finally {
      setIdProcessando(null);
    }
  }

  function exportarCsv() {
    const colunas = ['Data e hora da bipagem', 'Coleta prevista', 'Rastreio', 'Parceiro', 'Destinatário', 'Telefone', 'Status', 'Data da retirada', 'Observações'];
    const linhas = pacotesFiltrados.map((pacote) => [
      dataHora(pacote.data_bipagem),
      formatarData(dadosDaColeta(pacote).data),
      pacote.codigo_rastreio,
      tituloParceiro(pacote),
      pacote.destinatario_nome || '',
      pacote.destinatario_telefone || '',
      pacote.status,
      dataHora(pacote.data_retirada),
      pacote.observacoes || '',
    ]);
    const csv = [colunas, ...linhas]
      .map((linha) => linha.map((valor) => `"${String(valor).replaceAll('"', '""')}"`).join(';'))
      .join('\n');
    const arquivo = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(arquivo);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fechamento-total-express-${periodo}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6 pb-12">
      <section className="overflow-hidden rounded-3xl bg-[#0a6787] text-white shadow-lg">
        <div className="flex flex-col gap-6 p-6 md:flex-row md:items-end md:justify-between md:p-8">
          <div className="max-w-3xl">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-[#f4c400]">
              <Icone nome="pacote" className="h-6 w-6" />
            </div>
            <h2 className="text-3xl font-black tracking-tight">Pacotes Total Express</h2>
            <p className="mt-2 text-sm font-medium leading-6 text-[#d8f3fc]">
              Registre cada bipagem, acompanhe as retiradas e tenha o fechamento mensal pronto para conferência.
            </p>
          </div>
          <button type="button" onClick={abrirCadastro} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#f4c400] px-5 font-black text-[#151515] shadow-lg transition-colors hover:bg-white focus:outline-none focus:ring-4 focus:ring-white/35">
            <Icone nome="mais" className="h-5 w-5" />
            Registrar pacote
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-white/15 bg-[#075774] px-6 py-4 md:px-8">
          <button type="button" aria-label="Mês anterior" onClick={() => setPeriodo((atual) => periodoAnterior(atual, -1))} className="rounded-lg p-2 text-white transition-colors hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white/60">
            <Icone nome="seta-esquerda" className="h-5 w-5" />
          </button>
          <label className="flex items-center gap-2 text-sm font-bold text-white" htmlFor="periodo-total-express">
            <Icone nome="calendario" className="h-4 w-4 text-[#f4c400]" />
            <span className="sr-only">Mês e ano do fechamento</span>
            <input id="periodo-total-express" type="month" value={periodo} onChange={(event) => setPeriodo(event.target.value || mesLocalAtual())} className="rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-sm font-bold text-white outline-none [color-scheme:dark] focus:border-[#f4c400]" />
          </label>
          <span className="hidden text-sm font-medium text-[#d8f3fc] md:inline">{periodoLegivel(periodo)}</span>
          <button type="button" aria-label="Próximo mês" onClick={() => setPeriodo((atual) => periodoAnterior(atual, 1))} className="rounded-lg p-2 text-white transition-colors hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white/60">
            <Icone nome="seta-direita" className="h-5 w-5" />
          </button>
          {periodo !== mesLocalAtual() && <button type="button" onClick={() => setPeriodo(mesLocalAtual())} className="ml-auto rounded-lg px-3 py-2 text-xs font-black text-[#f4c400] transition-colors hover:bg-white/10">Voltar para este mês</button>}
        </div>
      </section>

      {erro && (
        <div role="alert" className="flex items-start justify-between gap-4 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-800">
          <span>{erro}</span>
          <button type="button" aria-label="Fechar aviso" onClick={() => setErro('')} className="rounded-md p-1 hover:bg-red-100"><Icone nome="fechar" className="h-4 w-4" /></button>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-sky-100">
          <div className="flex items-center justify-between text-[#0a6787]"><span className="text-xs font-black uppercase tracking-wide">Pacotes bipados</span><Icone nome="pacote" className="h-5 w-5" /></div>
          <p className="mt-3 text-4xl font-black tabular-nums text-[#0a0a0a]">{pacotesContabilizados.length}</p>
          <p className="mt-1 text-xs font-medium text-[#5c7b88]">{pacotes.length - pacotesContabilizados.length} cancelado(s) fora do cálculo</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-emerald-100">
          <div className="flex items-center justify-between text-emerald-700"><span className="text-xs font-black uppercase tracking-wide">Valor por pacote</span><Icone nome="dinheiro" className="h-5 w-5" /></div>
          <p className="mt-3 text-4xl font-black tabular-nums text-emerald-700">{moeda(faixa.valorUnitario)}</p>
          <p className="mt-1 text-xs font-medium text-[#5c7b88]">{faixa.nome}</p>
        </div>
        <div className="rounded-2xl bg-[#fff8dc] p-5 shadow-sm ring-1 ring-[#eed678]">
          <div className="flex items-center justify-between text-[#7b6100]"><span className="text-xs font-black uppercase tracking-wide">Fechamento estimado</span><Icone nome="dinheiro" className="h-5 w-5" /></div>
          <p className="mt-3 text-4xl font-black tabular-nums text-[#0a0a0a]">{moeda(fechamentoEstimado)}</p>
          <p className="mt-1 text-xs font-medium text-[#786d50]">{pacotesContabilizados.length} × {moeda(faixa.valorUnitario)}</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-amber-100">
          <div className="flex items-center justify-between text-amber-700"><span className="text-xs font-black uppercase tracking-wide">Aguardando retirada</span><Icone nome="relogio" className="h-5 w-5" /></div>
          <p className="mt-3 text-4xl font-black tabular-nums text-amber-700">{pendentes}</p>
          <p className="mt-1 text-xs font-medium text-[#5c7b88]">pacote(s) ainda no ponto</p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.4fr,0.6fr]">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 md:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="text-xl font-black text-[#0a6787]">Regra do fechamento</h3>
              <p className="mt-1 text-sm leading-6 text-[#58727d]">A faixa atingida no mês é aplicada ao total de pacotes bipados e não cancelados.</p>
            </div>
            <div className="rounded-xl bg-[#eaf7fb] px-4 py-3 text-right">
              <p className="text-[11px] font-black uppercase tracking-wide text-[#39758a]">Faixa atual</p>
              <p className="mt-1 font-black text-[#0a6787]">{faixa.nome}</p>
            </div>
          </div>
          <div className="mt-5 grid overflow-hidden rounded-xl border border-[#d9edf3] text-sm md:grid-cols-3">
            {[
              ['Até 500 pacotes', 'R$ 0,80'],
              ['501 a 2.000 pacotes', 'R$ 0,60'],
              ['A partir de 2.001 pacotes', 'R$ 0,40'],
            ].map(([nome, valor]) => {
              const ativa = nome === faixa.nome || (nome === '501 a 2.000 pacotes' && faixa.nome === 'De 501 a 2.000 pacotes') || (nome === 'A partir de 2.001 pacotes' && faixa.nome === 'A partir de 2.001 pacotes');
              return <div key={nome} className={`p-4 ${ativa ? 'bg-[#0a6787] text-white' : 'bg-white text-[#45636e]'} md:border-r md:last:border-r-0 md:border-[#d9edf3]`}><p className="font-bold">{nome}</p><p className={`mt-1 text-lg font-black ${ativa ? 'text-[#f4c400]' : 'text-[#0a6787]'}`}>{valor} <span className="text-xs font-bold">cada</span></p></div>;
            })}
          </div>
        </div>

        <div className="rounded-2xl bg-[#0a0a0a] p-5 text-white shadow-sm md:p-6">
          <h3 className="text-xl font-black">Fechamento em números</h3>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex items-center justify-between border-b border-white/15 pb-3"><dt className="text-white/65">Período</dt><dd className="font-bold capitalize">{periodoLegivel(periodo)}</dd></div>
            <div className="flex items-center justify-between border-b border-white/15 pb-3"><dt className="text-white/65">Pacotes contabilizados</dt><dd className="font-black tabular-nums text-[#f4c400]">{pacotesContabilizados.length}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-white/65">Previsão de recebimento</dt><dd className="font-black tabular-nums text-[#f4c400]">{moeda(fechamentoEstimado)}</dd></div>
          </dl>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 md:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h3 className="text-xl font-black text-[#0a6787]">Movimentação do mês</h3>
            <p className="mt-1 text-sm text-[#58727d]">Pesquise, filtre e mantenha o histórico de cada volume bipado.</p>
          </div>
          <button type="button" onClick={exportarCsv} disabled={pacotesFiltrados.length === 0} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#0a6787] px-4 text-sm font-black text-[#0a6787] transition-colors hover:bg-[#eaf7fb] disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus:ring-4 focus:ring-sky-100">
            <Icone nome="download" className="h-4 w-4" /> Exportar CSV
          </button>
        </div>

        <div className="mt-5 grid gap-3 lg:grid-cols-[1fr,220px,220px]">
          <label className="relative block">
            <span className="sr-only">Buscar pacote</span>
            <Icone nome="lupa" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#5d8796]" />
            <input value={busca} onChange={(event) => setBusca(event.target.value)} placeholder="Buscar por rastreio, cliente, parceiro ou observação" className="h-11 w-full rounded-xl border border-[#cfe4eb] bg-[#fbfeff] pl-10 pr-3 text-sm text-[#173a46] outline-none transition focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" />
          </label>
          <select value={filtroParceiro} onChange={(event) => setFiltroParceiro(event.target.value as FiltroParceiro)} className="h-11 rounded-xl border border-[#cfe4eb] bg-[#fbfeff] px-3 text-sm font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100">
            <option value="Todos">Todos os parceiros</option>
            {PARCEIROS_TOTAL_EXPRESS.map((parceiro) => <option key={parceiro} value={parceiro}>{parceiro}</option>)}
          </select>
          <select value={filtroStatus} onChange={(event) => setFiltroStatus(event.target.value as FiltroStatus)} className="h-11 rounded-xl border border-[#cfe4eb] bg-[#fbfeff] px-3 text-sm font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100">
            <option value="Todos">Todos os status</option>
            {STATUS_PACOTE.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-[#d9edf3]">
          <table className="min-w-[1060px] w-full text-left text-sm">
            <thead className="bg-[#eef9fc] text-[11px] uppercase tracking-wide text-[#356b7d]">
              <tr><th className="px-4 py-3 font-black">Bipagem</th><th className="px-4 py-3 font-black">Coleta prevista</th><th className="px-4 py-3 font-black">Rastreio / parceiro</th><th className="px-4 py-3 font-black">Destinatário</th><th className="px-4 py-3 font-black">Status</th><th className="px-4 py-3 text-right font-black">Ações</th></tr>
            </thead>
            <tbody className="divide-y divide-[#e1f0f4] text-[#214450]">
              {carregando ? <tr><td colSpan={6} className="px-4 py-12 text-center font-medium text-[#58727d]">Carregando os pacotes de {periodoLegivel(periodo)}…</td></tr> : null}
              {!carregando && pacotesFiltrados.length === 0 ? <tr><td colSpan={6} className="px-4 py-12 text-center"><div className="mx-auto flex max-w-sm flex-col items-center"><div className="mb-3 rounded-full bg-[#eaf7fb] p-3 text-[#0a6787]"><Icone nome="pacote" className="h-6 w-6" /></div><p className="font-black text-[#0a6787]">Nenhum pacote encontrado</p><p className="mt-1 text-sm text-[#58727d]">Registre uma bipagem ou altere os filtros para visualizar o mês.</p></div></td></tr> : null}
              {!carregando && pacotesFiltrados.map((pacote) => <tr key={pacote.id} className="transition-colors hover:bg-[#fbfeff]">
                <td className="whitespace-nowrap px-4 py-4 font-medium tabular-nums text-[#58727d]">{dataHora(pacote.data_bipagem)}</td>
                <ColetaPrevista pacote={pacote} />
                <td className="px-4 py-4"><p className="font-black text-[#0a6787]">{pacote.codigo_rastreio}</p><p className="mt-1 text-xs font-medium text-[#58727d]">{tituloParceiro(pacote)}</p></td>
                <td className="px-4 py-4"><p className="font-bold">{pacote.destinatario_nome || 'Não informado'}</p>{pacote.destinatario_telefone && <p className="mt-1 text-xs text-[#58727d]">{pacote.destinatario_telefone}</p>}</td>
                <td className="px-4 py-4"><span className={`inline-flex rounded-full border px-3 py-1 text-xs font-black ${classeStatus(pacote.status)}`}>{pacote.status}</span>{pacote.status === 'Retirado pelo destinatário' && <p className="mt-1 text-xs text-[#58727d]">{dataHora(pacote.data_retirada)}</p>}</td>
                <td className="px-4 py-4"><div className="flex justify-end gap-2">{pacote.status === 'Recebido no ponto' && <button type="button" onClick={() => void marcarComoRetirado(pacote)} disabled={idProcessando === pacote.id} title="Marcar como retirado" className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 focus:outline-none focus:ring-4 focus:ring-emerald-100"><Icone nome="check" className="h-4 w-4" /></button>}<button type="button" onClick={() => abrirEdicao(pacote)} disabled={idProcessando === pacote.id} title="Editar pacote" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#cfe4eb] text-[#0a6787] transition-colors hover:bg-[#eaf7fb] disabled:opacity-50 focus:outline-none focus:ring-4 focus:ring-sky-100"><Icone nome="editar" className="h-4 w-4" /></button><button type="button" onClick={() => void excluirPacote(pacote)} disabled={idProcessando === pacote.id} title="Excluir pacote" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 focus:outline-none focus:ring-4 focus:ring-red-100"><Icone nome="lixeira" className="h-4 w-4" /></button></div></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs font-medium text-[#58727d]">Exibindo {pacotesFiltrados.length} de {pacotes.length} pacote(s) do mês. Pacotes cancelados ficam fora da previsão de recebimento.</p>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 md:p-6">
        <h3 className="text-xl font-black text-[#0a6787]">Origem dos pacotes</h3>
        {resumoPorParceiro.length === 0 ? <p className="mt-3 text-sm text-[#58727d]">O resumo por parceiro aparecerá após o primeiro pacote do mês.</p> : <div className="mt-4 flex flex-wrap gap-3">{resumoPorParceiro.map(([parceiro, quantidade]) => <div key={parceiro} className="rounded-xl bg-[#f5fbfd] px-4 py-3 ring-1 ring-[#d9edf3]"><p className="text-xs font-black uppercase tracking-wide text-[#39758a]">{parceiro}</p><p className="mt-1 text-2xl font-black tabular-nums text-[#0a6787]">{quantidade}<span className="ml-1 text-xs font-bold text-[#58727d]">pacote(s)</span></p></div>)}</div>}
      </section>

      {modalAberto && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#062c3a]/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="titulo-pacote-modal">
        <form onSubmit={(event) => void salvarPacote(event)} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#e0eef2] bg-white px-6 py-5">
            <div><h3 id="titulo-pacote-modal" className="text-xl font-black text-[#0a6787]">{pacoteEditando ? 'Editar pacote' : 'Registrar pacote bipado'}</h3><p className="mt-1 text-sm text-[#58727d]">Os campos com * são obrigatórios.</p></div>
            <button type="button" onClick={fecharModal} aria-label="Fechar cadastro" className="rounded-lg p-2 text-[#58727d] transition-colors hover:bg-[#eaf7fb] hover:text-[#0a6787] focus:outline-none focus:ring-4 focus:ring-sky-100"><Icone nome="fechar" className="h-5 w-5" /></button>
          </div>
          <div className="grid gap-5 p-6 md:grid-cols-2">
            <label className="md:col-span-2"><span className="text-sm font-black text-[#214450]">Código de rastreio *</span><div className="mt-2 flex flex-col gap-2 sm:flex-row"><input required autoFocus value={form.codigo_rastreio} onChange={(event) => atualizarForm('codigo_rastreio', event.target.value)} placeholder="Bipe ou digite o código da etiqueta" className="h-11 min-w-0 flex-1 rounded-xl border border-[#cfe4eb] px-3 font-bold uppercase text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" /><button type="button" onClick={() => setLeitorCelularAberto(true)} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#0a6787] px-4 text-sm font-black text-[#0a6787] transition-colors hover:bg-[#eaf7fb] focus:outline-none focus:ring-4 focus:ring-sky-100"><Icone nome="camera" className="h-4 w-4" />Ler pelo celular</button></div><span className="mt-2 block text-xs font-medium text-[#58727d]">Abra o QR Code no computador, leia com o celular e use a câmera para capturar a etiqueta.</span></label>
            <label><span className="text-sm font-black text-[#214450]">Parceiro *</span><select value={form.parceiro} onChange={(event) => atualizarForm('parceiro', event.target.value as ParceiroTotalExpress)} className="mt-2 h-11 w-full rounded-xl border border-[#cfe4eb] bg-white px-3 font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100">{PARCEIROS_TOTAL_EXPRESS.map((parceiro) => <option key={parceiro} value={parceiro}>{parceiro}</option>)}</select></label>
            <label><span className="text-sm font-black text-[#214450]">Data e hora da bipagem *</span><input type="datetime-local" required value={form.data_bipagem} onChange={(event) => atualizarForm('data_bipagem', event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#cfe4eb] px-3 font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" /></label>
            {previsaoDaBipagem && <div className={`md:col-span-2 rounded-xl px-4 py-3 ${previsaoDaBipagem.coletaNoMesmoDia ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'}`}><div className="flex items-start gap-3"><div className="mt-0.5"><Icone nome="calendario" className="h-5 w-5" /></div><div><p className="font-black">Coleta prevista: {formatarData(previsaoDaBipagem.dataColeta)}</p><p className="mt-1 text-xs font-medium leading-5">{previsaoDaBipagem.coletaNoMesmoDia ? 'Bipado até as 11:00: entra na coleta deste mesmo dia.' : 'Bipado após as 11:00: entra na coleta do dia seguinte.'} A regra é recalculada se você alterar a data ou a hora.</p></div></div></div>}
            {form.parceiro === 'Outro parceiro' && <label className="md:col-span-2"><span className="text-sm font-black text-[#214450]">Nome do parceiro *</span><input required value={form.parceiro_outro} onChange={(event) => atualizarForm('parceiro_outro', event.target.value)} placeholder="Ex.: loja ou marketplace não listado" className="mt-2 h-11 w-full rounded-xl border border-[#cfe4eb] px-3 font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" /></label>}
            <label><span className="text-sm font-black text-[#214450]">Nome do destinatário</span><input value={form.destinatario_nome} onChange={(event) => atualizarForm('destinatario_nome', event.target.value)} placeholder="Nome que consta na etiqueta" className="mt-2 h-11 w-full rounded-xl border border-[#cfe4eb] px-3 font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" /></label>
            <label><span className="text-sm font-black text-[#214450]">Telefone do destinatário</span><input value={form.destinatario_telefone} onChange={(event) => atualizarForm('destinatario_telefone', event.target.value)} placeholder="Opcional" className="mt-2 h-11 w-full rounded-xl border border-[#cfe4eb] px-3 font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" /></label>
            <label><span className="text-sm font-black text-[#214450]">Situação</span><select value={form.status} onChange={(event) => atualizarForm('status', event.target.value as StatusPacote)} className="mt-2 h-11 w-full rounded-xl border border-[#cfe4eb] bg-white px-3 font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100">{STATUS_PACOTE.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
            <label><span className="text-sm font-black text-[#214450]">Data e hora da retirada {form.status === 'Retirado pelo destinatário' ? '*' : ''}</span><input type="datetime-local" required={form.status === 'Retirado pelo destinatário'} disabled={form.status !== 'Retirado pelo destinatário'} value={form.data_retirada} onChange={(event) => atualizarForm('data_retirada', event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#cfe4eb] px-3 font-medium text-[#173a46] outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" /></label>
            <label className="md:col-span-2"><span className="text-sm font-black text-[#214450]">Observações</span><textarea value={form.observacoes} onChange={(event) => atualizarForm('observacoes', event.target.value)} rows={3} placeholder="Ex.: pacote danificado, comprovante apresentado, recado ao cliente…" className="mt-2 w-full resize-y rounded-xl border border-[#cfe4eb] px-3 py-2 font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" /></label>
          </div>
          <div className="flex flex-col-reverse gap-3 border-t border-[#e0eef2] bg-[#f8fcfd] px-6 py-5 sm:flex-row sm:justify-end"><button type="button" onClick={fecharModal} disabled={salvando} className="h-11 rounded-xl px-5 text-sm font-black text-[#58727d] transition-colors hover:bg-[#eaf7fb] disabled:opacity-50">Cancelar</button><button type="submit" disabled={salvando} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0a6787] px-6 text-sm font-black text-white transition-colors hover:bg-[#07516a] disabled:cursor-wait disabled:opacity-70 focus:outline-none focus:ring-4 focus:ring-sky-200"><Icone nome="check" className="h-4 w-4" />{salvando ? 'Salvando…' : pacoteEditando ? 'Salvar alterações' : 'Registrar pacote'}</button></div>
        </form>
      </div>}
      <LeitorEtiquetaCelularModal aberto={leitorCelularAberto} aoFechar={() => setLeitorCelularAberto(false)} aoReceberCodigo={receberCodigoDoCelular} />
    </div>
  );
}

