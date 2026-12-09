import type { ReactNode } from 'react'

export const campo =
  'w-full h-11 rounded-xl border border-linha bg-white px-3.5 text-sm outline-none focus:border-primaria focus:ring-2 focus:ring-primaria-clara'
export const botaoPrimario =
  'h-11 rounded-xl bg-primaria px-5 text-sm font-semibold text-white hover:bg-primaria-escura disabled:opacity-50'
export const botaoTexto = 'text-sm font-semibold text-primaria hover:text-primaria-escura'

/** Cartão branco centralizado, usado nas telas de entrada e cadastro inicial. */
export function CartaoCentral({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-[0_10px_40px_rgba(31,42,55,0.08)] space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primaria text-white font-bold flex items-center justify-center">E</div>
          <h1 className="text-xl font-bold">{titulo}</h1>
        </div>
        {children}
      </div>
    </main>
  )
}

export function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{rotulo}</span>
      {children}
    </label>
  )
}

export function Erro({ texto }: { texto: string }) {
  return texto ? <p role="alert" className="text-sm text-erro">{texto}</p> : null
}
