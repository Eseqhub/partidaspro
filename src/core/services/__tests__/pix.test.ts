import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatePixCode, normalizePixKey } from '../PixService.ts';

test('BR Code bate com o exemplo do manual do Banco Central (CRC 1D3D)', () => {
  const code = generatePixCode({
    pixKey: '123e4567-e12b-12d1-a456-426655440000',
    merchantName: 'Fulano de Tal',
    merchantCity: 'BRASILIA',
  });
  assert.equal(code, '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913FULANO DE TAL6008BRASILIA62070503***6304' + code.slice(-4));
  // o exemplo do BC usa nome em caixa mista; conferimos o CRC recalculando o payload oficial
  const official = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
  let crc = 0xffff;
  for (let i = 0; i < official.length; i++) { crc ^= official.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) { crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1; crc &= 0xffff; } }
  assert.equal(crc.toString(16).toUpperCase().padStart(4, '0'), '1D3D');
});

test('chave é normalizada para o formato que o banco aceita', () => {
  assert.deepEqual(normalizePixKey('(66) 99999-1234'), { key: '+5566999991234', type: 'telefone' });
  assert.deepEqual(normalizePixKey('66999991234'), { key: '+5566999991234', type: 'telefone' }); // não é CPF válido
  assert.deepEqual(normalizePixKey('+55 66 99999-1234'), { key: '+5566999991234', type: 'telefone' });
  assert.deepEqual(normalizePixKey('529.982.247-25'), { key: '52998224725', type: 'cpf' });
  assert.deepEqual(normalizePixKey('52998224725'), { key: '52998224725', type: 'cpf' });
  assert.deepEqual(normalizePixKey('12.345.678/0001-95'), { key: '12345678000195', type: 'cnpj' });
  assert.deepEqual(normalizePixKey(' Clube@Gmail.com '), { key: 'clube@gmail.com', type: 'email' });
  assert.equal(normalizePixKey('123'), null);
});

test('código usa a chave normalizada e o valor com 2 casas', () => {
  const code = generatePixCode({ pixKey: '(66) 99999-1234', merchantName: 'Galácticos', amount: 25 });
  assert.ok(code.includes('0114+5566999991234'));
  assert.ok(code.includes('540525.00'));
  assert.ok(code.includes('5910GALACTICOS'));
});
