import assert from 'node:assert/strict';
import test from 'node:test';
import { calcularPrevisaoColeta } from './coletaTotalExpress';

test('inclui na coleta do mesmo dia até 11:00 em ponto', () => {
  assert.deepEqual(calcularPrevisaoColeta('2026-12-19T11:00:00-03:00'), {
    dataColeta: '2026-12-19',
    coletaNoMesmoDia: true,
  });
});

test('direciona para o dia seguinte após 11:00', () => {
  assert.deepEqual(calcularPrevisaoColeta('2026-12-19T11:00:01-03:00'), {
    dataColeta: '2026-12-20',
    coletaNoMesmoDia: false,
  });
});

