// Receipt codes are made on the phone, so a person has theirs even when offline.
// No 0/O/1/I/L, so it is easy to read out and copy by hand. 31^8 is about 850 billion codes.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

export function newReceipt(): string {
  let out = ''
  while (out.length < 8) {
    const [b] = crypto.getRandomValues(new Uint8Array(1))
    if (b < 248) out += ALPHABET[b % 31] // 248 = 31 × 8: no modulo bias
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`
}

export const normaliseReceipt = (s: string) => {
  const c = s.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return /^[2-9A-HJKMNP-Z]{8}$/.test(c) ? `${c.slice(0, 4)}-${c.slice(4)}` : null
}
