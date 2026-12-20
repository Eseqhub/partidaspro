/**
 * Gerador de PIX "copia e cola" (BR Code / EMV).
 * Implementação pura — segue a especificação do Banco Central.
 */

function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${id}${len}${value}`;
}

// CRC16-CCITT (polinômio 0x1021, inicial 0xFFFF) — exigido pelo padrão PIX
function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// Remove acentos e caracteres inválidos (nome/cidade só ASCII)
function sanitize(text: string, max: number): string {
  return text
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .toUpperCase()
    .substring(0, max)
    .trim() || 'PELADA';
}

export type PixKeyType = 'email' | 'cpf' | 'cnpj' | 'telefone' | 'aleatoria';

function validCpf(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (n: number) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Number(d[i]) * (n + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

/**
 * Deixa a chave Pix no formato que o banco aceita:
 * telefone com +55, CPF/CNPJ só dígitos, e-mail minúsculo, chave aleatória como está.
 */
export function normalizePixKey(raw: string): { key: string; type: PixKeyType } | null {
  const k = (raw ?? '').trim();
  if (!k) return null;
  if (k.includes('@')) return /^\S+@\S+\.\S+$/.test(k) ? { key: k.toLowerCase(), type: 'email' } : null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)) return { key: k.toLowerCase(), type: 'aleatoria' };
  const d = k.replace(/\D/g, '');
  if (k.startsWith('+')) return d.length >= 12 && d.length <= 13 ? { key: '+' + d, type: 'telefone' } : null;
  if (d.length === 14) return { key: d, type: 'cnpj' };
  if (d.length === 11) {
    const looksCpf = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(k);
    const looksPhone = /[()\s]/.test(k);
    if (looksCpf || (validCpf(d) && !looksPhone)) return { key: d, type: 'cpf' };
    return { key: '+55' + d, type: 'telefone' };
  }
  if (d.length === 10) return { key: '+55' + d, type: 'telefone' };
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return { key: '+' + d, type: 'telefone' };
  return null;
}

export const PIX_KEY_LABEL: Record<PixKeyType, string> = {
  email: 'E-mail', cpf: 'CPF', cnpj: 'CNPJ', telefone: 'Telefone', aleatoria: 'Chave aleatória',
};

export interface PixParams {
  pixKey:       string;          // CPF, CNPJ, e-mail, telefone ou chave aleatória
  merchantName: string;          // nome do recebedor
  merchantCity?: string;         // cidade
  amount?:      number;          // valor (opcional)
  description?: string;          // descrição/identificador
  txid?:        string;          // identificador da transação
}

/**
 * Gera a string PIX copia-e-cola.
 */
export function generatePixCode({
  pixKey, merchantName, merchantCity = 'BRASIL', amount, description, txid = '***',
}: PixParams): string {
  // Merchant Account Information (GUI + chave + descrição)
  const key = normalizePixKey(pixKey)?.key ?? pixKey.trim();
  let mai = tlv('00', 'br.gov.bcb.pix') + tlv('01', key);
  if (description) {
    const desc = sanitize(description, 40);
    if (desc) mai += tlv('02', desc);
  }

  const fields: string[] = [
    tlv('00', '01'),                       // Payload Format Indicator
    tlv('26', mai),                        // Merchant Account Information
    tlv('52', '0000'),                     // Merchant Category Code
    tlv('53', '986'),                      // Moeda — BRL
  ];

  if (amount && amount > 0) {
    fields.push(tlv('54', amount.toFixed(2))); // Valor
  }

  fields.push(tlv('58', 'BR'));                          // País
  fields.push(tlv('59', sanitize(merchantName, 25)));   // Nome do recebedor
  fields.push(tlv('60', sanitize(merchantCity, 15)));   // Cidade
  const tx = txid === '***' ? '***' : (txid.replace(/[^A-Za-z0-9]/g, '').substring(0, 25) || '***');
  fields.push(tlv('62', tlv('05', tx))); // TXID

  const partial = fields.join('') + '6304'; // CRC placeholder ID+len
  return partial + crc16(partial);
}
