import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { soDigitos, supabase, type Papel } from '../lib/supabase'
import { botaoPrimario, botaoTexto, campo, Campo, Erro } from '../componentes/ui'
import { formatarTelefone } from '../lib/formato'
import { reais } from '../lib/politica'

type Segmento = 'estetica' | 'saude' | 'ambos'
type Registro = 'nenhum' | 'avaliacao' | 'prontuario'

type Profissional = {
  id: string
  usuario_id: string | null
  nome_exibicao: string
  nome_completo: string | null
  whatsapp: string | null
  email: string | null
  profissao: string
  conselho: string | null
  registro_numero: string | null
  registro_uf: string | null
  cor: string
  ativa: boolean
}
type Sala = { id: string; nome: string; tipo: string; ativa: boolean }
type Servico = {
  id: string
  nome: string
  categoria: string
  descricao: string | null
  duracao_minutos: number
  preco_centavos: number
  preco_a_partir: boolean
  registro: Registro
  online: boolean
  ativo: boolean
}
type Vinculo = { servico_id: string; profissional_id?: string; sala_id?: string }

const profissoes: [string, string, string | null][] = [
  ['esteticista', 'Esteticista', null], ['biomedica', 'Biomédica', 'CRBM'], ['medica', 'Médica', 'CRM'],
  ['dentista', 'Dentista', 'CRO'], ['enfermeira', 'Enfermeira', 'COREN'], ['fisioterapeuta', 'Fisioterapeuta', 'CREFITO'],
  ['nutricionista', 'Nutricionista', 'CRN'], ['cabeleireira', 'Cabeleireira', null], ['manicure', 'Manicure', null],
  ['depiladora', 'Depiladora', null], ['maquiadora', 'Maquiadora', null], ['outra', 'Outra', null],
]
const categorias: [string, string][] = [
  ['facial', 'Facial'], ['corporal', 'Corporal'], ['capilar', 'Capilar'], ['injetaveis', 'Injetáveis'],
  ['laser_depilacao', 'Laser e depilação'], ['unhas', 'Unhas'], ['sobrancelha_cilios', 'Sobrancelha e cílios'],
  ['massagem', 'Massagem'], ['maquiagem', 'Maquiagem'], ['consulta', 'Consulta'], ['fisioterapia', 'Fisioterapia'],
  ['nutricao', 'Nutrição'], ['outros', 'Outros'],
]
const tiposSala: [string, string][] = [['cabine', 'Cabine'], ['consultorio', 'Consultório'], ['sala_procedimento', 'Sala de procedimento'], ['outra', 'Outra']]
const ufs = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ')
const nomeRegistro: Record<Registro, string> = { nenhum: 'Nenhum', avaliacao: 'Ficha de avaliação', prontuario: 'Prontuário' }

const abas = ['Serviços', 'Profissionais', 'Salas'] as const
type Aba = (typeof abas)[number]

/** P3 Profissionais, P4 Salas e P5 Serviços. Toda a equipe vê; só o dono altera. */
export function Cadastros({ clinicaId, papel }: { clinicaId: string; papel: Papel }) {
  const [aba, setAba] = useState<Aba>('Serviços')
  const [dados, setDados] = useState<{
    segmento: Segmento; profissionais: Profissional[]; salas: Sala[]; servicos: Servico[]; sp: Vinculo[]; ss: Vinculo[]
  } | null>(null)
  const [aberto, setAberto] = useState<string | 'novo' | null>(null)
  const dono = papel === 'dono'

  const carregar = useCallback(async () => {
    const db = supabase!
    const [c, p, s, v, sp, ss] = await Promise.all([
      db.from('clinicas').select('segmento').eq('id', clinicaId).single(),
      db.from('profissionais').select('*').eq('clinica_id', clinicaId).order('ordem').order('nome_exibicao'),
      db.from('salas').select('*').eq('clinica_id', clinicaId).order('nome'),
      db.from('servicos').select('*').eq('clinica_id', clinicaId).order('nome'),
      db.from('servico_profissionais').select('servico_id, profissional_id').eq('clinica_id', clinicaId),
      db.from('servico_salas').select('servico_id, sala_id').eq('clinica_id', clinicaId),
    ])
    setDados({
      segmento: (c.data?.segmento ?? 'estetica') as Segmento,
      profissionais: (p.data ?? []) as Profissional[], salas: (s.data ?? []) as Sala[], servicos: (v.data ?? []) as Servico[],
      sp: (sp.data ?? []) as Vinculo[], ss: (ss.data ?? []) as Vinculo[],
    })
  }, [clinicaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  const fechar = (mudou: boolean) => {
    setAberto(null)
    if (mudou) carregar()
  }

  if (!dados) return <p className="text-sm text-suave">Carregando…</p>

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Serviços e equipe</h2>
          <p className="text-sm text-suave mt-1">{dono ? 'O que a clínica oferece, quem atende e onde.' : 'Somente o dono altera estes cadastros.'}</p>
        </div>
        {dono && !aberto && (
          <button className={botaoPrimario} onClick={() => setAberto('novo')}>
            + {aba === 'Serviços' ? 'Novo serviço' : aba === 'Profissionais' ? 'Nova profissional' : 'Nova sala'}
          </button>
        )}
      </div>

      {!aberto && (
        <div role="tablist" className="flex flex-wrap gap-2">
          {abas.map((a) => (
            <button key={a} role="tab" aria-selected={aba === a} onClick={() => setAba(a)}
              className={`rounded-[10px] px-3.5 py-2 text-sm ${aba === a ? 'bg-primaria-clara text-primaria font-semibold' : 'text-suave hover:bg-white'}`}>
              {a}
            </button>
          ))}
        </div>
      )}

      {aba === 'Serviços' && (aberto
        ? <FormServico clinicaId={clinicaId} segmento={dados.segmento} servico={dados.servicos.find((s) => s.id === aberto) ?? null}
            profissionais={dados.profissionais} salas={dados.salas}
            vinculosP={dados.sp.filter((v) => v.servico_id === aberto).map((v) => v.profissional_id!)}
            vinculosS={dados.ss.filter((v) => v.servico_id === aberto).map((v) => v.sala_id!)} aoFechar={fechar} />
        : <Lista vazio="Nenhum serviço cadastrado ainda." itens={dados.servicos.map((s) => ({
            id: s.id, ativo: s.ativo, titulo: s.nome,
            detalhe: `${categorias.find(([v]) => v === s.categoria)?.[1]} · ${s.duracao_minutos} min · ${s.preco_a_partir ? 'a partir de ' : ''}${reais(s.preco_centavos)}`
              + (s.registro !== 'nenhum' ? ` · ${nomeRegistro[s.registro]}` : '')
              + ` · ${dados.sp.filter((v) => v.servico_id === s.id).length} profissional(is)`,
          }))} aoAbrir={dono ? setAberto : undefined} />)}

      {aba === 'Profissionais' && (aberto
        ? <FormProfissional clinicaId={clinicaId} prof={dados.profissionais.find((p) => p.id === aberto) ?? null} aoFechar={fechar} />
        : <Lista vazio="Nenhuma profissional cadastrada ainda." itens={dados.profissionais.map((p) => ({
            id: p.id, ativo: p.ativa, titulo: p.nome_exibicao, cor: p.cor,
            detalhe: `${profissoes.find(([v]) => v === p.profissao)?.[1]}`
              + (p.conselho ? ` · ${p.conselho} ${p.registro_numero}/${p.registro_uf}` : '')
              + (p.whatsapp ? ` · ${formatarTelefone(p.whatsapp)}` : '')
              + (p.usuario_id ? ' · entra no sistema' : ''),
          }))} aoAbrir={dono ? setAberto : undefined} />)}

      {aba === 'Salas' && (aberto
        ? <FormSala clinicaId={clinicaId} sala={dados.salas.find((s) => s.id === aberto) ?? null} aoFechar={fechar} />
        : <Lista vazio="Nenhuma sala cadastrada ainda." itens={dados.salas.map((s) => ({
            id: s.id, ativo: s.ativa, titulo: s.nome, detalhe: tiposSala.find(([v]) => v === s.tipo)?.[1] ?? '',
          }))} aoAbrir={dono ? setAberto : undefined} />)}
    </div>
  )
}

function Lista({ itens, vazio, aoAbrir }: {
  itens: { id: string; titulo: string; detalhe: string; ativo: boolean; cor?: string }[]
  vazio: string
  aoAbrir?: (id: string) => void
}) {
  if (!itens.length) return <div className="rounded-2xl bg-white p-6 text-sm text-suave">{vazio}</div>
  return (
    <ul className="rounded-2xl bg-white p-2">
      {itens.map((i) => (
        <li key={i.id} className={`border-t first:border-t-0 border-[#eef2f7] ${i.ativo ? '' : 'opacity-60'}`}>
          <button disabled={!aoAbrir} onClick={() => aoAbrir?.(i.id)} className="w-full flex items-center gap-3 px-4 py-3 text-left disabled:cursor-default">
            {i.cor && <span className="h-3 w-3 rounded-full shrink-0" style={{ background: i.cor }} />}
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{i.titulo}{!i.ativo && <span className="ml-2 text-xs font-normal text-erro">Inativo</span>}</span>
              <span className="block text-xs text-suave mt-0.5">{i.detalhe}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function Cabecalho({ titulo, aoFechar, salvando }: { titulo: string; aoFechar: () => void; salvando: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <button type="button" onClick={aoFechar} className={botaoTexto}>← Voltar</button>
        <h3 className="text-xl font-bold mt-1">{titulo}</h3>
      </div>
      <button className={botaoPrimario} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
    </div>
  )
}

function Caixa({ children }: { children: ReactNode }) {
  return <section className="rounded-2xl bg-white p-6 grid gap-4 sm:grid-cols-2">{children}</section>
}

function Marcar({ rotulo, marcado, aoMudar }: { rotulo: string; marcado: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2.5 text-sm">
      <input type="checkbox" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} /> {rotulo}
    </label>
  )
}

/** Converte erros do banco em frases para a tela. */
function mensagem(erro: { message: string; code?: string }) {
  if (erro.code === '23505') return 'Já existe um cadastro com esse nome.'
  if (erro.code === '23514') return 'Confira os dados preenchidos.'
  return erro.message
}

function FormServico({ clinicaId, segmento, servico, profissionais, salas, vinculosP, vinculosS, aoFechar }: {
  clinicaId: string; segmento: Segmento; servico: Servico | null; profissionais: Profissional[]; salas: Sala[]
  vinculosP: string[]; vinculosS: string[]; aoFechar: (mudou: boolean) => void
}) {
  const [f, setF] = useState({
    nome: servico?.nome ?? '', categoria: servico?.categoria ?? 'facial', descricao: servico?.descricao ?? '',
    duracao_minutos: servico?.duracao_minutos ?? 60, preco: servico ? servico.preco_centavos / 100 : 0,
    preco_a_partir: servico?.preco_a_partir ?? false, registro: servico?.registro ?? ('nenhum' as Registro),
    online: servico?.online ?? false, ativo: servico?.ativo ?? true,
  })
  const [profs, setProfs] = useState<string[]>(vinculosP)
  const [salasSel, setSalasSel] = useState<string[]>(vinculosS)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const registros: Registro[] = ['nenhum', ...(segmento !== 'saude' ? ['avaliacao' as const] : []), ...(segmento !== 'estetica' ? ['prontuario' as const] : [])]
  const alternar = (lista: string[], id: string, sim: boolean) => (sim ? [...lista, id] : lista.filter((x) => x !== id))

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!profs.length || !salasSel.length) return setErro('Marque pelo menos uma profissional e uma sala para o serviço aparecer na agenda.')
    setSalvando(true)
    const db = supabase!
    const linha = {
      clinica_id: clinicaId, nome: f.nome.trim(), categoria: f.categoria, descricao: f.descricao.trim() || null,
      duracao_minutos: f.duracao_minutos, preco_centavos: Math.round(f.preco * 100), preco_a_partir: f.preco_a_partir,
      registro: f.registro, online: f.online, ativo: f.ativo,
    }
    const r = servico ? await db.from('servicos').update(linha).eq('id', servico.id).select('id').single()
      : await db.from('servicos').insert(linha).select('id').single()
    if (r.error) { setSalvando(false); return setErro(mensagem(r.error)) }
    const id = r.data.id as string
    const tirarP = vinculosP.filter((p) => !profs.includes(p))
    const porP = profs.filter((p) => !vinculosP.includes(p)).map((p) => ({ clinica_id: clinicaId, servico_id: id, profissional_id: p }))
    const tirarS = vinculosS.filter((s) => !salasSel.includes(s))
    const porS = salasSel.filter((s) => !vinculosS.includes(s)).map((s) => ({ clinica_id: clinicaId, servico_id: id, sala_id: s }))
    const erros = (await Promise.all([
      tirarP.length ? db.from('servico_profissionais').delete().eq('servico_id', id).in('profissional_id', tirarP) : null,
      porP.length ? db.from('servico_profissionais').insert(porP) : null,
      tirarS.length ? db.from('servico_salas').delete().eq('servico_id', id).in('sala_id', tirarS) : null,
      porS.length ? db.from('servico_salas').insert(porS) : null,
    ])).map((x) => x?.error).filter(Boolean)
    setSalvando(false)
    if (erros.length) return setErro(mensagem(erros[0]!))
    aoFechar(true)
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-5">
      <Cabecalho titulo={servico ? servico.nome : 'Novo serviço'} aoFechar={() => aoFechar(false)} salvando={salvando} />
      <Erro texto={erro} />
      <Caixa>
        <Campo rotulo="Nome *"><input required className={campo} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Campo>
        <Campo rotulo="Categoria *">
          <select className={campo} value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>
            {categorias.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Duração (minutos) *">
          <input required type="number" min={5} max={600} step={5} className={campo} value={f.duracao_minutos}
            onChange={(e) => setF({ ...f, duracao_minutos: Number(e.target.value) })} />
        </Campo>
        <Campo rotulo="Preço (R$) *">
          <input required type="number" min={0} step="0.01" className={campo} value={f.preco} onChange={(e) => setF({ ...f, preco: Number(e.target.value) })} />
        </Campo>
        <Campo rotulo="Registro do atendimento">
          <select className={campo} value={f.registro} onChange={(e) => setF({ ...f, registro: e.target.value as Registro })}>
            {registros.map((r) => <option key={r} value={r}>{nomeRegistro[r]}</option>)}
          </select>
        </Campo>
        <div className="flex flex-col justify-end gap-2 pb-1">
          <Marcar rotulo='Preço "a partir de"' marcado={f.preco_a_partir} aoMudar={(v) => setF({ ...f, preco_a_partir: v })} />
          <Marcar rotulo="Aparece no agendamento online" marcado={f.online} aoMudar={(v) => setF({ ...f, online: v })} />
          {servico && <Marcar rotulo="Serviço ativo" marcado={f.ativo} aoMudar={(v) => setF({ ...f, ativo: v })} />}
        </div>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm font-medium">Descrição para a cliente</span>
          <textarea rows={2} className={`${campo} h-auto py-2.5`} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
        </label>
      </Caixa>
      <Caixa>
        <div>
          <p className="text-sm font-semibold mb-2">Quem faz *</p>
          {profissionais.filter((p) => p.ativa).length === 0 && <p className="text-sm text-suave">Cadastre as profissionais primeiro.</p>}
          <div className="flex flex-col gap-2">
            {profissionais.filter((p) => p.ativa || profs.includes(p.id)).map((p) => (
              <Marcar key={p.id} rotulo={`${p.nome_exibicao}${f.registro === 'prontuario' && !p.conselho ? ' (sem conselho: não pode prontuário)' : ''}`}
                marcado={profs.includes(p.id)} aoMudar={(v) => setProfs(alternar(profs, p.id, v))} />
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm font-semibold mb-2">Em que salas *</p>
          {salas.filter((s) => s.ativa).length === 0 && <p className="text-sm text-suave">Cadastre as salas primeiro.</p>}
          <div className="flex flex-col gap-2">
            {salas.filter((s) => s.ativa || salasSel.includes(s.id)).map((s) => (
              <Marcar key={s.id} rotulo={s.nome} marcado={salasSel.includes(s.id)} aoMudar={(v) => setSalasSel(alternar(salasSel, s.id, v))} />
            ))}
          </div>
        </div>
      </Caixa>
    </form>
  )
}

function FormProfissional({ clinicaId, prof, aoFechar }: { clinicaId: string; prof: Profissional | null; aoFechar: (mudou: boolean) => void }) {
  const [f, setF] = useState({
    nome_exibicao: prof?.nome_exibicao ?? '', nome_completo: prof?.nome_completo ?? '',
    whatsapp: formatarTelefone(prof?.whatsapp ?? ''), email: prof?.email ?? '', profissao: prof?.profissao ?? 'esteticista',
    registro_numero: prof?.registro_numero ?? '', registro_uf: prof?.registro_uf ?? 'MA', cor: prof?.cor ?? '#1e74c2',
    usuario_id: prof?.usuario_id ?? '', ativa: prof?.ativa ?? true,
  })
  const [equipe, setEquipe] = useState<{ usuario_id: string; email: string; papel: string }[]>([])
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const conselho = profissoes.find(([v]) => v === f.profissao)?.[2] ?? null

  useEffect(() => {
    supabase!.rpc('listar_acessos', { p_clinica: clinicaId }).then(({ data }) => setEquipe((data ?? []).filter((a: { ativo: boolean }) => a.ativo)))
  }, [clinicaId])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setSalvando(true)
    const linha = {
      clinica_id: clinicaId, nome_exibicao: f.nome_exibicao.trim(), nome_completo: f.nome_completo.trim() || null,
      whatsapp: soDigitos(f.whatsapp) || null, email: f.email.trim().toLowerCase() || null, profissao: f.profissao,
      conselho, registro_numero: conselho ? f.registro_numero.trim() : null, registro_uf: conselho ? f.registro_uf : null,
      cor: f.cor, usuario_id: f.usuario_id || null, ativa: f.ativa,
    }
    const r = prof ? await supabase!.from('profissionais').update(linha).eq('id', prof.id) : await supabase!.from('profissionais').insert(linha)
    setSalvando(false)
    if (r.error) {
      if (r.error.message.includes('registro_coerente')) return setErro(`Informe o número e a UF do ${conselho}.`)
      if (r.error.message.includes('usuario_id')) return setErro('Esse usuário já está ligado a outra profissional.')
      return setErro(mensagem(r.error))
    }
    aoFechar(true)
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-5">
      <Cabecalho titulo={prof ? prof.nome_exibicao : 'Nova profissional'} aoFechar={() => aoFechar(false)} salvando={salvando} />
      <Erro texto={erro} />
      <Caixa>
        <Campo rotulo="Nome que a cliente vê *"><input required className={campo} value={f.nome_exibicao} onChange={(e) => setF({ ...f, nome_exibicao: e.target.value })} /></Campo>
        <Campo rotulo="Nome completo"><input className={campo} value={f.nome_completo} onChange={(e) => setF({ ...f, nome_completo: e.target.value })} /></Campo>
        <Campo rotulo="WhatsApp"><input inputMode="tel" className={campo} value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} /></Campo>
        <Campo rotulo="E-mail"><input type="email" className={campo} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Campo>
        <Campo rotulo="Profissão *">
          <select className={campo} value={f.profissao} onChange={(e) => setF({ ...f, profissao: e.target.value })}>
            {profissoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </Campo>
        {conselho ? (
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Campo rotulo={`Número do ${conselho} *`}><input required className={campo} value={f.registro_numero} onChange={(e) => setF({ ...f, registro_numero: e.target.value })} /></Campo>
            <Campo rotulo="UF *">
              <select className={campo} value={f.registro_uf} onChange={(e) => setF({ ...f, registro_uf: e.target.value })}>
                {ufs.map((u) => <option key={u}>{u}</option>)}
              </select>
            </Campo>
          </div>
        ) : <p className="self-end pb-3 text-xs text-suave">Profissão sem conselho: não pode fazer serviços com prontuário.</p>}
        <Campo rotulo="Entra no sistema como">
          <select className={campo} value={f.usuario_id} onChange={(e) => setF({ ...f, usuario_id: e.target.value })}>
            <option value="">Não entra no sistema</option>
            {equipe.map((a) => <option key={a.usuario_id} value={a.usuario_id}>{a.email}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Cor na agenda"><input type="color" className={`${campo} p-1`} value={f.cor} onChange={(e) => setF({ ...f, cor: e.target.value })} /></Campo>
        {prof && <Marcar rotulo="Profissional ativa" marcado={f.ativa} aoMudar={(v) => setF({ ...f, ativa: v })} />}
      </Caixa>
      <p className="text-xs text-suave">Para a profissional entrar no sistema, convide-a primeiro em Usuários e acessos.</p>
    </form>
  )
}

function FormSala({ clinicaId, sala, aoFechar }: { clinicaId: string; sala: Sala | null; aoFechar: (mudou: boolean) => void }) {
  const [f, setF] = useState({ nome: sala?.nome ?? '', tipo: sala?.tipo ?? 'cabine', ativa: sala?.ativa ?? true })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setSalvando(true)
    const linha = { clinica_id: clinicaId, nome: f.nome.trim(), tipo: f.tipo, ativa: f.ativa }
    const r = sala ? await supabase!.from('salas').update(linha).eq('id', sala.id) : await supabase!.from('salas').insert(linha)
    setSalvando(false)
    if (r.error) return setErro(mensagem(r.error))
    aoFechar(true)
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-5">
      <Cabecalho titulo={sala ? sala.nome : 'Nova sala'} aoFechar={() => aoFechar(false)} salvando={salvando} />
      <Erro texto={erro} />
      <Caixa>
        <Campo rotulo="Nome *"><input required className={campo} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Cabine 1" /></Campo>
        <Campo rotulo="Tipo">
          <select className={campo} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
            {tiposSala.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </Campo>
        {sala && <Marcar rotulo="Sala ativa" marcado={f.ativa} aoMudar={(v) => setF({ ...f, ativa: v })} />}
      </Caixa>
    </form>
  )
}
