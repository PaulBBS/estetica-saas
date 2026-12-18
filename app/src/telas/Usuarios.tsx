import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { nomeDoPapel, supabase, type Papel } from '../lib/supabase'
import { botaoPrimario, botaoTexto, campo, Campo, Erro } from '../componentes/ui'

type Acesso = {
  id: string
  usuario_id: string
  email: string
  papel: Papel
  ativo: boolean
  ajustes: { desconto_max?: number; ve_agenda_colegas?: boolean }
}
type Convite = { id: string; email: string; papel: Papel; token: string; expira_em: string }

const papeis: Papel[] = ['dono', 'recepcao', 'profissional']

export function linkDoConvite(token: string) {
  return `${window.location.origin}/convite/${token}`
}

/** P2 Usuários e perfis: só o dono abre esta tela. */
export function Usuarios({ clinicaId, nomeClinica, meuId }: { clinicaId: string; nomeClinica: string; meuId: string }) {
  const [acessos, setAcessos] = useState<Acesso[] | null>(null)
  const [convites, setConvites] = useState<Convite[]>([])
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  const carregar = useCallback(async () => {
    const [a, c] = await Promise.all([
      supabase!.rpc('listar_acessos', { p_clinica: clinicaId }),
      supabase!.from('convites').select('id, email, papel, token, expira_em').eq('clinica_id', clinicaId).is('aceito_em', null).order('criado_em', { ascending: false }),
    ])
    setAcessos((a.data ?? []) as Acesso[])
    setConvites((c.data ?? []) as Convite[])
  }, [clinicaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function salvarAcesso(a: Acesso, mudanca: Partial<Acesso>) {
    setErro('')
    setAviso('')
    const novo = { ...a, ...mudanca }
    const ajustes: Acesso['ajustes'] = {}
    if (novo.papel === 'recepcao') ajustes.desconto_max = novo.ajustes.desconto_max ?? 10
    if (novo.papel === 'profissional') ajustes.ve_agenda_colegas = novo.ajustes.ve_agenda_colegas ?? false
    const { error } = await supabase!.from('acessos').update({ papel: novo.papel, ativo: novo.ativo, ajustes }).eq('id', a.id)
    if (error) {
      setErro(error.message.includes('pelo menos um dono') ? 'A clínica precisa de pelo menos um dono ativo.' : 'Não foi possível salvar a alteração.')
    } else {
      setAviso(`Acesso de ${a.email} atualizado.`)
    }
    carregar()
  }

  async function cancelarConvite(id: string) {
    await supabase!.from('convites').delete().eq('id', id)
    carregar()
  }

  if (!acessos) return <p className="text-sm text-suave">Carregando a equipe…</p>

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-2xl font-bold">Usuários e acessos</h2>
        <p className="text-sm text-suave mt-1">Quem entra no sistema da {nomeClinica} e o que cada pessoa pode fazer.</p>
      </div>
      <Erro texto={erro} />
      {aviso && <p role="status" className="text-sm text-sucesso">{aviso}</p>}

      <section className="rounded-2xl bg-white p-6 flex flex-col gap-1">
        <h3 className="font-semibold mb-2">Equipe com acesso</h3>
        {acessos.map((a) => (
          <div key={a.id} className={`flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#eef2f7] py-3 ${a.ativo ? '' : 'opacity-60'}`}>
            <div className="flex-[1_1_220px] min-w-0">
              <div className="text-sm font-medium truncate">{a.email}{a.usuario_id === meuId && <span className="text-suave"> (você)</span>}</div>
              {!a.ativo && <div className="text-xs text-erro">Bloqueado</div>}
            </div>
            <label className="text-sm">
              <span className="sr-only">Papel de {a.email}</span>
              <select className="h-9 rounded-lg border border-linha px-2" value={a.papel} onChange={(e) => salvarAcesso(a, { papel: e.target.value as Papel })}>
                {papeis.map((p) => <option key={p} value={p}>{nomeDoPapel[p]}</option>)}
              </select>
            </label>
            {a.papel === 'recepcao' && (
              <label className="flex items-center gap-2 text-sm">
                Desconto até
                <input type="number" min={0} max={100} className="h-9 w-16 rounded-lg border border-linha px-2"
                  defaultValue={a.ajustes.desconto_max ?? 10}
                  onBlur={(e) => { const v = Number(e.target.value); if (v !== (a.ajustes.desconto_max ?? 10)) salvarAcesso(a, { ajustes: { desconto_max: v } }) }} />%
              </label>
            )}
            {a.papel === 'profissional' && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={a.ajustes.ve_agenda_colegas ?? false}
                  onChange={(e) => salvarAcesso(a, { ajustes: { ve_agenda_colegas: e.target.checked } })} />
                Vê a agenda das colegas (sem detalhes)
              </label>
            )}
            {a.usuario_id !== meuId && (
              <button className={botaoTexto} onClick={() => salvarAcesso(a, { ativo: !a.ativo })}>{a.ativo ? 'Bloquear' : 'Reativar'}</button>
            )}
          </div>
        ))}
      </section>

      <NovoConvite clinicaId={clinicaId} nomeClinica={nomeClinica} aoCriar={carregar} />

      {convites.length > 0 && (
        <section className="rounded-2xl bg-white p-6 flex flex-col gap-1">
          <h3 className="font-semibold mb-2">Convites aguardando resposta</h3>
          {convites.map((c) => {
            const vencido = new Date(c.expira_em) < new Date()
            return (
              <div key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#eef2f7] py-3 text-sm">
                <span className="flex-[1_1_220px] min-w-0 truncate">{c.email} · {nomeDoPapel[c.papel]}</span>
                <span className={vencido ? 'text-erro' : 'text-suave'}>
                  {vencido ? 'Expirado' : `Vale até ${new Date(c.expira_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`}
                </span>
                {!vencido && <AcoesDoLink token={c.token} nomeClinica={nomeClinica} />}
                <button className={botaoTexto} onClick={() => cancelarConvite(c.id)}>Cancelar</button>
              </div>
            )
          })}
        </section>
      )}
    </div>
  )
}

function NovoConvite({ clinicaId, nomeClinica, aoCriar }: { clinicaId: string; nomeClinica: string; aoCriar: () => void }) {
  const [email, setEmail] = useState('')
  const [papel, setPapel] = useState<Papel>('profissional')
  const [erro, setErro] = useState('')
  const [criado, setCriado] = useState<string | null>(null)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    const { data, error } = await supabase!.from('convites').insert({ clinica_id: clinicaId, email, papel }).select('token').single()
    if (error) {
      setErro(error.message.includes('convite_pendente_unico') ? 'Já existe um convite pendente para este e-mail.' : 'Confira o e-mail e tente de novo.')
      return
    }
    setCriado((data as { token: string }).token)
    setEmail('')
    aoCriar()
  }

  return (
    <section className="rounded-2xl bg-white p-6 flex flex-col gap-4">
      <h3 className="font-semibold">Convidar pessoa</h3>
      <form onSubmit={enviar} className="flex flex-wrap items-end gap-3">
        <div className="flex-[1_1_240px]"><Campo rotulo="E-mail da pessoa"><input className={campo} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo></div>
        <Campo rotulo="Papel">
          <select className={campo} value={papel} onChange={(e) => setPapel(e.target.value as Papel)}>
            {papeis.map((p) => <option key={p} value={p}>{nomeDoPapel[p]}</option>)}
          </select>
        </Campo>
        <button className={botaoPrimario}>Criar convite</button>
      </form>
      <Erro texto={erro} />
      {criado && (
        <div className="rounded-xl bg-primaria-clara p-4 flex flex-wrap items-center gap-3 text-sm">
          <span className="flex-1">Convite criado. Envie o link para a pessoa; ele vale por 72 horas.</span>
          <AcoesDoLink token={criado} nomeClinica={nomeClinica} />
        </div>
      )}
    </section>
  )
}

function AcoesDoLink({ token, nomeClinica }: { token: string; nomeClinica: string }) {
  const [copiado, setCopiado] = useState(false)
  const link = linkDoConvite(token)
  const mensagem = encodeURIComponent(`Olá! Você foi convidada para acessar o sistema da ${nomeClinica}. Crie sua senha por este link: ${link}`)
  return (
    <span className="flex gap-4">
      <button className={botaoTexto} onClick={() => navigator.clipboard.writeText(link).then(() => setCopiado(true))}>{copiado ? 'Link copiado' : 'Copiar link'}</button>
      <a className={botaoTexto} href={`https://wa.me/?text=${mensagem}`} target="_blank" rel="noreferrer">Enviar pelo WhatsApp</a>
    </span>
  )
}
