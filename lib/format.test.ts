import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarMoeda, formatarData, idade, arredondar2 } from './format';

test('moeda em R$', () => {
  assert.equal(formatarMoeda(1234.5).replace(/\s/g, ' '), 'R$ 1.234,50');
  assert.equal(formatarMoeda(0).replace(/\s/g, ' '), 'R$ 0,00');
});
test('data dd/mm/aaaa sem deslocar o dia por fuso', () => {
  assert.equal(formatarData('2026-03-01'), '01/03/2026');
});
test('idade considera se já fez aniversário', () => {
  assert.equal(idade('1990-12-15', '2026-12-14'), 35);
  assert.equal(idade('1990-12-14', '2026-12-14'), 36);
  assert.equal(idade('2000-02-29', '2026-02-28'), 25);
});
test('arredondar2 arredonda meio para cima', () => {
  assert.equal(arredondar2(0.125), 0.13);
  assert.equal(arredondar2(1.005), 1.01);
});
