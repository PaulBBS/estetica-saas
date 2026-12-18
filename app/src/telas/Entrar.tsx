import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { botaoPrimario, botaoTexto, campo, Campo, CartaoCentral, Erro } from '../componentes/ui'

export function Entrar() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [criando, setCriando] = useState(false)
  const [aviso, setAviso] = useState('')

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    if (criando) {
      const { data, error } = await supabase!.auth.signUp({ email, password: senha, options: { emailRedirectTo: window.location.origin } })
      if (error) setErro('Não foi possível criar a conta. A senha precisa ter pelo menos 8 caracteres.')
      else if (!data.session) setAviso(`Enviamos um e-mail de confirmação para ${email}. Confirme e depois entre aqui.`)
    } else {
      const { error } = await supabase!.auth.signInWithPassword({ email, password: senha })
      if (error) setErro('E-mail ou senha incorretos.')
    }
    setEnviando(false)
  }

  return (
    <CartaoCentral titulo={criando ? 'Criar conta' : 'Entrar'}>
      <form onSubmit={enviar} className="space-y-4">
        <Campo rotulo="E-mail">
          <input className={campo} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Campo>
        <Campo rotulo="Senha">
          <input className={campo} type="password" autoComplete={criando ? 'new-password' : 'current-password'} minLength={criando ? 8 : undefined} required value={senha} onChange={(e) => setSenha(e.target.value)} />
        </Campo>
        <Erro texto={erro} />
        {aviso && <p role="status" className="text-sm text-sucesso">{aviso}</p>}
        <button className={`${botaoPrimario} w-full`} disabled={enviando}>{enviando ? 'Aguarde…' : criando ? 'Criar conta' : 'Entrar'}</button>
        <button type="button" className={`${botaoTexto} w-full`} onClick={() => { setCriando(!criando); setErro(''); setAviso('') }}>
          {criando ? 'Já tenho conta' : 'Sou dono e quero cadastrar minha clínica'}
        </button>
      </form>
    </CartaoCentral>
  )
}
