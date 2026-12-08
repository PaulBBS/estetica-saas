import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Cliente do Supabase, ou null enquanto o projeto não estiver configurado em .env.local. */
export const supabase: SupabaseClient | null = url && chave ? createClient(url, chave) : null

export type Papel = 'dono' | 'recepcao' | 'profissional'

export const nomeDoPapel: Record<Papel, string> = {
  dono: 'Dono',
  recepcao: 'Recepção',
  profissional: 'Profissional',
}

export function soDigitos(texto: string): string {
  return texto.replace(/\D/g, '')
}
