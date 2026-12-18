import { soDigitos } from './supabase'

/** (99) 99999-9999 a partir dos dígitos. */
export function formatarTelefone(t: string | null) {
  const d = soDigitos(t ?? '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return d
}

/** Idade em anos completos a partir de aaaa-mm-dd. */
export function idade(nascimento: string | null, hoje = new Date()) {
  if (!nascimento) return null
  const [a, m, d] = nascimento.split('-').map(Number)
  let anos = hoje.getFullYear() - a
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) anos--
  return anos
}
