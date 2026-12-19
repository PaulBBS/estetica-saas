import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { supabase, type Papel } from '../lib/supabase'
import { botaoPrimario, botaoTexto, campo, Campo, Erro } from '../componentes/ui'
import { reais } from '../lib/politica'

type Status = 'agendado' | 'confirmado' | 'em_atendimento' | 'realizado' | 'cancelado' | 'faltou'
type Item = {
  id: string; inicio: string; fim: string; fim_ocupacao: string; status: Status; profissional_id: string; sala_id: string
  servico_id: string; servico: string; cliente_id: string; cliente: string | null; preco_centavos: number
  cancelado_tardio: boolean | null; observacoes: string | null
}
type Prof = { id: string; nome_exibicao: string; cor: string; ativa: boolean; usuario_id: string | null }
type Sala = { id: string; nome: string; ativa: boolean }
type Servico = { id: string; nome: string; duracao_minutos: number; preco_centavos: number; ativo: boolean }
type Turno = { dia_semana: number; abre: string; fecha: string }
type Base = {
  fuso: string; grade: number; profs: Prof[]; salas: Sala[]; servicos: Servico[]
  sp: { servico_id: string; profissional_id: string }[]; ss: { servico_id: string; sala_id: string }[]
  turnos: Turno[]; fechados: string[]
}

const nomeStatus: Record<Status, string> = {
  agendado: 'Agendado', confirmado: 'Confirmado', em_atendimento: 'Em atendimento', realizado: 'Realizado', cancelado: 'Cancelado', faltou: 'Faltou',
}
const corStatus: Record<Status, string> = {
  agendado: 'bg-white', confirmado: 'bg-white', em_atendimento: 'bg-[#fff7e0]', realizado: 'bg-[#e7f6ea]', cancelado: 'bg-[#f3f4f6] line-through', faltou: 'bg-[#fdecec]',
}
const ALTURA = 28 // px por casa da grade

const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const hojeNoFuso = (fuso: string) => new Date().toLocaleDateString('sv-SE', { timeZone: fuso })
const somarDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Diferença do fuso da clínica para UTC num dia, como "-03:00". */
function deslocamento(fuso: string, dia: string) {
  const nome = new Intl.DateTimeFormat('en-US', { timeZone: fuso, timeZoneName: 'longOffset' })
    .formatToParts(new Date(`${dia}T12:00:00Z`)).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT-03:00'
  return nome === 'GMT' ? '+00:00' : nome.replace('GMT', '')
}
/** Minutos desde a meia-noite, no fuso da clínica. */
function minutoLocal(iso: string, fuso: string) {
  return minutos(new Date(iso).toLocaleTimeString('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit', hour12: false }))
}
const hora = (iso: string, fuso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit' })

function mensagemErro(e: { message: string; code?: string }) {
  if (e.code === '23P01') return e.message.includes('sala_livre')
    ? 'A sala já está ocupada nesse horário (contando a higienização).'
    : 'A profissional já tem atendimento nesse horário (contando a higienização).'
  if (e.code === '42501') return 'Você não tem permissão para isso.'
  return e.message
}

/** Agenda do dia: colunas por profissional, linhas pela grade da clínica. */
export function Agenda({ clinicaId, papel }: { clinicaId: string; papel: Papel }) {
  const [base, setBase] = useState<Base | null>(null)
  const [dia, setDia] = useState('')
  const [itens, setItens] = useState<Item[] | null>(null)
  const [painel, setPainel] = useState<{ tipo: 'novo'; prof: string; minuto: number } | { tipo: 'ver'; item: Item } | null>(null)
  const [versao, setVersao] = useState(0)
  const marca = papel !== 'profissional'

  useEffect(() => {
    const db = supabase!
    Promise.all([
      db.from('clinicas').select('fuso, grade_minutos').eq('id', clinicaId).single(),
      db.from('profissionais').select('id, nome_exibicao, cor, ativa, usuario_id').eq('clinica_id', clinicaId).order('ordem').order('nome_exibicao'),
      db.from('salas').select('id, nome, ativa').eq('clinica_id', clinicaId).order('nome'),
      db.from('servicos').select('id, nome, duracao_minutos, preco_centavos, ativo').eq('clinica_id', clinicaId).order('nome'),
      db.from('servico_profissionais').select('servico_id, profissional_id').eq('clinica_id', clinicaId),
      db.from('servico_salas').select('servico_id, sala_id').eq('clinica_id', clinicaId),
      db.from('horarios_funcionamento').select('dia_semana, abre, fecha').eq('clinica_id', clinicaId),
      db.from('dias_fechados').select('data').eq('clinica_id', clinicaId),
    ]).then(([c, p, s, v, sp, ss, h, f]) => {
      const fuso = (c.data?.fuso as string) ?? 'America/Sao_Paulo'
      setBase({
        fuso, grade: (c.data?.grade_minutos as number) ?? 15, profs: (p.data ?? []) as Prof[], salas: (s.data ?? []) as Sala[],
        servicos: (v.data ?? []) as Servico[], sp: sp.data ?? [], ss: ss.data ?? [], turnos: (h.data ?? []) as Turno[],
        fechados: (f.data ?? []).map((x: { data: string }) => x.data),
      })
      setDia((d) => d || hojeNoFuso(fuso))
    })
  }, [clinicaId])

  const carregar = useCallback(async () => {
    if (!dia) return
    const { data } = await supabase!.rpc('agenda_do_dia', { p_clinica: clinicaId, p_dia: dia })
    setItens((data ?? []) as Item[])
  }, [clinicaId, dia])

  useEffect(() => {
    carregar()
  }, [carregar, versao])

  const dow = new Date(`${dia}T12:00:00Z`).getUTCDay()
  const turnos = base?.turnos.filter((t) => t.dia_semana === dow) ?? []
  const fechado = !base || !turnos.length || base.fechados.includes(dia)
  const abre = turnos.length ? Math.min(...turnos.map((t) => minutos(t.abre))) : 0
  const fecha = turnos.length ? Math.max(...turnos.map((t) => minutos(t.fecha))) : 0
  const grade = base?.grade ?? 15

  const colunas = useMemo(() => {
    if (!base) return []
    const comServico = base.profs.filter((p) => p.ativa && base.sp.some((v) => v.profissional_id === p.id))
    if (marca) return comServico
    const visiveis = new Set(itens?.map((i) => i.profissional_id))
    return base.profs.filter((p) => visiveis.has(p.id) || (p.usuario_id && comServico.includes(p)))
  }, [base, itens, marca])

  const aberto = (m: number) => turnos.some((t) => minutos(t.abre) <= m && m < minutos(t.fecha))

  if (!base || !dia) return <p className="text-sm text-suave">Carregando a agenda…</p>

  const titulo = new Date(`${dia}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const linhas: number[] = []
  for (let m = abre; m < fecha; m += grade) linhas.push(m)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Agenda</h2>
          <p className="text-sm text-suave mt-1 first-letter:uppercase">{titulo}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="h-10 rounded-xl border border-linha bg-white px-3 text-sm" onClick={() => setDia(somarDias(dia, -1))} aria-label="Dia anterior">←</button>
          <button className="h-10 rounded-xl border border-linha bg-white px-3 text-sm font-medium" onClick={() => setDia(hojeNoFuso(base.fuso))}>Hoje</button>
          <button className="h-10 rounded-xl border border-linha bg-white px-3 text-sm" onClick={() => setDia(somarDias(dia, 1))} aria-label="Próximo dia">→</button>
          <input type="date" className={`${campo} w-auto`} value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} aria-label="Escolher dia" />
        </div>
      </div>

      {painel?.tipo === 'novo' && (
        <NovoAgendamento clinicaId={clinicaId} base={base} dia={dia} prof={painel.prof} minuto={painel.minuto}
          aoFechar={(mudou) => { setPainel(null); if (mudou) setVersao((v) => v + 1) }} />
      )}
      {painel?.tipo === 'ver' && (
        <Detalhe item={painel.item} base={base} marca={marca}
          aoFechar={(mudou) => { setPainel(null); if (mudou) setVersao((v) => v + 1) }} />
      )}

      {fechado ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-suave">
          {base.fechados.includes(dia) ? 'A clínica está fechada neste dia.' : 'A clínica não abre neste dia da semana.'}
        </div>
      ) : !colunas.length ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-suave">
          {marca ? 'Cadastre profissionais e os serviços que elas fazem em "Serviços e equipe" para usar a agenda.' : 'Você não tem atendimentos neste dia.'}
        </div>
      ) : (
        <div className="rounded-2xl bg-white p-3 overflow-x-auto">
          <div className="grid min-w-max" style={{ gridTemplateColumns: `56px repeat(${colunas.length}, minmax(180px, 1fr))` }}>
            <div />
            {colunas.map((p) => (
              <div key={p.id} className="px-2 pb-2 text-sm font-semibold flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.cor }} />{p.nome_exibicao}
              </div>
            ))}
            <div className="relative">
              {linhas.map((m) => (
                <div key={m} style={{ height: ALTURA }} className="text-[11px] text-suave pr-2 text-right -translate-y-1.5">
                  {m % 60 === 0 || grade >= 30 ? hhmm(m) : ''}
                </div>
              ))}
            </div>
            {colunas.map((p) => (
              <div key={p.id} className="relative border-l border-[#eef2f7]" style={{ height: linhas.length * ALTURA }}>
                {linhas.map((m, i) => (
                  <button key={m} disabled={!marca || !aberto(m)} aria-label={`Marcar com ${p.nome_exibicao} às ${hhmm(m)}`}
                    onClick={() => setPainel({ tipo: 'novo', prof: p.id, minuto: m })}
                    className={`absolute left-0 right-0 border-t ${m % 60 === 0 ? 'border-[#e3ecf6]' : 'border-[#f4f7fb]'} ${aberto(m) ? 'hover:bg-primaria-clara/40' : 'bg-[#f7f9fc]'} disabled:cursor-default`}
                    style={{ top: i * ALTURA, height: ALTURA }} />
                ))}
                {itens?.filter((it) => it.profissional_id === p.id).map((it) => {
                  const ini = minutoLocal(it.inicio, base.fuso)
                  const fim = minutoLocal(it.fim, base.fuso)
                  const ocup = minutoLocal(it.fim_ocupacao, base.fuso)
                  const topo = ((ini - abre) / grade) * ALTURA
                  return (
                    <div key={it.id}>
                      {it.status !== 'cancelado' && ocup > fim && (
                        <div className="absolute left-1 right-1 bg-[repeating-linear-gradient(45deg,#eef2f7,#eef2f7_4px,transparent_4px,transparent_8px)] rounded-b-lg"
                          style={{ top: topo + ((fim - ini) / grade) * ALTURA, height: ((ocup - fim) / grade) * ALTURA }} title="Higienização" />
                      )}
                      <button onClick={() => setPainel({ tipo: 'ver', item: it })}
                        className={`absolute left-1 right-1 rounded-lg border-l-4 px-2 py-1 text-left shadow-sm overflow-hidden ${corStatus[it.status]} ${it.status === 'cancelado' ? 'opacity-60' : ''}`}
                        style={{ top: topo, height: Math.max(ALTURA, ((fim - ini) / grade) * ALTURA) - 2, borderColor: p.cor }}>
                        <span className="block text-xs font-semibold truncate">{hora(it.inicio, base.fuso)} {it.cliente ?? 'Cliente'}</span>
                        <span className="block text-[11px] text-suave truncate">{it.servico} · {nomeStatus[it.status]}</span>
                      </button>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
      {marca && !fechado && colunas.length > 0 && <p className="text-xs text-suave">Clique num horário livre para marcar. A faixa listrada é a higienização.</p>}
    </div>
  )
}

function NovoAgendamento({ clinicaId, base, dia, prof, minuto, aoFechar }: {
  clinicaId: string; base: Base; dia: string; prof: string; minuto: number; aoFechar: (mudou: boolean) => void
}) {
  const servicosDaProf = base.servicos.filter((s) => s.ativo && base.sp.some((v) => v.servico_id === s.id && v.profissional_id === prof))
  const [busca, setBusca] = useState('')
  const [opcoes, setOpcoes] = useState<{ id: string; nome: string; nome_social: string | null; whatsapp: string | null }[]>([])
  const [cliente, setCliente] = useState<{ id: string; nome: string } | null>(null)
  const [servico, setServico] = useState(servicosDaProf[0]?.id ?? '')
  const salasDoServico = base.salas.filter((s) => s.ativa && base.ss.some((v) => v.servico_id === servico && v.sala_id === s.id))
  const [sala, setSala] = useState('')
  const [horaInicio, setHoraInicio] = useState(hhmm(minuto))
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const salaEscolhida = salasDoServico.some((s) => s.id === sala) ? sala : (salasDoServico[0]?.id ?? '')

  useEffect(() => {
    if (busca.trim().length < 2) return
    const t = setTimeout(async () => {
      const { data } = await supabase!.rpc('buscar_clientes', { p_clinica: clinicaId, p_termo: busca })
      setOpcoes((data ?? []).slice(0, 8))
    }, 250)
    return () => clearTimeout(t)
  }, [busca, clinicaId])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!cliente) return setErro('Escolha a cliente.')
    if (!servico || !salaEscolhida) return setErro('Escolha o serviço e a sala.')
    setErro('')
    setSalvando(true)
    const { error } = await supabase!.from('agendamentos').insert({
      clinica_id: clinicaId, cliente_id: cliente.id, servico_id: servico, profissional_id: prof, sala_id: salaEscolhida,
      inicio: `${dia}T${horaInicio}:00${deslocamento(base.fuso, dia)}`, observacoes: obs.trim() || null,
    })
    setSalvando(false)
    if (error) return setErro(mensagemErro(error))
    aoFechar(true)
  }

  const s = base.servicos.find((x) => x.id === servico)
  return (
    <form onSubmit={salvar} className="rounded-2xl bg-white p-6 flex flex-col gap-4 border border-primaria-clara">
      <div className="flex items-center justify-between gap-4">
        <h3 className="text-lg font-bold">Novo agendamento com {base.profs.find((p) => p.id === prof)?.nome_exibicao}</h3>
        <button type="button" className={botaoTexto} onClick={() => aoFechar(false)}>Fechar</button>
      </div>
      <Erro texto={erro} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Cliente *">
          {cliente ? (
            <div className="flex items-center justify-between h-11 rounded-xl border border-linha px-3.5 text-sm">
              {cliente.nome}<button type="button" className={botaoTexto} onClick={() => setCliente(null)}>Trocar</button>
            </div>
          ) : (
            <div className="relative">
              <input className={campo} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou telefone" autoFocus />
              {busca.trim().length >= 2 && (
                <ul className="absolute z-10 mt-1 w-full rounded-xl border border-linha bg-white shadow-lg">
                  {opcoes.length === 0 && <li className="px-3 py-2 text-sm text-suave">Nenhuma cliente encontrada. Cadastre em Clientes.</li>}
                  {opcoes.map((o) => (
                    <li key={o.id}>
                      <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-primaria-clara/40"
                        onClick={() => { setCliente({ id: o.id, nome: o.nome_social || o.nome }); setBusca('') }}>
                        {o.nome_social || o.nome}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Campo>
        <Campo rotulo="Serviço *">
          <select className={campo} value={servico} onChange={(e) => setServico(e.target.value)}>
            {servicosDaProf.map((x) => <option key={x.id} value={x.id}>{x.nome} · {x.duracao_minutos} min · {reais(x.preco_centavos)}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Sala *">
          <select className={campo} value={salaEscolhida} onChange={(e) => setSala(e.target.value)}>
            {salasDoServico.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Início *">
          <input type="time" step={base.grade * 60} className={campo} value={horaInicio} onChange={(e) => setHoraInicio(e.target.value)} />
        </Campo>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm font-medium">Observações</span>
          <input className={campo} value={obs} onChange={(e) => setObs(e.target.value)} />
        </label>
      </div>
      {s && <p className="text-xs text-suave">Termina às {hhmm(minutos(horaInicio) + s.duracao_minutos)}. O preço e a política de cancelamento de hoje ficam guardados neste agendamento.</p>}
      <div><button className={botaoPrimario} disabled={salvando}>{salvando ? 'Marcando…' : 'Marcar'}</button></div>
    </form>
  )
}

function Detalhe({ item, base, marca, aoFechar }: { item: Item; base: Base; marca: boolean; aoFechar: (mudou: boolean) => void }) {
  const [erro, setErro] = useState('')
  const [motivo, setMotivo] = useState('')
  const [cancelando, setCancelando] = useState(false)
  const [prazo, setPrazo] = useState<number | null>(null)
  const sala = base.salas.find((s) => s.id === item.sala_id)?.nome
  const prof = base.profs.find((p) => p.id === item.profissional_id)?.nome_exibicao

  useEffect(() => {
    supabase!.from('agendamentos').select('politica').eq('id', item.id).single()
      .then(({ data }) => setPrazo(Number((data?.politica as { cancelamento_prazo_minutos?: number } | undefined)?.cancelamento_prazo_minutos ?? 0)))
  }, [item.id])

  const tardio = prazo !== null && Date.now() > new Date(item.inicio).getTime() - prazo * 60000
  const passou = Date.now() >= new Date(item.inicio).getTime()

  async function mudar(status: Status, m?: string) {
    setErro('')
    const { error } = await supabase!.rpc('mudar_status_agendamento', { p_id: item.id, p_status: status, p_motivo: m ?? null })
    if (error) return setErro(mensagemErro(error))
    aoFechar(true)
  }

  const acoes: [Status, string][] = []
  if (marca && item.status === 'agendado') acoes.push(['confirmado', 'Confirmar'])
  if (['agendado', 'confirmado'].includes(item.status)) acoes.push(['em_atendimento', 'Iniciar atendimento'])
  if (item.status === 'em_atendimento') acoes.push(['realizado', 'Concluir'])
  if (marca && passou && ['agendado', 'confirmado'].includes(item.status)) acoes.push(['faltou', 'Marcar falta'])

  return (
    <div className="rounded-2xl bg-white p-6 flex flex-col gap-4 border border-primaria-clara">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold">{item.cliente ?? 'Cliente'}</h3>
          <p className="text-sm text-suave mt-1">
            {item.servico} · {hora(item.inicio, base.fuso)} às {hora(item.fim, base.fuso)} · {prof} · {sala} · {reais(item.preco_centavos)}
          </p>
          <p className="text-sm mt-1"><span className="font-medium">{nomeStatus[item.status]}</span>
            {item.status === 'cancelado' && item.cancelado_tardio && ' (fora do prazo)'}</p>
          {item.observacoes && <p className="text-sm text-suave mt-1">{item.observacoes}</p>}
        </div>
        <button type="button" className={botaoTexto} onClick={() => aoFechar(false)}>Fechar</button>
      </div>
      <Erro texto={erro} />
      <div className="flex flex-wrap gap-3">
        {acoes.map(([s, nome]) => <button key={s} className={s === 'faltou' ? 'h-11 rounded-xl border border-linha px-4 text-sm' : botaoPrimario} onClick={() => mudar(s)}>{nome}</button>)}
        {marca && ['agendado', 'confirmado'].includes(item.status) && !cancelando && (
          <button className="h-11 rounded-xl border border-linha px-4 text-sm text-erro" onClick={() => setCancelando(true)}>Cancelar</button>
        )}
      </div>
      {cancelando && (
        <div className="flex flex-col gap-3 rounded-xl bg-fundo/50 p-4">
          <p className="text-sm">
            {tardio ? 'Este cancelamento está fora do prazo: valem as regras da política (sinal, taxa ou crédito).' : 'Cancelamento dentro do prazo, sem custo para a cliente.'}
          </p>
          <input className={campo} placeholder="Motivo (opcional)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <div className="flex gap-3">
            <button className="h-11 rounded-xl bg-erro px-4 text-sm font-semibold text-white" onClick={() => mudar('cancelado', motivo)}>Confirmar cancelamento</button>
            <button className={botaoTexto} onClick={() => setCancelando(false)}>Voltar</button>
          </div>
        </div>
      )}
    </div>
  )
}
