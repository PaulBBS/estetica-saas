import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { nomeDoPapel, supabase, type Papel } from '../lib/supabase'
import { botaoPrimario, botaoTexto, campo, Campo, CartaoCentral, Erro } from '../componentes/ui'

type Info = { clinica: string; papel: Papel; email: string; situacao: 'valido' | 'expirado' | 'aceito' }

/** Página aberta pelo link do convite: mostra para qual clínica é, cria a conta ou entra, e aceita. */
export function Convite({ token, sessao, aoTerminar }: { token: string; sessao: Session | null; aoTerminar: () => void }) {
  const [info, setInfo] = useState<Info | null | undefined>(undefined)
  const [senha, setSenha] = useState('')
  const [jaTenhoConta, setJaTenhoConta] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    supabase!.rpc('ver_convite', { p_token: token }).then(({ data }) => setInfo(((data as Info[]) ?? [])[0] ?? null))
  }, [token])

  if (info === undefined) return <CartaoCentral titulo="Convite"><p className="text-sm text-suave">Carregando…</p></CartaoCentral>
  if (info === null) return <CartaoCentral titulo="Convite não encontrado"><p className="text-sm">Confira o link com quem enviou.</p></CartaoCentral>
  if (info.situacao !== 'valido') {
    return (
      <CartaoCentral titulo={info.situacao === 'aceito' ? 'Convite já usado' : 'Convite expirado'}>
        <p className="text-sm">{info.situacao === 'aceito' ? 'Este convite já foi aceito. Entre com seu e-mail e senha.' : 'Peça um novo convite ao dono da clínica.'}</p>
        <button className={`${botaoPrimario} w-full`} onClick={aoTerminar}>Ir para a entrada</button>
      </CartaoCentral>
    )
  }

  async function aceitar() {
    setEnviando(true)
    setErro('')
    const { error } = await supabase!.rpc('aceitar_convite', { p_token: token })
    setEnviando(false)
    if (error) return setErro(error.message)
    aoTerminar()
  }

  async function entrarOuCriar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    const r = jaTenhoConta
      ? await supabase!.auth.signInWithPassword({ email: info!.email, password: senha })
      : await supabase!.auth.signUp({ email: info!.email, password: senha, options: { emailRedirectTo: window.location.href } })
    setEnviando(false)
    if (r.error) return setErro(jaTenhoConta ? 'Senha incorreta.' : 'Não foi possível criar a conta. A senha precisa ter pelo menos 8 caracteres.')
    if (!r.data.session) setAviso(`Enviamos um e-mail de confirmação para ${info!.email}. Confirme e volte a este link.`)
  }

  const meuEmail = sessao?.user.email?.toLowerCase()

  return (
    <CartaoCentral titulo="Você foi convidada">
      <p className="text-sm leading-relaxed">
        Acesso à <strong>{info.clinica}</strong> como <strong>{nomeDoPapel[info.papel]}</strong>, para o e-mail <strong>{info.email}</strong>.
      </p>
      <Erro texto={erro} />
      {aviso && <p role="status" className="text-sm text-sucesso">{aviso}</p>}
      {sessao && meuEmail === info.email && (
        <button className={`${botaoPrimario} w-full`} disabled={enviando} onClick={aceitar}>{enviando ? 'Aceitando…' : 'Aceitar convite'}</button>
      )}
      {sessao && meuEmail !== info.email && (
        <>
          <p className="text-sm text-erro">Você está conectada como {sessao.user.email}. O convite é para {info.email}.</p>
          <button className={`${botaoTexto} w-full`} onClick={() => supabase!.auth.signOut()}>Sair e entrar com o e-mail do convite</button>
        </>
      )}
      {!sessao && !aviso && (
        <form onSubmit={entrarOuCriar} className="space-y-4">
          <Campo rotulo={jaTenhoConta ? 'Sua senha' : 'Crie uma senha (mínimo 8 caracteres)'}>
            <input className={campo} type="password" minLength={8} required autoComplete={jaTenhoConta ? 'current-password' : 'new-password'} value={senha} onChange={(e) => setSenha(e.target.value)} />
          </Campo>
          <button className={`${botaoPrimario} w-full`} disabled={enviando}>{jaTenhoConta ? 'Entrar' : 'Criar conta'}</button>
          <button type="button" className={`${botaoTexto} w-full`} onClick={() => setJaTenhoConta(!jaTenhoConta)}>
            {jaTenhoConta ? 'Ainda não tenho conta' : 'Já tenho conta com este e-mail'}
          </button>
        </form>
      )}
    </CartaoCentral>
  )
}
