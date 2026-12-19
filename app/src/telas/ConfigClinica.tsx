import { useEffect, useState, type ReactNode } from 'react'
import { soDigitos, supabase, type Papel } from '../lib/supabase'
import { resumoPolitica } from '../lib/politica'
import { botaoPrimario, botaoTexto, campo, Campo, Erro } from '../componentes/ui'

type Clinica = {
  id: string
  nome_fantasia: string
  razao_social: string | null
  tipo_documento: 'cnpj' | 'cpf'
  documento: string
  inscricao_municipal: string | null
  whatsapp: string
  telefone: string | null
  email: string | null
  instagram: string | null
  site: string | null
  cep: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cidade: string | null
  uf: string | null
  codigo_ibge: string | null
  grade_minutos: number
  higienizacao_minutos: number
  online_ativo: boolean
  online_antecedencia_min_horas: number
  online_antecedencia_max_dias: number
  sinal_percentual: number
  sinal_prazo_minutos: number
  politica_cancelamento: string | null
  profissional_ve_contato: boolean
  exige_cpf_cliente: boolean
  paga_no_atendimento: boolean
  vende_pacote: boolean
  cancelamento_prazo_minutos: number
  cancelamento_tardio_sinal: 'perde' | 'credito' | 'devolve'
  falta_perde_sinal: boolean
  falta_desconta_pacote: boolean
  falta_taxa_tipo: 'fixa' | 'percentual' | null
  falta_taxa_centavos: number | null
  falta_taxa_percentual: number | null
  estorno_cartao_desconta_taxa: boolean
  segmento: 'estetica' | 'saude' | 'ambos'
}

type Turno = { dia_semana: number; turno: number; abre: string; fecha: string }
type DiaFechado = { id: string; data: string; motivo: string | null }

const abas = ['Dados e contato', 'Endereço', 'Funcionamento', 'Pagamento e cancelamento', 'Agendamento online', 'Privacidade'] as const
type Aba = (typeof abas)[number]
const dias = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

/** P1 Clínica: só o dono edita; recepção e profissional veem sem alterar. */
export function ConfigClinica({ clinicaId, papel }: { clinicaId: string; papel: Papel }) {
  const podeEditar = papel === 'dono'
  const [aba, setAba] = useState<Aba>('Dados e contato')
  const [c, setC] = useState<Clinica | null>(null)
  const [turnos, setTurnos] = useState<Turno[]>([])
  const [turnosSalvos, setTurnosSalvos] = useState('[]')
  const [fechados, setFechados] = useState<DiaFechado[]>([])
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    const db = supabase!
    Promise.all([
      db.from('clinicas').select('*').eq('id', clinicaId).single(),
      db.from('horarios_funcionamento').select('dia_semana, turno, abre, fecha').eq('clinica_id', clinicaId).order('dia_semana').order('turno'),
      db.from('dias_fechados').select('id, data, motivo').eq('clinica_id', clinicaId).order('data'),
    ]).then(([cl, hr, df]) => {
      setC(cl.data as Clinica)
      const lidos = ((hr.data ?? []) as Turno[]).map((t) => ({ ...t, abre: t.abre.slice(0, 5), fecha: t.fecha.slice(0, 5) }))
      setTurnos(lidos)
      setTurnosSalvos(JSON.stringify(lidos))
      setFechados((df.data ?? []) as DiaFechado[])
    })
  }, [clinicaId])

  if (!c) return <p className="text-sm text-suave">Carregando os dados da clínica…</p>

  const mudar = <K extends keyof Clinica>(chave: K, valor: Clinica[K]) => setC((atual) => (atual ? { ...atual, [chave]: valor } : atual))
  const texto = (chave: keyof Clinica) => ({
    className: campo,
    disabled: !podeEditar,
    value: (c[chave] as string | null) ?? '',
    onChange: (e: { target: { value: string } }) => mudar(chave, (e.target.value || null) as never),
  })

  async function buscarCep() {
    const cep = soDigitos(c!.cep ?? '')
    if (cep.length !== 8) return
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`).then((x) => x.json())
      if (r.erro) return setErro('CEP não encontrado.')
      setC({ ...c!, cep, logradouro: r.logradouro || c!.logradouro, bairro: r.bairro || c!.bairro, cidade: r.localidade, uf: r.uf, codigo_ibge: r.ibge })
      setErro('')
    } catch {
      setErro('Não foi possível consultar o CEP agora. Preencha o endereço à mão.')
    }
  }

  async function salvar() {
    setSalvando(true)
    setErro('')
    setAviso('')
    // Só os campos editáveis desta tela vão para o banco (o documento não muda depois do cadastro).
    const editaveis = (({ nome_fantasia, razao_social, inscricao_municipal, whatsapp, telefone, email, instagram, site, cep, logradouro, numero,
      complemento, bairro, cidade, uf, codigo_ibge, grade_minutos, higienizacao_minutos, online_ativo, online_antecedencia_min_horas,
      online_antecedencia_max_dias, sinal_percentual, sinal_prazo_minutos, politica_cancelamento, profissional_ve_contato, exige_cpf_cliente, paga_no_atendimento, vende_pacote,
      cancelamento_prazo_minutos, cancelamento_tardio_sinal, falta_perde_sinal, falta_desconta_pacote, falta_taxa_tipo,
      falta_taxa_centavos, falta_taxa_percentual, estorno_cartao_desconta_taxa, segmento }) => ({
      nome_fantasia, razao_social, inscricao_municipal, whatsapp: soDigitos(whatsapp), telefone, email, instagram, site,
      cep: cep ? soDigitos(cep) : null, logradouro, numero, complemento, bairro, cidade, uf, codigo_ibge, grade_minutos,
      higienizacao_minutos, online_ativo, online_antecedencia_min_horas, online_antecedencia_max_dias, sinal_percentual,
      sinal_prazo_minutos, politica_cancelamento, profissional_ve_contato, exige_cpf_cliente, paga_no_atendimento, vende_pacote,
      cancelamento_prazo_minutos, cancelamento_tardio_sinal, falta_perde_sinal, falta_desconta_pacote, falta_taxa_tipo,
      falta_taxa_centavos, falta_taxa_percentual, estorno_cartao_desconta_taxa, segmento }))(c!)
    const r1 = await supabase!.from('clinicas').update(editaveis).eq('id', c!.id)
    // A semana de horários só é regravada quando mudou, para não encher o histórico.
    const mudouHorario = JSON.stringify(turnos) !== turnosSalvos
    const r2 = r1.error || !mudouHorario ? null : await supabase!.rpc('salvar_horarios', { p_clinica: c!.id, p_horarios: turnos })
    if (!r1.error && !r2?.error && mudouHorario) setTurnosSalvos(JSON.stringify(turnos))
    setSalvando(false)
    const falha = r1.error ?? r2?.error
    if (!falha) return setAviso('Alterações salvas.')
    const m = falha.message
    if (m.includes('sobrepor')) setErro('Os dois turnos de um dia não podem se sobrepor.')
    else if (m.includes('uf_valida')) setErro('UF inválida.')
    else if (m.includes('cep_valido')) setErro('O CEP precisa ter 8 números.')
    else if (m.includes('email_valido')) setErro('E-mail inválido.')
    else if (m.includes('antecedencia')) setErro('A antecedência máxima precisa ser maior que a mínima.')
    else if (m.includes('fecha') || m.includes('check')) setErro('Confira os horários: o fechamento precisa ser depois da abertura.')
    else setErro('Não foi possível salvar. Confira os dados e tente de novo.')
  }

  function alternarDia(dia: number) {
    const tem = turnos.some((t) => t.dia_semana === dia)
    setTurnos(tem ? turnos.filter((t) => t.dia_semana !== dia) : [...turnos, { dia_semana: dia, turno: 1, abre: '08:00', fecha: '19:00' }])
  }
  function mudarTurno(dia: number, turno: number, chave: 'abre' | 'fecha', valor: string) {
    setTurnos(turnos.map((t) => (t.dia_semana === dia && t.turno === turno ? { ...t, [chave]: valor } : t)))
  }
  function segundoTurno(dia: number) {
    const t2 = turnos.find((t) => t.dia_semana === dia && t.turno === 2)
    setTurnos(t2 ? turnos.filter((t) => t !== t2) : [...turnos, { dia_semana: dia, turno: 2, abre: '14:00', fecha: '19:00' }])
  }

  async function adicionarFechado(data: string, motivo: string) {
    const { data: novo, error } = await supabase!.from('dias_fechados').insert({ clinica_id: c!.id, data, motivo: motivo || null }).select('id, data, motivo').single()
    if (error) return setErro(error.message.includes('duplicate') ? 'Essa data já está fechada.' : 'Não foi possível adicionar a data.')
    setFechados([...fechados, novo as DiaFechado].sort((a, b) => a.data.localeCompare(b.data)))
  }
  async function removerFechado(id: string) {
    const { error } = await supabase!.from('dias_fechados').delete().eq('id', id)
    if (!error) setFechados(fechados.filter((f) => f.id !== id))
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Configurações da clínica</h2>
          {!podeEditar && <p className="text-sm text-suave mt-1">Só o dono altera estes dados. Você pode consultá-los.</p>}
        </div>
        {podeEditar && aba !== 'Funcionamento' && <BotaoSalvar salvando={salvando} aoSalvar={salvar} />}
      </div>

      <div role="tablist" className="flex flex-wrap gap-2">
        {abas.map((a) => (
          <button key={a} role="tab" aria-selected={aba === a} onClick={() => setAba(a)}
            className={`rounded-[10px] px-3.5 py-2 text-sm ${aba === a ? 'bg-primaria-clara text-primaria font-semibold' : 'text-suave hover:bg-white'}`}>
            {a}
          </button>
        ))}
      </div>

      <Erro texto={erro} />
      {aviso && <p role="status" className="text-sm text-sucesso">{aviso}</p>}

      <div className="rounded-2xl bg-white p-6">
        {aba === 'Dados e contato' && (
          <Grade>
            <Campo rotulo="Nome da clínica"><input {...texto('nome_fantasia')} required /></Campo>
            <Campo rotulo="Segmento">
              <select className={campo} disabled={!podeEditar} value={c.segmento} onChange={(e) => mudar('segmento', e.target.value as Clinica['segmento'])}>
                <option value="estetica">Estética (ficha de avaliação)</option>
                <option value="saude">Saúde (prontuário)</option>
                <option value="ambos">Estética e saúde</option>
              </select>
            </Campo>
            <Campo rotulo="Razão social"><input {...texto('razao_social')} /></Campo>
            <Campo rotulo={c.tipo_documento.toUpperCase()}><input className={campo} disabled value={c.documento} /></Campo>
            <Campo rotulo="Inscrição municipal"><input {...texto('inscricao_municipal')} /></Campo>
            <Campo rotulo="WhatsApp da clínica"><input {...texto('whatsapp')} inputMode="tel" /></Campo>
            <Campo rotulo="Outro telefone"><input {...texto('telefone')} inputMode="tel" /></Campo>
            <Campo rotulo="E-mail"><input {...texto('email')} type="email" /></Campo>
            <Campo rotulo="Instagram"><input {...texto('instagram')} placeholder="@suaclinica" /></Campo>
            <Campo rotulo="Site"><input {...texto('site')} /></Campo>
          </Grade>
        )}

        {aba === 'Endereço' && (
          <Grade>
            <Campo rotulo="CEP"><input {...texto('cep')} inputMode="numeric" onBlur={buscarCep} placeholder="Digite e saia do campo para preencher" /></Campo>
            <Campo rotulo="Rua"><input {...texto('logradouro')} /></Campo>
            <Campo rotulo="Número"><input {...texto('numero')} /></Campo>
            <Campo rotulo="Complemento"><input {...texto('complemento')} /></Campo>
            <Campo rotulo="Bairro"><input {...texto('bairro')} /></Campo>
            <Campo rotulo="Cidade"><input {...texto('cidade')} /></Campo>
            <Campo rotulo="UF"><input {...texto('uf')} maxLength={2} onChange={(e) => mudar('uf', e.target.value.toUpperCase() || null)} /></Campo>
            <p className="text-xs text-suave self-end">O código do município (usado na nota fiscal) é preenchido pelo CEP.</p>
          </Grade>
        )}

        {aba === 'Funcionamento' && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="font-semibold">Horário por dia da semana</h3>
              {dias.map((nome, dia) => {
                const doDia = turnos.filter((t) => t.dia_semana === dia).sort((a, b) => a.turno - b.turno)
                return (
                  <div key={dia} className="flex flex-wrap items-center gap-3 border-t border-[#eef2f7] py-2.5">
                    <label className="flex w-32 items-center gap-2 text-sm">
                      <input type="checkbox" disabled={!podeEditar} checked={doDia.length > 0} onChange={() => alternarDia(dia)} /> {nome}
                    </label>
                    {doDia.length === 0 && <span className="text-sm text-suave">Fechado</span>}
                    {doDia.map((t) => (
                      <span key={t.turno} className="flex items-center gap-1.5 text-sm">
                        <input aria-label={`${nome}, turno ${t.turno}, abre`} type="time" disabled={!podeEditar} value={t.abre} onChange={(e) => mudarTurno(dia, t.turno, 'abre', e.target.value)} className="h-9 rounded-lg border border-linha px-2" />
                        às
                        <input aria-label={`${nome}, turno ${t.turno}, fecha`} type="time" disabled={!podeEditar} value={t.fecha} onChange={(e) => mudarTurno(dia, t.turno, 'fecha', e.target.value)} className="h-9 rounded-lg border border-linha px-2" />
                      </span>
                    ))}
                    {podeEditar && doDia.length > 0 && (
                      <button className={botaoTexto} onClick={() => segundoTurno(dia)}>{doDia.length === 2 ? 'Tirar 2º turno' : '+ 2º turno'}</button>
                    )}
                  </div>
                )
              })}
            </div>
            <Grade>
              <Campo rotulo="Grade da agenda">
                <select className={campo} disabled={!podeEditar} value={c.grade_minutos} onChange={(e) => mudar('grade_minutos', Number(e.target.value))}>
                  {[5, 10, 15, 30].map((m) => <option key={m} value={m}>{m} em {m} minutos</option>)}
                </select>
              </Campo>
              <Campo rotulo="Intervalo de higienização entre atendimentos (minutos)">
                <input className={campo} type="number" min={0} max={120} disabled={!podeEditar} value={c.higienizacao_minutos} onChange={(e) => mudar('higienizacao_minutos', Number(e.target.value))} />
              </Campo>
            </Grade>
            {podeEditar && <div><BotaoSalvar salvando={salvando} aoSalvar={salvar} /></div>}
            <DiasFechados lista={fechados} podeEditar={podeEditar} aoAdicionar={adicionarFechado} aoRemover={removerFechado} />
          </div>
        )}

        {aba === 'Agendamento online' && (
          <div className="flex flex-col gap-5">
            <label className="flex items-center gap-3 text-sm font-medium">
              <input type="checkbox" disabled={!podeEditar} checked={c.online_ativo} onChange={(e) => mudar('online_ativo', e.target.checked)} />
              Clientes podem agendar pela internet
            </label>
            <Grade>
              <Campo rotulo="Antecedência mínima (horas)"><input className={campo} type="number" min={0} disabled={!podeEditar} value={c.online_antecedencia_min_horas} onChange={(e) => mudar('online_antecedencia_min_horas', Number(e.target.value))} /></Campo>
              <Campo rotulo="Agenda aberta até (dias à frente)"><input className={campo} type="number" min={1} disabled={!podeEditar} value={c.online_antecedencia_max_dias} onChange={(e) => mudar('online_antecedencia_max_dias', Number(e.target.value))} /></Campo>
            </Grade>
            <p className="text-xs text-suave">O sinal e as regras de cancelamento ficam na aba Pagamento e cancelamento.</p>
          </div>
        )}

        {aba === 'Pagamento e cancelamento' && (
          <PagamentoCancelamento c={c} podeEditar={podeEditar} mudar={mudar} />
        )}

        {aba === 'Privacidade' && (
          <div className="flex flex-col gap-5">
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1" disabled={!podeEditar} checked={c.profissional_ve_contato} onChange={(e) => mudar('profissional_ve_contato', e.target.checked)} />
              <span>
                <span className="font-medium">Profissionais veem telefone e e-mail das clientes</span>
                <span className="block text-suave mt-1">Desligado por padrão. A recepção e o dono sempre veem.</span>
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1" disabled={!podeEditar} checked={c.exige_cpf_cliente} onChange={(e) => mudar('exige_cpf_cliente', e.target.checked)} />
              <span>
                <span className="font-medium">CPF obrigatório no cadastro de clientes</span>
                <span className="block text-suave mt-1">Ligue se a clínica emite nota fiscal. Vale para cadastros novos e para quem for editado.</span>
              </span>
            </label>
          </div>
        )}
      </div>
    </div>
  )
}

function Grade({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">{children}</div>
}

function BotaoSalvar({ salvando, aoSalvar }: { salvando: boolean; aoSalvar: () => void }) {
  return <button className={botaoPrimario} disabled={salvando} onClick={aoSalvar}>{salvando ? 'Salvando…' : 'Salvar alterações'}</button>
}

function DiasFechados({ lista, podeEditar, aoAdicionar, aoRemover }: {
  lista: DiaFechado[]; podeEditar: boolean; aoAdicionar: (data: string, motivo: string) => void; aoRemover: (id: string) => void
}) {
  const [data, setData] = useState('')
  const [motivo, setMotivo] = useState('')
  return (
    <div className="flex flex-col gap-3 border-t border-[#eef2f7] pt-5">
      <h3 className="font-semibold">Feriados e dias fechados</h3>
      {lista.length === 0 && <p className="text-sm text-suave">Nenhuma data fechada.</p>}
      <ul className="flex flex-col gap-1.5">
        {lista.map((f) => (
          <li key={f.id} className="flex items-center justify-between rounded-lg bg-painel px-3 py-2 text-sm">
            <span>{new Date(f.data + 'T12:00').toLocaleDateString('pt-BR')} {f.motivo && <span className="text-suave">· {f.motivo}</span>}</span>
            {podeEditar && <button className={botaoTexto} onClick={() => aoRemover(f.id)}>Remover</button>}
          </li>
        ))}
      </ul>
      {podeEditar && (
        <div className="flex flex-wrap items-end gap-3">
          <Campo rotulo="Data"><input className={campo} type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
          <Campo rotulo="Motivo"><input className={campo} value={motivo} placeholder="Feriado, reforma…" onChange={(e) => setMotivo(e.target.value)} /></Campo>
          <button className={botaoPrimario} disabled={!data} onClick={() => { aoAdicionar(data, motivo); setData(''); setMotivo('') }}>Adicionar</button>
        </div>
      )}
    </div>
  )
}

type Mudar = <K extends keyof Clinica>(chave: K, valor: Clinica[K]) => void

const opcoesSinalTardio: [Clinica['cancelamento_tardio_sinal'], string][] = [
  ['credito', 'Vira crédito para usar em outro horário'],
  ['devolve', 'É devolvido à cliente'],
  ['perde', 'Fica com a clínica'],
]

function PagamentoCancelamento({ c, podeEditar, mudar }: { c: Clinica; podeEditar: boolean; mudar: Mudar }) {
  const caixa = (chave: 'paga_no_atendimento' | 'vende_pacote' | 'falta_perde_sinal' | 'falta_desconta_pacote' | 'estorno_cartao_desconta_taxa', titulo: string, ajuda?: string) => (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-1" disabled={!podeEditar} checked={c[chave]} onChange={(e) => mudar(chave, e.target.checked)} />
      <span><span className="font-medium">{titulo}</span>{ajuda && <span className="block text-suave mt-0.5">{ajuda}</span>}</span>
    </label>
  )
  const temSinal = c.sinal_percentual > 0
  const horas = Math.floor(c.cancelamento_prazo_minutos / 60)
  const minutos = c.cancelamento_prazo_minutos % 60

  return (
    <div className="flex flex-col gap-7">
      <section className="flex flex-col gap-3">
        <h3 className="font-semibold">Quando a cliente paga</h3>
        {caixa('paga_no_atendimento', 'No atendimento', 'Paga na recepção, no dia.')}
        {caixa('vende_pacote', 'Pacote antecipado', 'Compra várias sessões antes, à vista ou parcelado.')}
        <Grade>
          <Campo rotulo="Sinal ao reservar (% do serviço; 0 = sem sinal)">
            <input className={campo} type="number" min={0} max={100} disabled={!podeEditar} value={c.sinal_percentual} onChange={(e) => mudar('sinal_percentual', Number(e.target.value))} />
          </Campo>
          <Campo rotulo="Prazo para pagar o sinal (minutos)">
            <input className={campo} type="number" min={1} disabled={!podeEditar || !temSinal} value={c.sinal_prazo_minutos} onChange={(e) => mudar('sinal_prazo_minutos', Number(e.target.value))} />
          </Campo>
        </Grade>
        <p className="text-xs text-suave">O atendimento só é concluído pago: o sistema não deixa valor em aberto.</p>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="font-semibold">Cancelar ou remarcar</h3>
        <Grade>
          <Campo rotulo="Sem perder nada até (horas antes)">
            <input className={campo} type="number" min={0} max={72} disabled={!podeEditar} value={horas}
              onChange={(e) => mudar('cancelamento_prazo_minutos', Math.max(0, Number(e.target.value)) * 60 + minutos)} />
          </Campo>
          <Campo rotulo="e minutos">
            <select className={campo} disabled={!podeEditar} value={minutos} onChange={(e) => mudar('cancelamento_prazo_minutos', horas * 60 + Number(e.target.value))}>
              {[0, 15, 30, 45].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Campo>
        </Grade>
        <Campo rotulo="Se cancelar depois desse prazo, o sinal pago">
          <select className={campo} disabled={!podeEditar || !temSinal} value={c.cancelamento_tardio_sinal}
            onChange={(e) => mudar('cancelamento_tardio_sinal', e.target.value as Clinica['cancelamento_tardio_sinal'])}>
            {opcoesSinalTardio.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </Campo>
        {caixa('estorno_cartao_desconta_taxa', 'Pagamento no cartão devolvido depois do prazo da administradora: desconta a taxa do cartão',
          'A administradora não devolve a taxa que cobrou da clínica. Vale para qualquer devolução: sinal, pacote ou serviço.')}
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="font-semibold">Quando a cliente falta sem avisar</h3>
        <p className="text-sm text-suave">A falta sempre fica registrada na ficha da cliente. Além disso:</p>
        {temSinal && caixa('falta_perde_sinal', 'O sinal fica com a clínica')}
        {c.vende_pacote && caixa('falta_desconta_pacote', 'A sessão do pacote conta como usada')}
        <Grade>
          <Campo rotulo="Taxa de falta (cobrada no próximo atendimento)">
            <select className={campo} disabled={!podeEditar} value={c.falta_taxa_tipo ?? ''}
              onChange={(e) => {
                const tipo = (e.target.value || null) as Clinica['falta_taxa_tipo']
                mudar('falta_taxa_tipo', tipo)
                mudar('falta_taxa_centavos', tipo === 'fixa' ? (c.falta_taxa_centavos ?? 5000) : null)
                mudar('falta_taxa_percentual', tipo === 'percentual' ? (c.falta_taxa_percentual ?? 50) : null)
              }}>
              <option value="">Sem taxa</option>
              <option value="fixa">Valor fixo</option>
              <option value="percentual">% do serviço</option>
            </select>
          </Campo>
          {c.falta_taxa_tipo === 'fixa' && (
            <Campo rotulo="Valor da taxa (R$)">
              <input className={campo} type="number" min={1} step="0.01" disabled={!podeEditar} value={(c.falta_taxa_centavos ?? 0) / 100}
                onChange={(e) => mudar('falta_taxa_centavos', Math.round(Number(e.target.value) * 100) || null)} />
            </Campo>
          )}
          {c.falta_taxa_tipo === 'percentual' && (
            <Campo rotulo="Taxa (% do serviço)">
              <input className={campo} type="number" min={1} max={100} disabled={!podeEditar} value={c.falta_taxa_percentual ?? ''}
                onChange={(e) => mudar('falta_taxa_percentual', Number(e.target.value) || null)} />
            </Campo>
          )}
        </Grade>
      </section>

      <section className="flex flex-col gap-3">
        <Campo rotulo="Observações extras (opcional)">
          <textarea className={`${campo} h-24 py-2.5`} disabled={!podeEditar} value={c.politica_cancelamento ?? ''} onChange={(e) => mudar('politica_cancelamento', e.target.value || null)} />
        </Campo>
        <div className="rounded-2xl border border-linha bg-fundo/40 p-4">
          <p className="text-xs font-semibold text-suave mb-2">Como a cliente vai ler</p>
          <ul className="list-disc pl-5 text-sm space-y-1">
            {resumoPolitica(c).map((linha) => <li key={linha}>{linha}</li>)}
          </ul>
        </div>
        <p className="text-xs text-suave">Mudanças valem só para agendamentos marcados depois de salvar.</p>
      </section>
    </div>
  )
}
