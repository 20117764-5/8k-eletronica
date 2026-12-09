import LeitorEtiquetaCelular from './LeitorEtiquetaCelular';

type LeitorPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

export default async function LeitorEtiquetaPage({ searchParams }: LeitorPageProps) {
  const parametros = await searchParams;
  const token = Array.isArray(parametros.token) ? parametros.token[0] : parametros.token;

  return <LeitorEtiquetaCelular token={token || ''} />;
}

