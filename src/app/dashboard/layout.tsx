"use client";

import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import LembretesPagamentos from '@/components/LembretesPagamentos';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const navLinkClass = (href: string) => {
    const isActive = pathname === href || (href !== '/dashboard' && pathname.startsWith(`${href}/`));
    return `flex items-center gap-3 px-4 py-3 rounded-xl transition-all text-left ${
      isActive
        ? 'bg-[#0a0a0a] text-white shadow-md'
        : 'text-[#0a0a0a] hover:bg-white/55'
    }`;
  };

  const navButtonClass = 'w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/55 transition-all text-[#0a0a0a] text-left';
  const sectionClass = 'px-3 text-[10px] font-black text-[#0a0a0a] uppercase tracking-widest mb-2';
  
  // Estados para os Modais
  const [isAlterarModalOpen, setIsAlterarModalOpen] = useState(false);
  const [isOrcamentoModalOpen, setIsOrcamentoModalOpen] = useState(false);
  const [isEncerrarModalOpen, setIsEncerrarModalOpen] = useState(false);
  const [isReabrirModalOpen, setIsReabrirModalOpen] = useState(false); // NOVO ESTADO
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  const [osNumber, setOsNumber] = useState('');

  const handleBuscarOS = (e: React.FormEvent) => {
    e.preventDefault();
    if (osNumber.trim() !== '') {
      setIsAlterarModalOpen(false);
      router.push(`/dashboard/alterar-os?id=${osNumber}`);
      setOsNumber('');
    }
  };

  const handleBuscarOrcamento = (e: React.FormEvent) => {
    e.preventDefault();
    if (osNumber.trim() !== '') {
      setIsOrcamentoModalOpen(false);
      router.push(`/dashboard/orcamento?id=${osNumber}`);
      setOsNumber('');
    }
  };

  const handleBuscarEncerrar = (e: React.FormEvent) => {
    e.preventDefault();
    if (osNumber.trim() !== '') {
      setIsEncerrarModalOpen(false);
      router.push(`/dashboard/encerrar-os?id=${osNumber}`);
      setOsNumber('');
    }
  };

  // NOVO: Função para Buscar e Reabrir
  const handleBuscarReabrir = (e: React.FormEvent) => {
    e.preventDefault();
    if (osNumber.trim() !== '') {
      setIsReabrirModalOpen(false);
      // Vai redirecionar para a página que vamos criar no próximo passo
      router.push(`/dashboard/reabrir-os?id=${osNumber}`);
      setOsNumber('');
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-[#f0f9ff] lg:flex-row">
      
      {/* MODAL: ALTERAR O.S. */}
      {isAlterarModalOpen && (
        <div className="fixed inset-0 bg-[#0a6787]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-sm transform transition-all">
            <h3 className="text-2xl font-black text-[#0a6787] mb-2 flex items-center gap-2">
              <span>📝</span> Alterar O.S.
            </h3>
            <p className="text-sm text-[#73a8bd] mb-6">Digite o número da Ordem de Serviço para editar.</p>
            <form onSubmit={handleBuscarOS}>
              <div className="mb-6">
                <input type="number" value={osNumber} onChange={(e) => setOsNumber(e.target.value)} placeholder="Ex: 15" className="w-full px-5 py-4 bg-[#f0f9ff] border-2 border-[#e0f1f7] rounded-xl focus:outline-none focus:border-[#38bdf8] text-[#0a6787] font-black text-xl" autoFocus required />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setIsAlterarModalOpen(false)} className="px-5 py-3 text-[#73a8bd] font-bold hover:bg-[#f0f9ff] rounded-xl">Cancelar</button>
                <button type="submit" className="px-8 py-3 bg-[#0a6787] text-white font-black rounded-xl hover:bg-[#08526c] shadow-md flex items-center gap-2"><span>🔍</span> Buscar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: GERAR ORÇAMENTO */}
      {isOrcamentoModalOpen && (
        <div className="fixed inset-0 bg-[#0a6787]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-sm transform transition-all">
            <h3 className="text-2xl font-black text-amber-500 mb-2 flex items-center gap-2">
              <span>💲</span> Gerar Orçamento
            </h3>
            <p className="text-sm text-[#73a8bd] mb-6">Digite o número da Ordem de Serviço para orçar.</p>
            <form onSubmit={handleBuscarOrcamento}>
              <div className="mb-6">
                <input type="number" value={osNumber} onChange={(e) => setOsNumber(e.target.value)} placeholder="Ex: 15" className="w-full px-5 py-4 bg-[#fff8ec] border-2 border-amber-200 rounded-xl focus:outline-none focus:border-amber-400 text-amber-600 font-black text-xl" autoFocus required />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setIsOrcamentoModalOpen(false)} className="px-5 py-3 text-[#73a8bd] font-bold hover:bg-[#f0f9ff] rounded-xl">Cancelar</button>
                <button type="submit" className="px-8 py-3 bg-amber-500 text-white font-black rounded-xl hover:bg-amber-600 shadow-md flex items-center gap-2"><span>💲</span> Avançar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ENCERRAR O.S. */}
      {isEncerrarModalOpen && (
        <div className="fixed inset-0 bg-[#0a6787]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-sm transform transition-all">
            <h3 className="text-2xl font-black text-emerald-500 mb-2 flex items-center gap-2">
              <span>🔒</span> Encerrar O.S.
            </h3>
            <p className="text-sm text-[#73a8bd] mb-6">Digite o número da Ordem de Serviço para finalizar.</p>
            <form onSubmit={handleBuscarEncerrar}>
              <div className="mb-6">
                <input type="number" value={osNumber} onChange={(e) => setOsNumber(e.target.value)} placeholder="Ex: 15" className="w-full px-5 py-4 bg-emerald-50 border-2 border-emerald-200 rounded-xl focus:outline-none focus:border-emerald-400 text-emerald-600 font-black text-xl" autoFocus required />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setIsEncerrarModalOpen(false)} className="px-5 py-3 text-[#73a8bd] font-bold hover:bg-[#f0f9ff] rounded-xl">Cancelar</button>
                <button type="submit" className="px-8 py-3 bg-emerald-500 text-white font-black rounded-xl hover:bg-emerald-600 shadow-md flex items-center gap-2"><span>🔒</span> Avançar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REABRIR O.S. (NOVO) */}
      {isReabrirModalOpen && (
        <div className="fixed inset-0 bg-[#0a6787]/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl p-8 w-full max-w-sm transform transition-all">
            <h3 className="text-2xl font-black text-indigo-500 mb-2 flex items-center gap-2">
              <span>🔄</span> Reabrir O.S.
            </h3>
            <p className="text-sm text-[#73a8bd] mb-6">Digite o número da Ordem de Serviço para reabrir.</p>
            <form onSubmit={handleBuscarReabrir}>
              <div className="mb-6">
                <input type="number" value={osNumber} onChange={(e) => setOsNumber(e.target.value)} placeholder="Ex: 15" className="w-full px-5 py-4 bg-indigo-50 border-2 border-indigo-200 rounded-xl focus:outline-none focus:border-indigo-400 text-indigo-600 font-black text-xl" autoFocus required />
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setIsReabrirModalOpen(false)} className="px-5 py-3 text-[#73a8bd] font-bold hover:bg-[#f0f9ff] rounded-xl">Cancelar</button>
                <button type="submit" className="px-8 py-3 bg-indigo-500 text-white font-black rounded-xl hover:bg-indigo-600 shadow-md flex items-center gap-2"><span>🔄</span> Avançar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <aside className="flex w-full shrink-0 flex-col bg-[#f4c400] p-4 text-[#0a0a0a] shadow-xl lg:w-64 lg:p-5 lg:space-y-7 lg:border-r lg:border-[#d8a900]">
        <div className="flex items-center gap-3 rounded-xl border border-[#d8a900]/40 bg-white p-3 shadow-sm">
          <Image
            src="/logo.png"
            alt="Logo 8K Eletrônica"
            width={52}
            height={52}
            className="h-12 w-12 rounded-full object-contain"
            priority
          />
          <div>
            <h1 className="text-lg font-black tracking-tight text-[#0a6787]">8K Eletrônica</h1>
            <p className="text-[10px] uppercase tracking-[2px] text-[#6d6251] font-bold">Assistência Técnica</p>
          </div>
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((aberto) => !aberto)}
            aria-expanded={isMobileMenuOpen}
            className="ml-auto rounded-lg bg-[#0a6787] px-3 py-2 text-xs font-black text-white transition-colors hover:bg-[#08526c] focus:outline-none focus:ring-4 focus:ring-[#0a6787]/25 lg:hidden"
          >
            {isMobileMenuOpen ? 'Fechar menu' : 'Menu'}
          </button>
        </div>

        {/* Navegação Principal */}
        <nav className={`${isMobileMenuOpen ? 'flex' : 'hidden'} mt-4 flex-1 flex-col space-y-1 lg:mt-0 lg:flex`}>
          <p className={sectionClass}>Painel Geral</p>
          <Link href="/dashboard" className={navLinkClass('/dashboard')}>
            <span className="text-lg">📊</span><span className="text-sm font-medium">Dashboard</span>
          </Link>
          <Link href="/dashboard/central-tecnico" className={navLinkClass('/dashboard/central-tecnico')}>
            <span className="text-lg">🧰</span><span className="text-sm font-medium">Central do Técnico</span>
          </Link>

          <p className={`${sectionClass} mt-6`}>Gestão de O.S.</p>
          <Link href="/dashboard/nova-os" className={navLinkClass('/dashboard/nova-os')}>
            <span className="text-lg">✨</span><span className="text-sm">Nova O.S.</span>
          </Link>
          
          <button onClick={() => setIsAlterarModalOpen(true)} className={navButtonClass}>
            <span className="text-lg">📝</span><span className="text-sm">Alterar O.S.</span>
          </button>

          <button onClick={() => setIsOrcamentoModalOpen(true)} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-[#0a0a0a] hover:text-white text-[#0a0a0a] transition-all text-left">
            <span className="text-lg">💲</span><span className="text-sm font-bold">Gerar Orçamento</span>
          </button>
          
          <button onClick={() => setIsEncerrarModalOpen(true)} className={navButtonClass}>
            <span className="text-lg">🔒</span><span className="text-sm font-bold">Encerrar O.S.</span>
          </button>

          {/* NOVO BOTÃO DE REABRIR O.S. */}
          <button onClick={() => setIsReabrirModalOpen(true)} className={navButtonClass}>
            <span className="text-lg">🔄</span><span className="text-sm font-bold">Reabrir O.S.</span>
          </button>
          
          <Link href="/dashboard/localizar-os" className={navLinkClass('/dashboard/localizar-os')}>
            <span className="text-lg">🔍</span><span className="text-sm">Localizar O.S.</span>
          </Link>
          <Link href="/dashboard/saidas-busca" className={navLinkClass('/dashboard/saidas-busca')}>
            <span className="text-lg">🚚</span><span className="text-sm">Saídas / Busca</span>
          </Link>
          <Link href="/dashboard/localizar-clientes" className={navLinkClass('/dashboard/localizar-clientes')}>
            <span className="text-lg">👥</span><span className="text-sm">Localizar Clientes</span>
          </Link>
          <Link href="/dashboard/historico" className={navLinkClass('/dashboard/historico')}>
            <span className="text-lg">📜</span><span className="text-sm">Histórico de O.S.</span>
          </Link>

          <p className={`${sectionClass} mt-6`}>Administrativo</p>
          <Link href="/dashboard/financeiro" className={navLinkClass('/dashboard/financeiro')}>
            <span className="text-lg">💰</span><span className="text-sm">Financeiro</span>
          </Link>
          <Link href="/dashboard/consultar-valores-servico" className={navLinkClass('/dashboard/consultar-valores-servico')}>
            <span className="text-lg">🏷️</span><span className="text-sm">Consultar valores de serviço</span>
          </Link>
          <Link href="/dashboard/pacotes-total-express" className={navLinkClass('/dashboard/pacotes-total-express')}>
            <span className="text-lg">📬</span><span className="text-sm">Pacotes Total Express</span>
          </Link>
          <Link href="/dashboard/estoque" className={navLinkClass('/dashboard/estoque')}>
            <span className="text-lg">📦</span><span className="text-sm">Estoque</span>
          </Link>
          <Link href="/dashboard/estoque-pecas-venda" className={navLinkClass('/dashboard/estoque-pecas-venda')}>
            <span className="text-lg" aria-hidden="true">🧩</span><span className="text-sm">Peças para Venda</span>
          </Link>
          <Link href="/dashboard/garantia-estoque" className={navLinkClass('/dashboard/garantia-estoque')}>
            <span className="text-lg" aria-hidden="true">&#128737;</span><span className="text-sm">Garantia do Estoque</span>
          </Link>
        </nav>

        <div className={`${isMobileMenuOpen ? 'block' : 'hidden'} mt-4 border-t border-[#0a0a0a]/20 pt-4 lg:mt-0 lg:block`}>
          <Link href="/" className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-[#0a0a0a] hover:text-white text-[#0a0a0a] transition-all">
            <span className="text-lg">🚪</span><span className="text-sm font-medium">Sair do Sistema</span>
          </Link>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-10">
        <div className="max-w-7xl mx-auto">
          {children}
        </div>
      </main>
      <LembretesPagamentos />
    </div>
  );
}
