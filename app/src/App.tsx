import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, type Papel } from './lib/supabase'
import { CartaoCentral } from './componentes/ui'
import { Entrar } from './telas/Entrar'
import { CriarClinica } from './telas/CriarClinica'
import { Inicio, type MinhaClinica } from './telas/Inicio'

export default function App() {
  const [sessao, setSessao] = useState<Session | null>(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    if (!supabase) return setCarregando(false)
    supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session)
      setCarregando(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => setSessao(nova))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabase) {
    return (
      <CartaoCentral titulo="Quase lá">
        <p className="text-sm leading-relaxed">
          O app ainda não está ligado a um banco de dados. Copie <code>app/.env.example</code> para{' '}
          <code>app/.env.local</code> e preencha com os dados do projeto de teste do Supabase.
        </p>
      </CartaoCentral>
    )
  }
  if (carregando) return <CartaoCentral titulo="Carregando…"><p className="text-sm text-suave">Um instante.</p></CartaoCentral>
  if (!sessao) return <Entrar />
  return <AreaLogada email={sessao.user.email ?? ''} />
}

function AreaLogada({ email }: { email: string }) {
  const [clinicas, setClinicas] = useState<MinhaClinica[] | null>(null)
  const [cadastrando, setCadastrando] = useState(false)

  const carregar = useCallback(async () => {
    const { data } = await supabase!.from('acessos').select('papel, clinicas(id, nome_fantasia)').eq('ativo', true)
    const lista = (data ?? []).flatMap((linha) => {
      const c = linha.clinicas as unknown as { id: string; nome_fantasia: string } | null
      return c ? [{ id: c.id, nome_fantasia: c.nome_fantasia, papel: linha.papel as Papel }] : []
    })
    setClinicas(lista)
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  if (clinicas === null) return <CartaoCentral titulo="Carregando…"><p className="text-sm text-suave">Buscando suas clínicas.</p></CartaoCentral>
  if (cadastrando || clinicas.length === 0) {
    return (
      <CriarClinica
        aoTerminar={() => { setCadastrando(false); carregar() }}
        aoVoltar={clinicas.length > 0 ? () => setCadastrando(false) : undefined}
      />
    )
  }
  return <Inicio clinicas={clinicas} email={email} aoCadastrar={() => setCadastrando(true)} />
}
