const FUSO_HORARIO = 'America/Sao_Paulo';
const MINUTO_LIMITE_COLETA = 11 * 60;

type PartesDaData = {
  ano: number;
  mes: number;
  dia: number;
  hora: number;
  minuto: number;
  segundo: number;
};

export type PrevisaoColeta = {
  dataColeta: string;
  coletaNoMesmoDia: boolean;
};

function partesEmSaoPaulo(valor: string | Date): PartesDaData | null {
  const data = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(data.getTime())) return null;

  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: FUSO_HORARIO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(data);

  const valorDaParte = (tipo: Intl.DateTimeFormatPartTypes) => Number(partes.find((parte) => parte.type === tipo)?.value || 0);
  return {
    ano: valorDaParte('year'),
    mes: valorDaParte('month'),
    dia: valorDaParte('day'),
    hora: valorDaParte('hour'),
    minuto: valorDaParte('minute'),
    segundo: valorDaParte('second'),
  };
}

function somarDias(ano: number, mes: number, dia: number, quantidade: number) {
  return new Date(Date.UTC(ano, mes - 1, dia + quantidade)).toISOString().slice(0, 10);
}

/**
 * Regra do ponto Total Express: até 11:00 em ponto a coleta ainda ocorre
 * naquele dia; após 11:00, o pacote entra na coleta do dia seguinte.
 */
export function calcularPrevisaoColeta(valor: string | Date): PrevisaoColeta | null {
  const partes = partesEmSaoPaulo(valor);
  if (!partes) return null;

  const segundosDoDia = (partes.hora * 60 * 60) + (partes.minuto * 60) + partes.segundo;
  const coletaNoMesmoDia = segundosDoDia <= MINUTO_LIMITE_COLETA * 60;
  return {
    dataColeta: somarDias(partes.ano, partes.mes, partes.dia, coletaNoMesmoDia ? 0 : 1),
    coletaNoMesmoDia,
  };
}

