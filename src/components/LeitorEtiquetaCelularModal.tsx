"use client";

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import QRCode from 'qrcode';
import { supabase } from '@/lib/supabase';

type LeitorEtiquetaCelularModalProps = {
  aberto: boolean;
  aoFechar: () => void;
  aoReceberCodigo: (codigo: string) => void;
};

function erroLegivel(erro: unknown) {
  if (erro && typeof erro === 'object' && 'message' in erro) return String(erro.message);
  return 'Erro desconhecido';
}

function IconeQr() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="15" y="3" width="6" height="6" rx="1" /><rect x="3" y="15" width="6" height="6" rx="1" /><path d="M15 15h2v2h-2zM19 15h2v4h-2M15 21h4M11 11v2M13 13h2M11 17h2M13 19h2" /></svg>;
}

export default function LeitorEtiquetaCelularModal({ aberto, aoFechar, aoReceberCodigo }: LeitorEtiquetaCelularModalProps) {
  const [token, setToken] = useState('');
  const [endereco, setEndereco] = useState('');
  const [imagemQr, setImagemQr] = useState('');
  const [estado, setEstado] = useState<'preparando' | 'aguardando' | 'erro'>('preparando');
  const [aviso, setAviso] = useState('');
  const callbackRef = useRef(aoReceberCodigo);

  useEffect(() => {
    callbackRef.current = aoReceberCodigo;
  }, [aoReceberCodigo]);

  useEffect(() => {
    if (!aberto) return;

    const novoToken = crypto.randomUUID();
    const expiraEm = new Date(Date.now() + 10 * 60_000).toISOString();
    let ativo = true;
    let intervalo: number | null = null;

    async function criarSessao() {
      await Promise.resolve();
      if (!ativo) return;
      setImagemQr('');
      setAviso('');
      setEstado('preparando');

      await supabase
        .from('leituras_etiqueta_celular')
        .delete()
        .lt('expira_em', new Date().toISOString());

      const { error } = await supabase
        .from('leituras_etiqueta_celular')
        .insert([{ token: novoToken, expira_em: expiraEm }]);

      if (error) {
        if (!ativo) return;
        setEstado('erro');
        setAviso(`Não foi possível preparar o leitor. Execute novamente o SQL de Pacotes Total Express. Detalhe: ${erroLegivel(error)}`);
        return;
      }

      if (!ativo) return;
      setToken(novoToken);
      setEndereco(window.location.origin);
      setEstado('aguardando');
      intervalo = window.setInterval(async () => {
        const { data, error: erroConsulta } = await supabase
          .from('leituras_etiqueta_celular')
          .select('codigo_rastreio, expira_em')
          .eq('token', novoToken)
          .maybeSingle();

        if (erroConsulta || !data) return;
        if (new Date(data.expira_em).getTime() <= Date.now()) {
          if (ativo) {
            setEstado('erro');
            setAviso('Este QR Code expirou. Feche e abra o leitor novamente para gerar outro.');
          }
          if (intervalo) window.clearInterval(intervalo);
          return;
        }
        if (data.codigo_rastreio && ativo) {
          callbackRef.current(data.codigo_rastreio);
          if (intervalo) window.clearInterval(intervalo);
          await supabase.from('leituras_etiqueta_celular').delete().eq('token', novoToken);
        }
      }, 1200);
    }

    void criarSessao();
    return () => {
      ativo = false;
      if (intervalo) window.clearInterval(intervalo);
      void supabase.from('leituras_etiqueta_celular').delete().eq('token', novoToken);
    };
  }, [aberto]);

  useEffect(() => {
    if (!token || !endereco.trim()) return;
    const base = endereco.trim().replace(/\/$/, '');
    const url = `${base}/pacotes-total-express/leitor?token=${encodeURIComponent(token)}`;
    void QRCode.toDataURL(url, {
      width: 272,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0a0a0a', light: '#ffffff' },
    }).then(setImagemQr).catch((erro: unknown) => {
      setEstado('erro');
      setAviso(`Não foi possível gerar o QR Code. ${erroLegivel(erro)}`);
    });
  }, [endereco, token]);

  if (!aberto) return null;

  const enderecoLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(endereco.trim());
  const linkLeitor = estado === 'aguardando' && token && endereco.trim()
    ? `${endereco.trim().replace(/\/$/, '')}/pacotes-total-express/leitor?token=${encodeURIComponent(token)}`
    : '';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#062c3a]/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="titulo-leitor-celular">
      <div className="w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 bg-[#0a6787] px-6 py-5 text-white">
          <div>
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-[#f4c400]"><IconeQr /></div>
            <h3 id="titulo-leitor-celular" className="text-xl font-black">Ler etiqueta pelo celular</h3>
            <p className="mt-1 text-sm leading-5 text-[#d8f3fc]">Aponte a câmera do celular para este QR Code. Depois, use a câmera do celular para ler a etiqueta.</p>
          </div>
          <button type="button" onClick={aoFechar} aria-label="Fechar leitor pelo celular" className="rounded-lg px-2 py-1 text-2xl leading-none text-white/80 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus:ring-4 focus:ring-white/30">×</button>
        </div>

        <div className="space-y-5 p-6">
          <div className="grid gap-5 sm:grid-cols-[272px,1fr] sm:items-center">
            <div className="flex min-h-[272px] items-center justify-center rounded-2xl border border-[#d5e9ef] bg-[#f8fcfd] p-3">
              {imagemQr ? <Image src={imagemQr} alt="QR Code para abrir o leitor de etiquetas no celular" width={272} height={272} unoptimized /> : <span className="text-sm font-medium text-[#58727d]">Gerando QR Code…</span>}
            </div>
            <ol className="space-y-3 text-sm leading-6 text-[#45636e]">
              <li><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0a6787] text-xs font-black text-white">1</span>Abra a câmera ou o leitor de QR Code no celular.</li>
              <li><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0a6787] text-xs font-black text-white">2</span>Leia este QR Code e permita o uso da câmera.</li>
              <li><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0a6787] text-xs font-black text-white">3</span>Aponte a câmera para o código de barras da etiqueta.</li>
              <li className="font-bold text-[#0a6787]">O rastreio aparecerá aqui automaticamente.</li>
            </ol>
          </div>

          <label className="block">
            <span className="text-sm font-black text-[#214450]">Endereço que o celular deve abrir</span>
            <input value={endereco} onChange={(event) => setEndereco(event.target.value)} placeholder="https://seu-sistema.com.br" className="mt-2 h-11 w-full rounded-xl border border-[#cfe4eb] px-3 text-sm font-medium text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" />
            <span className="mt-2 block text-xs leading-5 text-[#58727d]">Use o endereço público do sistema. Para a câmera funcionar no celular, o endereço precisa ser acessível pelo telefone e, normalmente, usar HTTPS.</span>
          </label>

          {enderecoLocal && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium leading-5 text-amber-800">“localhost” só funciona neste computador. Troque pelo endereço público do sistema ou por um endereço acessível na mesma rede.</p>}
          {estado === 'aguardando' && <p className="rounded-xl bg-[#eaf7fb] px-4 py-3 text-sm font-bold text-[#0a6787]">Aguardando a leitura da etiqueta no celular…</p>}
          {aviso && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium leading-5 text-red-800">{aviso}</p>}
          {linkLeitor && <p className="break-all text-xs text-[#67838d]">Sessão temporária válida por 10 minutos.</p>}
        </div>
      </div>
    </div>
  );
}

