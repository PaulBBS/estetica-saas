import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { nomeDoPapel, soDigitos, supabase, type Papel } from './lib/supabase'

type MinhaClinica = { id: string; nome_fantasia: string; papel: Papel }

export default function App() {
  const [sessao, setSessao] = useState<Session | null>(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    if (!supabase) {
      setCarregando(false)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session)
      setCarregando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => setSessao(nova))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabase) return <SemConfiguracao />
  if (carregando) return <Moldura><p>Carregando…</p></Moldura>
  if (!sessao) return <Entrar />
  return <MinhasClinicas email={sessao.user.email ?? ''} />
}

function Moldura({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-stone-200 p-8 space-y-5">
        {children}
      </div>
    </main>
  )
}

function Titulo({ children }: { children: ReactNode }) {
  return <h1 className="text-2xl font-bold text-marca">{children}</h1>
}

const campo = 'w-full rounded-lg border border-stone-300 px-3 py-2 focus:outline-2 focus:outline-destaque'
const botao = 'w-full rounded-lg bg-marca text-white font-semibold py-2.5 disabled:opacity-50'

function SemConfiguracao() {
  return (
    <Moldura>
      <Titulo>Quase lá</Titulo>
      <p>
        O app ainda não está ligado a um banco de dados. Copie <code>app/.env.example</code> para{' '}
        <code>app/.env.local</code> e preencha com os dados do projeto de teste do Supabase.
      </p>
    </Moldura>
  )
}

function Entrar() {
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
    <Moldura>
      <Titulo>Entrar</Titulo>
      <form onSubmit={enviar} className="space-y-4">
        <label className="block space-y-1">
          <span className="text-sm font-medium">E-mail</span>
          <input className={campo} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">Senha</span>
          <input className={campo} type="password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
        </label>
        {erro && <p className="text-sm text-red-700">{erro}</p>}
        <button className={botao} disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </Moldura>
  )
}

function MinhasClinicas({ email }: { email: string }) {
  const [clinicas, setClinicas] = useState<MinhaClinica[] | null>(null)
  const [criando, setCriando] = useState(false)

  async function carregar() {
    const { data } = await supabase!
      .from('acessos')
      .select('papel, clinicas(id, nome_fantasia)')
      .eq('ativo', true)
    const lista = (data ?? []).flatMap((linha) => {
      const c = linha.clinicas as unknown as { id: string; nome_fantasia: string } | null
      return c ? [{ id: c.id, nome_fantasia: c.nome_fantasia, papel: linha.papel as Papel }] : []
    })
    setClinicas(lista)
  }

  useEffect(() => {
    carregar()
  }, [])

  if (criando) return <CriarClinica aoTerminar={() => { setCriando(false); carregar() }} />

  return (
    <Moldura>
      <Titulo>Suas clínicas</Titulo>
      <p className="text-sm text-stone-500">{email}</p>
      {clinicas === null && <p>Carregando…</p>}
      {clinicas?.length === 0 && <p>Você ainda não tem acesso a nenhuma clínica.</p>}
      <ul className="space-y-2">
        {clinicas?.map((c) => (
          <li key={c.id} className="rounded-lg border border-stone-200 px-4 py-3 flex justify-between">
            <span className="font-medium">{c.nome_fantasia}</span>
            <span className="text-sm text-destaque">{nomeDoPapel[c.papel]}</span>
          </li>
        ))}
      </ul>
      <button className={botao} onClick={() => setCriando(true)}>Cadastrar nova clínica</button>
      <button className="w-full text-sm underline" onClick={() => supabase!.auth.signOut()}>Sair</button>
    </Moldura>
  )
}

function CriarClinica({ aoTerminar }: { aoTerminar: () => void }) {
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<'cnpj' | 'cpf'>('cnpj')
  const [documento, setDocumento] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    setErro('')
    const { error } = await supabase!.rpc('criar_clinica', {
      p_nome_fantasia: nome,
      p_tipo_documento: tipo,
      p_documento: soDigitos(documento),
      p_whatsapp: soDigitos(whatsapp),
    })
    setEnviando(false)
    if (!error) return aoTerminar()
    if (error.message.includes('documento_valido')) setErro(`${tipo.toUpperCase()} inválido. Confira os números.`)
    else if (error.message.includes('duplicate')) setErro('Já existe uma clínica com este documento. Fale com o suporte.')
    else setErro('Não foi possível cadastrar. Confira os dados e tente de novo.')
  }

  return (
    <Moldura>
      <Titulo>Nova clínica</Titulo>
      <form onSubmit={enviar} className="space-y-4">
        <label className="block space-y-1">
          <span className="text-sm font-medium">Nome da clínica</span>
          <input className={campo} required value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <fieldset className="flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={tipo === 'cnpj'} onChange={() => setTipo('cnpj')} /> CNPJ
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={tipo === 'cpf'} onChange={() => setTipo('cpf')} /> CPF (autônoma)
          </label>
        </fieldset>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{tipo.toUpperCase()}</span>
          <input className={campo} required inputMode="numeric" value={documento} onChange={(e) => setDocumento(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">WhatsApp da clínica</span>
          <input className={campo} required inputMode="tel" placeholder="(99) 99999-9999" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
        </label>
        {erro && <p className="text-sm text-red-700">{erro}</p>}
        <button className={botao} disabled={enviando}>{enviando ? 'Salvando…' : 'Cadastrar'}</button>
        <button type="button" className="w-full text-sm underline" onClick={aoTerminar}>Voltar</button>
      </form>
    </Moldura>
  )
}
