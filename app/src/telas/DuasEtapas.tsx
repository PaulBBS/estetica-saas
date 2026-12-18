import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { botaoPrimario, botaoTexto, campo, Campo, CartaoCentral, Erro } from '../componentes/ui'

type Etapa = { tipo: 'carregando' } | { tipo: 'cadastrar'; fatorId: string; qr: string; segredo: string } | { tipo: 'confirmar'; fatorId: string }

/**
 * Verificação em duas etapas, obrigatória para quem é dono (decisão de 08/12).
 * Usa um aplicativo autenticador (Google Authenticator, Authy, 1Password…).
 */
export function DuasEtapas({ aoConcluir }: { aoConcluir: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>({ tipo: 'carregando' })
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase!.auth.mfa.listFactors()
      const verificado = data?.totp.find((f) => f.status === 'verified')
      if (verificado) return setEtapa({ tipo: 'confirmar', fatorId: verificado.id })
      const novo = await supabase!.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Aplicativo autenticador' })
      if (novo.error || !novo.data) return setErro('Não foi possível iniciar a verificação em duas etapas. Tente de novo.')
      setEtapa({ tipo: 'cadastrar', fatorId: novo.data.id, qr: novo.data.totp.qr_code, segredo: novo.data.totp.secret })
    })()
  }, [])

  async function verificar(e: FormEvent) {
    e.preventDefault()
    if (etapa.tipo === 'carregando') return
    setErro('')
    const { error } = await supabase!.auth.mfa.challengeAndVerify({ factorId: etapa.fatorId, code: codigo.replace(/\s/g, '') })
    if (error) return setErro('Código incorreto ou vencido. Use o código que aparece agora no aplicativo.')
    aoConcluir()
  }

  return (
    <CartaoCentral titulo="Verificação em duas etapas">
      {etapa.tipo === 'carregando' && !erro && <p className="text-sm text-suave">Preparando…</p>}
      {etapa.tipo === 'cadastrar' && (
        <div className="space-y-3 text-sm">
          <p>Como dono, você vê o dinheiro e os dados de saúde das clientes. Por isso o acesso pede um segundo passo, feito uma única vez neste aparelho:</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Abra um aplicativo autenticador no celular (Google Authenticator, Authy ou outro).</li>
            <li>Leia o código abaixo com ele.</li>
            <li>Digite os 6 números que o aplicativo mostrar.</li>
          </ol>
          <img src={etapa.qr} alt="Código QR para o aplicativo autenticador" className="mx-auto h-44 w-44" />
          <p className="text-xs text-suave break-all">Sem câmera? Digite esta chave no aplicativo: {etapa.segredo}</p>
        </div>
      )}
      {etapa.tipo === 'confirmar' && <p className="text-sm">Digite o código de 6 números que aparece no seu aplicativo autenticador.</p>}
      {etapa.tipo !== 'carregando' && (
        <form onSubmit={verificar} className="space-y-4">
          <Campo rotulo="Código">
            <input className={campo} inputMode="numeric" autoComplete="one-time-code" maxLength={7} required value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </Campo>
          <button className={`${botaoPrimario} w-full`}>Confirmar</button>
        </form>
      )}
      <Erro texto={erro} />
      <button className={`${botaoTexto} w-full`} onClick={() => supabase!.auth.signOut()}>Sair</button>
    </CartaoCentral>
  )
}
