import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { botaoPrimario, campo, Campo, CartaoCentral, Erro } from '../componentes/ui'

export function Entrar() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    const { error } = await supabase!.auth.signInWithPassword({ email, password: senha })
    if (error) setErro('E-mail ou senha incorretos.')
    setEnviando(false)
  }

  return (
    <CartaoCentral titulo="Entrar">
      <form onSubmit={enviar} className="space-y-4">
        <Campo rotulo="E-mail">
          <input className={campo} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Campo>
        <Campo rotulo="Senha">
          <input className={campo} type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
        </Campo>
        <Erro texto={erro} />
        <button className={`${botaoPrimario} w-full`} disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </CartaoCentral>
  )
}
