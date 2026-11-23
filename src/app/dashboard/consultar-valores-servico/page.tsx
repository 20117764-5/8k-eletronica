"use client";

import { useMemo, useState } from 'react';
import {
  ITENS_PRECIFICACAO,
  PARAMETROS_PRECIFICACAO,
  type CategoriaServico,
  type ItemPrecificacao,
} from '@/data/precificacaoServicos';

type CategoriaFiltro = 'Todos' | CategoriaServico;

const CATEGORIAS: { valor: CategoriaFiltro; rotulo: string; icone: string }[] = [
  { valor: 'Todos', rotulo: 'Todos os serviços', icone: '🧰' },
  { valor: 'Display', rotulo: 'Displays', icone: '📱' },
  { valor: 'Bateria', rotulo: 'Baterias', icone: '🔋' },
  { valor: 'Dock de carga', rotulo: 'Docks de carga', icone: '🔌' },
];

const formatarMoeda = (valor: number) => new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
}).format(valor);

const normalizar = (valor: string) => valor
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('pt-BR');

function calcularPreco(custoPeca: number, maoDeObra: number, risco: number) {
  const valores = [custoPeca, maoDeObra, risco];
  const valoresValidos = valores.map((valor) => Number.isFinite(valor) && valor > 0 ? valor : 0);
  if (valoresValidos.every((valor) => valor === 0)) {
    return { subtotal: 0, precoBase: 0, precoSugerido: 0, taxaEstimada: 0 };
  }
  const subtotal = valoresValidos.reduce((total, valor) => total + valor, PARAMETROS_PRECIFICACAO.custoOperacional);
  const precoBase = subtotal / (1 - PARAMETROS_PRECIFICACAO.taxaVenda);
  const precoSugerido = Math.ceil(precoBase / PARAMETROS_PRECIFICACAO.arredondamento) * PARAMETROS_PRECIFICACAO.arredondamento;

  return {
    subtotal,
    precoBase,
    precoSugerido,
    taxaEstimada: precoSugerido - subtotal,
  };
}

function nomeDoServico(categoria: CategoriaServico) {
  if (categoria === 'Display') return 'Troca de display';
  if (categoria === 'Bateria') return 'Troca de bateria';
  return 'Troca de dock de carga';
}

export default function ConsultarValoresServicoPage() {
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState<CategoriaFiltro>('Todos');
  const [marca, setMarca] = useState('Todas');
  const [risco, setRisco] = useState('Todos');
  const [limite, setLimite] = useState(18);
  const [selecionado, setSelecionado] = useState<ItemPrecificacao | null>(null);
  const [custoPeca, setCustoPeca] = useState('0');
  const [maoDeObra, setMaoDeObra] = useState('0');
  const [reservaRisco, setReservaRisco] = useState('0');
  const [copiado, setCopiado] = useState(false);

  const marcas = useMemo(() => Array.from(new Set(
    ITENS_PRECIFICACAO
      .filter((item) => categoria === 'Todos' || item.categoria === categoria)
      .map((item) => item.marca)
  )).sort((a, b) => a.localeCompare(b, 'pt-BR')), [categoria]);

  const resultados = useMemo(() => {
    const termo = normalizar(busca.trim());
    return ITENS_PRECIFICACAO.filter((item) => {
      const correspondeCategoria = categoria === 'Todos' || item.categoria === categoria;
      const correspondeMarca = marca === 'Todas' || item.marca === marca;
      const correspondeRisco = risco === 'Todos' || item.nivelRisco === risco;
      const textoItem = normalizar(`${item.marca} ${item.modelo} ${item.categoria}`);
      return correspondeCategoria && correspondeMarca && correspondeRisco && (!termo || textoItem.includes(termo));
    });
  }, [busca, categoria, marca, risco]);

  const preco = calcularPreco(Number(custoPeca), Number(maoDeObra), Number(reservaRisco));
  const itensVisiveis = resultados.slice(0, limite);

  const selecionarItem = (item: ItemPrecificacao) => {
    setSelecionado(item);
    setCustoPeca(String(item.custoPeca));
    setMaoDeObra(String(item.maoDeObra));
    setReservaRisco(String(item.risco));
    setCopiado(false);
  };

  const trocarCategoria = (novaCategoria: CategoriaFiltro) => {
    setCategoria(novaCategoria);
    setMarca('Todas');
    setLimite(18);
  };

  const copiarOrcamento = async () => {
    const servico = selecionado ? `${nomeDoServico(selecionado.categoria)} — ${selecionado.marca} ${selecionado.modelo}` : 'Serviço personalizado';
    const texto = [
      '8K Eletrônica',
      `Serviço: ${servico}`,
      `Peça: ${formatarMoeda(Number(custoPeca) || 0)}`,
      `Mão de obra: ${formatarMoeda(Number(maoDeObra) || 0)}`,
      `Reserva técnica: ${formatarMoeda(Number(reservaRisco) || 0)}`,
      `Valor recomendado: ${formatarMoeda(preco.precoSugerido)}`,
      'Valor sujeito à confirmação de compatibilidade, estoque e avaliação técnica.',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2200);
    } catch {
      window.prompt('Copie o resumo do orçamento:', texto);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0a6787] via-[#0b7497] to-[#38bdf8] p-7 text-white shadow-xl">
        <div className="absolute -right-8 -top-12 text-[190px] opacity-10" aria-hidden="true">R$</div>
        <div className="relative max-w-3xl">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[#d9f6ff]">Tabela inteligente de bancada</p>
          <h2 className="mt-2 text-3xl font-black tracking-tight">Consultar valores de serviço</h2>
          <p className="mt-3 text-sm font-medium leading-relaxed text-[#e6faff]">Encontre a peça pelo modelo, veja a mão de obra indicada e chegue a um valor de cobrança já arredondado para a O.S.</p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#dceef5] bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-[#73a8bd]">Referências disponíveis</p>
          <p className="mt-1 text-3xl font-black text-[#0a6787]">{ITENS_PRECIFICACAO.length}</p>
          <p className="mt-1 text-xs text-gray-500">Displays, baterias e docks.</p>
        </div>
        <div className="rounded-2xl border border-[#dceef5] bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-[#73a8bd]">Taxa considerada</p>
          <p className="mt-1 text-3xl font-black text-[#0a6787]">{(PARAMETROS_PRECIFICACAO.taxaVenda * 100).toFixed(0)}%</p>
          <p className="mt-1 text-xs text-gray-500">Venda e impostos estimados.</p>
        </div>
        <div className="rounded-2xl border border-[#dceef5] bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-[#73a8bd]">Arredondamento</p>
          <p className="mt-1 text-3xl font-black text-[#0a6787]">R$ {PARAMETROS_PRECIFICACAO.arredondamento}</p>
          <p className="mt-1 text-xs text-gray-500">Sempre para cima no valor final.</p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="space-y-5">
          <div className="rounded-3xl border border-[#dceef5] bg-white p-5 shadow-sm">
            <label className="block text-xs font-bold uppercase tracking-wide text-[#0a6787]" htmlFor="buscar-servico">Buscar peça, marca ou modelo</label>
            <div className="relative mt-2">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg" aria-hidden="true">🔎</span>
              <input id="buscar-servico" value={busca} onChange={(event) => { setBusca(event.target.value); setLimite(18); }} placeholder="Ex.: iPhone 11, G54, Note 12, S20..." className="w-full rounded-2xl border border-[#cfe7f0] bg-[#f8fcff] py-4 pl-12 pr-4 font-bold text-[#0a6787] outline-none transition focus:border-[#38bdf8] focus:ring-4 focus:ring-[#e0f7ff]" />
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {CATEGORIAS.map((opcao) => (
                <button key={opcao.valor} type="button" onClick={() => trocarCategoria(opcao.valor)} className={`rounded-xl px-3 py-2 text-xs font-black transition ${categoria === opcao.valor ? 'bg-[#0a6787] text-white shadow-sm' : 'bg-[#eaf7fb] text-[#0a6787] hover:bg-[#d9f2fa]'}`}>
                  <span aria-hidden="true">{opcao.icone} </span>{opcao.rotulo}
                </button>
              ))}
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold uppercase tracking-wide text-[#73a8bd]">Marca
                <select value={marca} onChange={(event) => { setMarca(event.target.value); setLimite(18); }} className="mt-1 w-full rounded-xl border border-[#dceef5] bg-white px-3 py-3 text-sm font-bold normal-case text-[#0a6787] outline-none focus:border-[#38bdf8]">
                  <option>Todas</option>
                  {marcas.map((nomeMarca) => <option key={nomeMarca}>{nomeMarca}</option>)}
                </select>
              </label>
              <label className="text-xs font-bold uppercase tracking-wide text-[#73a8bd]">Nível de risco
                <select value={risco} onChange={(event) => { setRisco(event.target.value); setLimite(18); }} className="mt-1 w-full rounded-xl border border-[#dceef5] bg-white px-3 py-3 text-sm font-bold normal-case text-[#0a6787] outline-none focus:border-[#38bdf8]">
                  <option>Todos</option>
                  {Array.from(new Set(ITENS_PRECIFICACAO.map((item) => item.nivelRisco))).sort().map((nivel) => <option key={nivel}>{nivel}</option>)}
                </select>
              </label>
            </div>
          </div>

          <div className="rounded-3xl border border-[#dceef5] bg-white shadow-sm">
            <div className="flex flex-col gap-2 border-b border-[#eaf5f8] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-black text-[#0a6787]">Resultados da consulta</h3>
                <p className="mt-1 text-xs text-gray-500">{resultados.length} {resultados.length === 1 ? 'referência encontrada' : 'referências encontradas'}.</p>
              </div>
              {(busca || categoria !== 'Todos' || marca !== 'Todas' || risco !== 'Todos') && <button type="button" onClick={() => { setBusca(''); setCategoria('Todos'); setMarca('Todas'); setRisco('Todos'); setLimite(18); }} className="self-start rounded-lg bg-gray-100 px-3 py-2 text-xs font-bold text-gray-600 hover:bg-gray-200">Limpar filtros</button>}
            </div>

            {resultados.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-4xl" aria-hidden="true">🛠️</p>
                <p className="mt-3 font-black text-[#0a6787]">Nenhuma referência encontrada</p>
                <p className="mt-1 text-sm text-gray-500">Tente apenas a marca ou uma parte do modelo. Você também pode usar o simulador ao lado.</p>
              </div>
            ) : (
              <div className="divide-y divide-[#edf6f9]">
                {itensVisiveis.map((item, indice) => {
                  const estaSelecionado = selecionado?.categoria === item.categoria && selecionado?.marca === item.marca && selecionado?.modelo === item.modelo && selecionado?.pagina === item.pagina;
                  return (
                    <article key={`${item.categoria}-${item.marca}-${item.modelo}-${item.pagina}-${indice}`} className={`p-5 transition ${estaSelecionado ? 'bg-[#f0fbff]' : 'hover:bg-[#fbfdff]'}`}>
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-[#e0f7ff] px-2 py-1 text-[10px] font-black uppercase tracking-wide text-[#0a6787]">{item.categoria}</span>
                            <span className={`rounded-md px-2 py-1 text-[10px] font-black uppercase tracking-wide ${item.nivelRisco === 'Alto' ? 'bg-red-50 text-red-700' : item.nivelRisco === 'Moderado' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{item.nivelRisco}</span>
                          </div>
                          <h4 className="mt-2 truncate font-black text-[#0a6787]">{item.marca} <span className="font-bold">{item.modelo}</span></h4>
                          <p className="mt-1 text-xs text-gray-500">Peça: {formatarMoeda(item.custoPeca)} · Mão de obra: {formatarMoeda(item.maoDeObra)} · Reserva: {formatarMoeda(item.risco)}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-4 sm:text-right">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wide text-[#73a8bd]">Cobrar</p>
                            <p className="text-xl font-black text-emerald-600">{formatarMoeda(item.precoFinal)}</p>
                          </div>
                          <button type="button" onClick={() => selecionarItem(item)} className="rounded-xl bg-[#0a6787] px-4 py-3 text-xs font-black text-white shadow-sm transition hover:bg-[#08526c]">Ver cálculo</button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {resultados.length > limite && <div className="border-t border-[#edf6f9] p-4 text-center"><button type="button" onClick={() => setLimite((atual) => atual + 18)} className="rounded-xl bg-[#e0f7ff] px-5 py-3 text-xs font-black text-[#0a6787] hover:bg-[#cceff9]">Mostrar mais referências</button></div>}
          </div>
        </div>

        <aside className="h-fit rounded-3xl border border-[#dceef5] bg-white p-5 shadow-lg xl:sticky xl:top-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.14em] text-[#73a8bd]">Simulador de cobrança</p>
              <h3 className="mt-1 text-xl font-black text-[#0a6787]">Valor recomendado</h3>
            </div>
            <span className="rounded-xl bg-[#e0f7ff] p-2 text-xl" aria-hidden="true">🧮</span>
          </div>

          {selecionado ? (
            <div className="mt-4 rounded-2xl border border-[#cfeaf3] bg-[#f2fbfe] p-4">
              <p className="text-[10px] font-black uppercase tracking-wide text-[#0a6787]">{nomeDoServico(selecionado.categoria)}</p>
              <p className="mt-1 font-black text-[#0a6787]">{selecionado.marca} {selecionado.modelo}</p>
              <p className="mt-1 text-xs text-gray-500">Referência da página {selecionado.pagina} da tabela do fornecedor.</p>
            </div>
          ) : (
            <p className="mt-4 rounded-2xl bg-[#f8fcff] p-4 text-sm leading-relaxed text-gray-600">Escolha uma referência ao lado ou informe valores próprios para calcular um serviço que não está na tabela.</p>
          )}

          <div className="mt-5 space-y-4">
            <label className="block text-xs font-bold uppercase tracking-wide text-[#73a8bd]">Custo da peça (R$)
              <input inputMode="decimal" value={custoPeca} onChange={(event) => setCustoPeca(event.target.value.replace(',', '.'))} className="mt-1 w-full rounded-xl border border-[#dceef5] bg-white px-4 py-3 text-lg font-black text-[#0a6787] outline-none focus:border-[#38bdf8]" />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wide text-[#73a8bd]">Mão de obra (R$)
              <input inputMode="decimal" value={maoDeObra} onChange={(event) => setMaoDeObra(event.target.value.replace(',', '.'))} className="mt-1 w-full rounded-xl border border-[#dceef5] bg-white px-4 py-3 text-lg font-black text-[#0a6787] outline-none focus:border-[#38bdf8]" />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wide text-[#73a8bd]">Reserva de risco (R$)
              <input inputMode="decimal" value={reservaRisco} onChange={(event) => setReservaRisco(event.target.value.replace(',', '.'))} className="mt-1 w-full rounded-xl border border-[#dceef5] bg-white px-4 py-3 text-lg font-black text-[#0a6787] outline-none focus:border-[#38bdf8]" />
            </label>
          </div>

          <div className="mt-5 rounded-2xl bg-[#0a6787] p-5 text-white shadow-inner">
            <p className="text-xs font-bold uppercase tracking-wide text-[#bfeaf7]">Cobrar do cliente</p>
            <p className="mt-1 text-4xl font-black">{formatarMoeda(preco.precoSugerido)}</p>
            <p className="mt-2 text-xs leading-relaxed text-[#d8f5fc]">Inclui {formatarMoeda(PARAMETROS_PRECIFICACAO.custoOperacional)} operacional e taxa estimada de {formatarMoeda(preco.taxaEstimada)}. Arredondado para cima em R$ {PARAMETROS_PRECIFICACAO.arredondamento}.</p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-gray-50 p-3"><p className="font-bold text-gray-500">Subtotal técnico</p><p className="mt-1 font-black text-[#0a6787]">{formatarMoeda(preco.subtotal)}</p></div>
            <div className="rounded-xl bg-gray-50 p-3"><p className="font-bold text-gray-500">Antes de arredondar</p><p className="mt-1 font-black text-[#0a6787]">{formatarMoeda(preco.precoBase)}</p></div>
          </div>

          {selecionado?.observacoes && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold leading-relaxed text-amber-800">⚠️ {selecionado.observacoes}</p>}

          <button type="button" disabled={preco.precoSugerido <= 0} onClick={copiarOrcamento} className="mt-5 w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-black text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">{copiado ? '✓ Resumo copiado' : 'Copiar resumo para orçamento'}</button>
          <p className="mt-4 text-[11px] leading-relaxed text-gray-500">Confira código, compatibilidade, qualidade da peça, estoque e condição do aparelho antes de fechar o orçamento.</p>
        </aside>
      </section>

      <p className="text-center text-xs text-gray-400">Referência: {PARAMETROS_PRECIFICACAO.referencia} · Dados da planilha de precificação de {PARAMETROS_PRECIFICACAO.dataReferencia}.</p>
    </div>
  );
}
