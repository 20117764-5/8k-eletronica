"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

type EstadoLeitor = 'validando' | 'pronto' | 'camera' | 'enviando' | 'concluido' | 'invalido' | 'erro';

type BarcodeDetectorLike = {
  detect: (fonte: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
};

type BarcodeDetectorConstructor = new (opcoes?: { formats?: string[] }) => BarcodeDetectorLike;

function Icone({ nome, className = 'h-5 w-5' }: { nome: 'camera' | 'check' | 'alerta' | 'pacote'; className?: string }) {
  const atributos = { className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (nome === 'camera') return <svg {...atributos}><path d="M4 7h3l1.5-2h7L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" /><circle cx="12" cy="13" r="3.5" /></svg>;
  if (nome === 'check') return <svg {...atributos}><circle cx="12" cy="12" r="9" /><path d="m8 12 2.6 2.6L16.5 9" /></svg>;
  if (nome === 'alerta') return <svg {...atributos}><path d="M10.3 4.4 2.7 18a2 2 0 0 0 1.7 3h15.2a2 2 0 0 0 1.7-3L13.7 4.4a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></svg>;
  return <svg {...atributos}><path d="m21 8-9 5-9-5" /><path d="M3 8l9-5 9 5v8l-9 5-9-5Z" /><path d="M12 13v8" /></svg>;
}

function mensagemDoErro(erro: unknown) {
  if (erro && typeof erro === 'object' && 'message' in erro) return String(erro.message);
  return 'Erro desconhecido';
}

function leitorNativoDisponivel() {
  return (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
}

export default function LeitorEtiquetaCelular({ token }: { token: string }) {
  const [estado, setEstado] = useState<EstadoLeitor>('validando');
  const [mensagem, setMensagem] = useState('');
  const [codigoManual, setCodigoManual] = useState('');
  const [codigoLido, setCodigoLido] = useState('');
  const [cameraDisponivel, setCameraDisponivel] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const quadroRef = useRef<number | null>(null);
  const ativoRef = useRef(false);

  const pararCamera = useCallback(() => {
    ativoRef.current = false;
    if (quadroRef.current) window.cancelAnimationFrame(quadroRef.current);
    quadroRef.current = null;
    streamRef.current?.getTracks().forEach((faixa) => faixa.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => () => pararCamera(), [pararCamera]);

  useEffect(() => {
    let ativo = true;
    async function validarSessao() {
      if (!token) {
        if (ativo) {
          setEstado('invalido');
          setMensagem('Este leitor não possui uma sessão válida. Volte ao computador e abra um novo QR Code.');
        }
        return;
      }
      const { data, error } = await supabase
        .from('leituras_etiqueta_celular')
        .select('token, expira_em, codigo_rastreio')
        .eq('token', token)
        .maybeSingle();

      if (!ativo) return;
      if (error) {
        setEstado('erro');
        setMensagem(`Não foi possível abrir o leitor. ${mensagemDoErro(error)}`);
        return;
      }
      if (!data || new Date(data.expira_em).getTime() <= Date.now()) {
        setEstado('invalido');
        setMensagem('Este QR Code expirou. Gere um novo no computador para continuar.');
        return;
      }
      if (data.codigo_rastreio) {
        setCodigoLido(data.codigo_rastreio);
        setEstado('concluido');
        return;
      }
      setCameraDisponivel(Boolean(navigator.mediaDevices?.getUserMedia));
      setEstado('pronto');
    }
    void validarSessao();
    return () => { ativo = false; };
  }, [token]);

  const enviarCodigo = useCallback(async (valor: string) => {
    const codigo = valor.trim().toUpperCase();
    if (!codigo || estado === 'enviando' || estado === 'concluido') return;

    pararCamera();
    setEstado('enviando');
    setMensagem('');
    const { data, error } = await supabase
      .from('leituras_etiqueta_celular')
      .update({ codigo_rastreio: codigo, lido_em: new Date().toISOString() })
      .eq('token', token)
      .gt('expira_em', new Date().toISOString())
      .select('token')
      .maybeSingle();

    if (error || !data) {
      setEstado('erro');
      setMensagem(error ? `Não foi possível enviar a leitura. ${mensagemDoErro(error)}` : 'A sessão expirou. Gere um novo QR Code no computador.');
      return;
    }
    setCodigoLido(codigo);
    setEstado('concluido');
  }, [estado, pararCamera, token]);

  const iniciarCamera = useCallback(async () => {
    if (!cameraDisponivel) {
      setMensagem('A câmera não está disponível neste navegador. Digite o código da etiqueta abaixo.');
      return;
    }
    if (!window.isSecureContext && !['localhost', '127.0.0.1'].includes(window.location.hostname)) {
      setMensagem('Para usar a câmera, abra o leitor em um endereço HTTPS. Você ainda pode digitar o código abaixo.');
      return;
    }

    try {
      setMensagem('');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error('Não foi possível preparar a câmera.');
      video.srcObject = stream;
      await video.play();
      setEstado('camera');

      const Detector = leitorNativoDisponivel();
      if (!Detector) {
        setMensagem('Este navegador abriu a câmera, mas não possui leitura automática de código de barras. Digite o rastreio abaixo.');
        return;
      }

      const detector = new Detector({ formats: ['code_128', 'code_39', 'code_93', 'codabar', 'ean_13', 'ean_8', 'itf', 'upc_a', 'upc_e', 'qr_code', 'data_matrix', 'pdf417'] });
      ativoRef.current = true;
      const procurarCodigo = async () => {
        if (!ativoRef.current || !videoRef.current) return;
        try {
          if (videoRef.current.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            const resultados = await detector.detect(videoRef.current as unknown as CanvasImageSource);
            const encontrado = resultados.find((resultado) => resultado.rawValue?.trim())?.rawValue?.trim();
            if (encontrado) {
              await enviarCodigo(encontrado);
              return;
            }
          }
        } catch {
          // A leitura segue no próximo quadro: movimento e foco são comuns na etiqueta.
        }
        quadroRef.current = window.requestAnimationFrame(() => { void procurarCodigo(); });
      };
      void procurarCodigo();
    } catch (erro) {
      pararCamera();
      setEstado('pronto');
      const nome = erro && typeof erro === 'object' && 'name' in erro ? String(erro.name) : '';
      setMensagem(nome === 'NotAllowedError'
        ? 'Permita o uso da câmera para ler a etiqueta ou digite o código abaixo.'
        : `Não foi possível abrir a câmera. ${mensagemDoErro(erro)}`);
    }
  }, [cameraDisponivel, enviarCodigo, pararCamera]);

  const enviarManual = (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    void enviarCodigo(codigoManual);
  };

  return (
    <main className="min-h-screen bg-[#f0f9ff] p-4 text-[#163944] sm:p-6">
      <div className="mx-auto max-w-md">
        <div className="rounded-3xl bg-[#0a6787] p-6 text-white shadow-lg">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-[#f4c400]"><Icone nome="camera" className="h-6 w-6" /></div>
          <h1 className="mt-5 text-2xl font-black tracking-tight">Ler etiqueta do pacote</h1>
          <p className="mt-2 text-sm leading-6 text-[#d8f3fc]">A leitura será enviada diretamente para o sistema da 8K Eletrônica.</p>
        </div>

        <section className="mt-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#d5e9ef]">
          {estado === 'validando' && <p className="py-8 text-center text-sm font-medium text-[#58727d]">Preparando o leitor…</p>}

          {(estado === 'pronto' || estado === 'camera' || estado === 'enviando') && <>
            <div className="overflow-hidden rounded-2xl bg-[#0a0a0a]">
              <video ref={videoRef} muted playsInline className={`aspect-[4/3] w-full object-cover ${estado === 'camera' ? 'block' : 'hidden'}`} />
              {estado !== 'camera' && <div className="flex aspect-[4/3] flex-col items-center justify-center p-8 text-center text-white"><Icone nome="pacote" className="h-10 w-10 text-[#f4c400]" /><p className="mt-4 text-sm font-bold">Use a câmera traseira para ler o código da etiqueta.</p></div>}
            </div>
            <button type="button" onClick={() => void iniciarCamera()} disabled={estado === 'enviando'} className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0a6787] px-4 text-sm font-black text-white transition-colors hover:bg-[#07516a] disabled:cursor-wait disabled:opacity-70 focus:outline-none focus:ring-4 focus:ring-sky-200"><Icone nome="camera" className="h-5 w-5" />{estado === 'camera' ? 'Câmera em uso — aponte para a etiqueta' : 'Abrir câmera e ler etiqueta'}</button>
            <div className="my-5 flex items-center gap-3 text-xs font-bold uppercase tracking-wide text-[#77939d]"><span className="h-px flex-1 bg-[#d8e8ee]" />ou digite o rastreio<span className="h-px flex-1 bg-[#d8e8ee]" /></div>
            <form onSubmit={enviarManual} className="space-y-3"><label><span className="text-sm font-black text-[#214450]">Código de rastreio</span><input autoCapitalize="characters" autoCorrect="off" value={codigoManual} onChange={(evento) => setCodigoManual(evento.target.value)} placeholder="Digite o código da etiqueta" className="mt-2 h-12 w-full rounded-xl border border-[#cfe4eb] px-3 font-bold uppercase text-[#173a46] outline-none focus:border-[#0a6787] focus:ring-4 focus:ring-sky-100" /></label><button type="submit" disabled={!codigoManual.trim() || estado === 'enviando'} className="h-11 w-full rounded-xl border border-[#0a6787] text-sm font-black text-[#0a6787] transition-colors hover:bg-[#eaf7fb] disabled:cursor-not-allowed disabled:opacity-50">Enviar código ao computador</button></form>
          </>}

          {estado === 'concluido' && <div className="py-6 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Icone nome="check" className="h-8 w-8" /></div><h2 className="mt-4 text-xl font-black text-emerald-700">Etiqueta enviada</h2><p className="mt-2 text-sm leading-6 text-[#58727d]">O código <strong className="break-all text-[#0a6787]">{codigoLido}</strong> já foi colocado no cadastro do pacote no computador. Você pode fechar esta página.</p></div>}

          {(estado === 'invalido' || estado === 'erro') && <div className="py-6 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-700"><Icone nome="alerta" className="h-8 w-8" /></div><h2 className="mt-4 text-xl font-black text-red-700">Leitor indisponível</h2><p className="mt-2 text-sm leading-6 text-[#58727d]">{mensagem}</p></div>}

          {mensagem && estado !== 'invalido' && estado !== 'erro' && <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-800">{mensagem}</p>}
        </section>
      </div>
    </main>
  );
}

