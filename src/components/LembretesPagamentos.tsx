"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

type PagamentoRecorrente = {
  nome: string;
  dia: number;
  icone: string;
};

const PAGAMENTOS_RECORRENTES: PagamentoRecorrente[] = [
  { nome: 'Aluguel', dia: 5, icone: '🏠' },
  { nome: 'Internet', dia: 5, icone: '🌐' },
  { nome: 'Energia', dia: 18, icone: '⚡' },
  { nome: 'DAS do MEI (CNPJ)', dia: 20, icone: '📄' },
];

const UM_DIA_EM_MS = 24 * 60 * 60 * 1000;
const EVENTO_PAGAMENTOS_ATUALIZADOS = 'lembretes-pagamentos-atualizados';
const snapshotServidorVazio = () => '[]';

function inicioDoDia(data: Date) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate());
}

function textoPrazo(diasAteVencimento: number) {
  if (diasAteVencimento === 0) return 'Vence hoje';
  if (diasAteVencimento === 1) return 'Vence amanhã';
  if (diasAteVencimento < 0) {
    const diasAtrasado = Math.abs(diasAteVencimento);
    return `Atrasado há ${diasAtrasado} ${diasAtrasado === 1 ? 'dia' : 'dias'}`;
  }
  return `Faltam ${diasAteVencimento} dias`;
}

export default function LembretesPagamentos() {
  const [aberto, setAberto] = useState(false);
  const [agora, setAgora] = useState(() => new Date());
  const chaveDoMes = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
  const chaveArmazenamento = `lembretes-pagamentos-${chaveDoMes}`;

  useEffect(() => {
    const intervalo = window.setInterval(() => setAgora(new Date()), 60_000);
    return () => window.clearInterval(intervalo);
  }, []);

  const assinarAlteracoes = useCallback((notificar: () => void) => {
    const aoAtualizarNestaAba = () => notificar();
    const aoAtualizarEmOutraAba = (evento: StorageEvent) => {
      if (evento.key === chaveArmazenamento) notificar();
    };

    window.addEventListener(EVENTO_PAGAMENTOS_ATUALIZADOS, aoAtualizarNestaAba);
    window.addEventListener('storage', aoAtualizarEmOutraAba);
    return () => {
      window.removeEventListener(EVENTO_PAGAMENTOS_ATUALIZADOS, aoAtualizarNestaAba);
      window.removeEventListener('storage', aoAtualizarEmOutraAba);
    };
  }, [chaveArmazenamento]);

  const obterPagamentosSalvos = useCallback(() => {
    try {
      return window.localStorage.getItem(chaveArmazenamento) || '[]';
    } catch {
      return '[]';
    }
  }, [chaveArmazenamento]);

  const pagamentosSalvos = useSyncExternalStore(assinarAlteracoes, obterPagamentosSalvos, snapshotServidorVazio);
  const pagamentosPagos = useMemo(() => {
    try {
      const nomes = JSON.parse(pagamentosSalvos);
      return Array.isArray(nomes) ? nomes.filter((nome): nome is string => typeof nome === 'string') : [];
    } catch {
      return [];
    }
  }, [pagamentosSalvos]);

  const alternarPagamentoPago = (nome: string) => {
    const pagamentosAtualizados = pagamentosPagos.includes(nome)
      ? pagamentosPagos.filter((pagamento) => pagamento !== nome)
      : [...pagamentosPagos, nome];

    try {
      window.localStorage.setItem(chaveArmazenamento, JSON.stringify(pagamentosAtualizados));
      window.dispatchEvent(new Event(EVENTO_PAGAMENTOS_ATUALIZADOS));
    } catch {
      // Em navegadores com armazenamento bloqueado, a confirmação não pode ser mantida após a atualização.
    }
  };

  const pagamentos = useMemo(() => {
    const hoje = inicioDoDia(agora);

    return PAGAMENTOS_RECORRENTES.map((pagamento) => {
      const vencimento = new Date(agora.getFullYear(), agora.getMonth(), pagamento.dia);
      const diasAteVencimento = Math.round((inicioDoDia(vencimento).getTime() - hoje.getTime()) / UM_DIA_EM_MS);

      return {
        ...pagamento,
        diasAteVencimento,
        urgente: diasAteVencimento === 0 || diasAteVencimento === 1,
        pago: pagamentosPagos.includes(pagamento.nome),
        atrasado: diasAteVencimento < 0 && !pagamentosPagos.includes(pagamento.nome),
      };
    });
  }, [agora, pagamentosPagos]);

  const pagamentosComAlerta = pagamentos.filter((pagamento) => (pagamento.urgente || pagamento.atrasado) && !pagamento.pago);
  const temPagamentoAtrasado = pagamentos.some((pagamento) => pagamento.atrasado);
  const mesAtual = agora.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

  return (
    <aside className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 sm:bottom-7 sm:right-7">
      {aberto && (
        <section aria-label="Lembretes de pagamentos mensais" className="w-[calc(100vw-2.5rem)] max-w-sm overflow-hidden rounded-3xl border border-[#d7eaf1] bg-white shadow-2xl">
          <header className="bg-[#0a6787] px-5 py-4 text-white">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#b9e7f5]">Controle mensal</p>
                <h2 className="mt-1 text-lg font-black">Pagamentos a lembrar</h2>
                <p className="mt-1 text-xs capitalize text-[#d6f3fb]">{mesAtual}</p>
              </div>
              <button type="button" onClick={() => setAberto(false)} aria-label="Recolher lembretes de pagamentos" className="rounded-xl p-2 text-lg font-black text-white transition hover:bg-white/15">−</button>
            </div>
          </header>

          <div className="space-y-3 p-4">
            {pagamentosComAlerta.length > 0 && (
              <div role="alert" className={`rounded-2xl border px-3 py-2 text-xs font-bold ${temPagamentoAtrasado ? 'border-red-300 bg-red-50 text-red-800' : 'border-amber-300 bg-amber-50 text-amber-800'}`}>
                <span aria-hidden="true">❗ </span>
                {temPagamentoAtrasado
                  ? (pagamentosComAlerta.length === 1 ? 'Há 1 pagamento em atraso.' : `Há ${pagamentosComAlerta.length} pagamentos que precisam de atenção.`)
                  : (pagamentosComAlerta.length === 1 ? 'Há 1 pagamento próximo do vencimento.' : `Há ${pagamentosComAlerta.length} pagamentos próximos do vencimento.`)}
              </div>
            )}

            <ul className="space-y-2">
              {pagamentos.map((pagamento) => (
                <li key={pagamento.nome} className={`flex items-center gap-3 rounded-2xl border p-3 ${pagamento.pago ? 'border-emerald-200 bg-emerald-50' : pagamento.atrasado ? 'border-red-300 bg-red-50' : pagamento.urgente ? 'border-amber-300 bg-amber-50' : 'border-[#e0f1f7] bg-[#f8fcff]'}`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-sm" aria-hidden="true">{pagamento.icone}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-[#0a6787]">{pagamento.nome}</p>
                    <p className={`mt-0.5 text-xs font-bold ${pagamento.pago ? 'text-emerald-700' : pagamento.atrasado ? 'text-red-700' : pagamento.urgente ? 'text-amber-700' : 'text-[#73a8bd]'}`}>Todo dia {pagamento.dia} · {pagamento.pago ? 'Pago neste mês' : textoPrazo(pagamento.diasAteVencimento)}</p>
                  </div>
                  <button type="button" onClick={() => alternarPagamentoPago(pagamento.nome)} aria-pressed={pagamento.pago} aria-label={pagamento.pago ? `Desfazer confirmação de pagamento de ${pagamento.nome}` : `Marcar ${pagamento.nome} como pago`} className={`shrink-0 rounded-xl px-3 py-2 text-[11px] font-black transition ${pagamento.pago ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-white text-[#0a6787] shadow-sm ring-1 ring-[#d7eaf1] hover:bg-[#e0f7ff]'}`}>
                    {pagamento.pago ? '✓ Pago' : '✓ Marcar pago'}
                  </button>
                  {!pagamento.pago && (pagamento.urgente || pagamento.atrasado) && <span className="text-xl" title={pagamento.atrasado ? 'Pagamento em atraso' : 'Pagamento próximo do vencimento'} aria-label={pagamento.atrasado ? 'Pagamento em atraso' : 'Pagamento próximo do vencimento'}>❗</span>}
                </li>
              ))}
            </ul>

            <p className="px-1 text-[11px] leading-relaxed text-gray-500">Use o check quando pagar. Vencidos ficam vermelhos; a confirmação fica salva neste navegador durante o mês e remove o alerta.</p>
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setAberto((estadoAtual) => !estadoAtual)}
        aria-expanded={aberto}
        aria-label={aberto ? 'Recolher lembretes de pagamentos' : 'Abrir lembretes de pagamentos'}
        className={`relative flex h-16 items-center gap-3 rounded-2xl px-5 font-black text-white shadow-xl transition hover:-translate-y-0.5 focus:outline-none focus:ring-4 ${temPagamentoAtrasado ? 'bg-red-600 hover:bg-red-700 focus:ring-red-200' : pagamentosComAlerta.length > 0 ? 'bg-amber-500 hover:bg-amber-600 focus:ring-amber-200' : 'bg-[#0a6787] hover:bg-[#08526c] focus:ring-[#a3d8e8]'}`}
      >
        <span className="text-2xl" aria-hidden="true">📅</span>
        <span className="text-sm">Pagamentos</span>
        {pagamentosComAlerta.length > 0 && (
          <span className="absolute -right-2 -top-2 flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-white bg-red-600 px-1 text-sm font-black text-white" aria-label={`${pagamentosComAlerta.length} pagamento${pagamentosComAlerta.length > 1 ? 's' : ''} requer${pagamentosComAlerta.length > 1 ? 'em' : ''} atenção`}>!</span>
        )}
      </button>
    </aside>
  );
}
