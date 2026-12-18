import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { soDigitos, supabase, type Papel } from '../lib/supabase'
import { botaoPrimario, botaoTexto, campo, Campo, Erro } from '../componentes/ui'
import { Icone } from '../componentes/Icone'
import { formatarTelefone, idade } from '../lib/formato'

/** Linha da lista, como vem de buscar_clientes. Contato vem vazio para quem não pode vê-lo. */
type Linha = {
  id: string
  nome: string
  nome_social: string | null
  nascimento: string | null
  etiquetas: string[]
  ativa: boolean
  whatsapp: string | null
  email: string | null
}

/** Ficha completa, no formato que salvar_cliente recebe. */
type Ficha = {
  nome: string
  nome_social: string
  nascimento: string
  genero: string
  profissao: string
  origem: string
  etiquetas: string
  observacoes: string
  whatsapp: string
  telefone: string
  email: string
  cpf: string
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
  responsavel_nome: string
  responsavel_telefone: string
  responsavel_cpf: string
}

const fichaVazia: Ficha = {
  nome: '', nome_social: '', nascimento: '', genero: '', profissao: '', origem: '', etiquetas: '', observacoes: '',
  whatsapp: '', telefone: '', email: '', cpf: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '',
  cidade: '', uf: '', responsavel_nome: '', responsavel_telefone: '', responsavel_cpf: '',
}

const origens: [string, string][] = [
  ['instagram', 'Instagram'], ['indicacao', 'Indicação'], ['google', 'Google'], ['facebook', 'Facebook'],
  ['tiktok', 'TikTok'], ['passou_na_frente', 'Passou na frente'], ['parceria', 'Parceria'], ['outro', 'Outro'],
]
const generos: [string, string][] = [
  ['feminino', 'Feminino'], ['masculino', 'Masculino'], ['nao_binario', 'Não binário'], ['prefere_nao_informar', 'Prefere não informar'],
]

/** P6 Cadastro de clientes: lista, busca e ficha. */
export function Clientes({ clinicaId, papel }: { clinicaId: string; papel: Papel }) {
  const [termo, setTermo] = useState('')
  const [inativas, setInativas] = useState(false)
  const [lista, setLista] = useState<Linha[] | null>(null)
  const [aberta, setAberta] = useState<string | 'nova' | null>(null)
  const [versao, setVersao] = useState(0)
  const cuida = papel !== 'profissional'

  useEffect(() => {
    let cancelado = false
    const espera = setTimeout(async () => {
      const { data } = await supabase!.rpc('buscar_clientes', { p_clinica: clinicaId, p_termo: termo, p_inativas: inativas })
      if (!cancelado) setLista((data ?? []) as Linha[])
    }, 250)
    return () => {
      cancelado = true
      clearTimeout(espera)
    }
  }, [clinicaId, termo, inativas, versao])

  if (aberta) {
    return (
      <FichaCliente clinicaId={clinicaId} clienteId={aberta === 'nova' ? null : aberta} podeEditar={cuida}
        aoFechar={(mudou) => { setAberta(null); if (mudou) setVersao((v) => v + 1) }} />
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Clientes</h2>
          <p className="text-sm text-suave mt-1">Cadastro pede só nome e WhatsApp. O resto da ficha pode ser completado depois.</p>
        </div>
        {cuida && <button className={botaoPrimario} onClick={() => setAberta('nova')}>+ Nova cliente</button>}
      </div>

      {!cuida ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-suave">
          Aqui vão aparecer as clientes que você atender ou que tiverem horário com você. Isso começa a funcionar junto com a agenda.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex-[1_1_320px] max-w-[460px] flex items-center gap-2.5 h-11 rounded-xl border border-linha bg-white px-3.5 text-suave">
              <Icone nome="busca" tamanho={16} />
              <span className="sr-only">Buscar cliente</span>
              <input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Nome, telefone, CPF, e-mail ou etiqueta"
                className="flex-1 bg-transparent text-sm text-texto outline-none" />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={inativas} onChange={(e) => setInativas(e.target.checked)} /> Mostrar inativas
            </label>
          </div>

          <section className="rounded-2xl bg-white p-2">
            {lista === null && <p className="p-4 text-sm text-suave">Carregando…</p>}
            {lista?.length === 0 && (
              <p className="p-4 text-sm text-suave">{termo ? 'Nenhuma cliente encontrada com essa busca.' : 'Nenhuma cliente cadastrada ainda.'}</p>
            )}
            <ul>
              {lista?.map((c) => {
                const anos = idade(c.nascimento)
                return (
                  <li key={c.id} className={`flex flex-wrap items-center gap-x-5 gap-y-1 border-t first:border-t-0 border-[#eef2f7] px-4 py-3 ${c.ativa ? '' : 'opacity-60'}`}>
                    <button onClick={() => setAberta(c.id)} className="flex-[1_1_240px] min-w-0 text-left">
                      <span className="block text-sm font-semibold truncate">
                        {c.nome_social || c.nome}
                        {c.nome_social && <span className="font-normal text-suave"> ({c.nome})</span>}
                      </span>
                      <span className="flex flex-wrap gap-1.5 mt-1">
                        {anos !== null && <span className="text-xs text-suave">{anos} anos</span>}
                        {!c.ativa && <span className="text-xs text-erro">Inativa</span>}
                        {c.etiquetas.map((e) => <span key={e} className="rounded-md bg-primaria-clara px-1.5 text-xs text-primaria">{e}</span>)}
                      </span>
                    </button>
                    {c.whatsapp && (
                      <a href={`https://wa.me/55${c.whatsapp}`} target="_blank" rel="noreferrer" className="text-sm text-primaria font-medium">
                        {formatarTelefone(c.whatsapp)}
                      </a>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
          {lista && lista.length === 200 && <p className="text-xs text-suave">Mostrando as primeiras 200. Use a busca para encontrar outras.</p>}
        </>
      )}
    </div>
  )
}

function FichaCliente({ clinicaId, clienteId, podeEditar, aoFechar }: {
  clinicaId: string
  clienteId: string | null
  podeEditar: boolean
  aoFechar: (mudou: boolean) => void
}) {
  const [f, setF] = useState<Ficha | null>(clienteId ? null : fichaVazia)
  const [ativa, setAtiva] = useState(true)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!clienteId) return
    Promise.all([
      supabase!.from('clientes').select('*').eq('id', clienteId).single(),
      supabase!.from('clientes_contato').select('*').eq('cliente_id', clienteId).maybeSingle(),
    ]).then(([c, k]) => {
      if (c.error || !c.data) return setErro('Não foi possível abrir a ficha.')
      const dados = { ...c.data, ...(k.data ?? {}) } as Record<string, unknown>
      const ficha = { ...fichaVazia }
      for (const chave of Object.keys(fichaVazia) as (keyof Ficha)[]) {
        const valor = dados[chave]
        ficha[chave] = Array.isArray(valor) ? valor.join(', ') : valor == null ? '' : String(valor)
      }
      ficha.whatsapp = formatarTelefone(ficha.whatsapp)
      ficha.telefone = formatarTelefone(ficha.telefone)
      ficha.responsavel_telefone = formatarTelefone(ficha.responsavel_telefone)
      setAtiva(c.data.ativa as boolean)
      setF(ficha)
    })
  }, [clienteId])

  if (!f) return <p className="text-sm text-suave">{erro || 'Abrindo a ficha…'}</p>

  const mudar = (chave: keyof Ficha) => ({
    value: f[chave],
    disabled: !podeEditar,
    onChange: (e: { target: { value: string } }) => setF({ ...f, [chave]: e.target.value }),
  })
  const anos = idade(f.nascimento || null)
  const menor = anos !== null && anos < 18

  async function buscarCep() {
    const cep = soDigitos(f!.cep)
    if (cep.length !== 8) return
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`).then((x) => x.json())
      if (r.erro) return setErro('CEP não encontrado.')
      setF({ ...f!, cep, logradouro: r.logradouro || f!.logradouro, bairro: r.bairro || f!.bairro, cidade: r.localidade, uf: r.uf })
      setErro('')
    } catch {
      setErro('Não foi possível consultar o CEP agora. Preencha o endereço à mão.')
    }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setSalvando(true)
    const p = { ...f!, etiquetas: f!.etiquetas.split(',').map((x) => x.trim()).filter(Boolean) }
    const { error } = await supabase!.rpc('salvar_cliente', { p_clinica: clinicaId, p_id: clienteId, p })
    setSalvando(false)
    if (error) return setErro(error.message.startsWith('new row') || error.message.includes('violates') ? 'Confira os dados preenchidos.' : error.message)
    aoFechar(true)
  }

  async function alternarAtiva() {
    const { error } = await supabase!.rpc('ativar_cliente', { p_cliente: clienteId, p_ativa: !ativa })
    if (error) return setErro('Não foi possível alterar a situação da cliente.')
    aoFechar(true)
  }

  return (
    <form onSubmit={salvar} className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button type="button" onClick={() => aoFechar(false)} className={botaoTexto}>← Clientes</button>
          <h2 className="text-2xl font-bold mt-1">{clienteId ? f.nome_social || f.nome : 'Nova cliente'}</h2>
          {clienteId && (
            <p className="text-sm text-suave mt-1">
              {anos !== null ? `${anos} anos · ` : ''}{ativa ? 'Ativa' : 'Inativa'}
            </p>
          )}
        </div>
        {podeEditar && (
          <div className="flex items-center gap-4">
            {clienteId && <button type="button" onClick={alternarAtiva} className={botaoTexto}>{ativa ? 'Inativar' : 'Reativar'}</button>}
            <button className={botaoPrimario} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
          </div>
        )}
      </div>
      <Erro texto={erro} />

      <Secao titulo="Identificação">
        <Campo rotulo="Nome completo *"><input required className={campo} {...mudar('nome')} /></Campo>
        <Campo rotulo="Nome social ou apelido"><input className={campo} {...mudar('nome_social')} /></Campo>
        <Campo rotulo="Data de nascimento"><input type="date" className={campo} {...mudar('nascimento')} /></Campo>
        <Campo rotulo="Gênero">
          <select className={campo} {...mudar('genero')}>
            <option value="">Não informado</option>
            {generos.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </Campo>
        <Campo rotulo="CPF"><input inputMode="numeric" className={campo} {...mudar('cpf')} placeholder="000.000.000-00" /></Campo>
        <Campo rotulo="Profissão"><input className={campo} {...mudar('profissao')} /></Campo>
      </Secao>

      <Secao titulo="Contato">
        <Campo rotulo="WhatsApp *"><input required inputMode="tel" className={campo} {...mudar('whatsapp')} placeholder="(99) 99999-9999" /></Campo>
        <Campo rotulo="Outro telefone"><input inputMode="tel" className={campo} {...mudar('telefone')} /></Campo>
        <Campo rotulo="E-mail"><input type="email" className={campo} {...mudar('email')} /></Campo>
      </Secao>

      {menor && (
        <Secao titulo="Responsável legal (obrigatório para menor de 18 anos)">
          <Campo rotulo="Nome do responsável *"><input required className={campo} {...mudar('responsavel_nome')} /></Campo>
          <Campo rotulo="Telefone do responsável *"><input required inputMode="tel" className={campo} {...mudar('responsavel_telefone')} /></Campo>
          <Campo rotulo="CPF do responsável"><input inputMode="numeric" className={campo} {...mudar('responsavel_cpf')} /></Campo>
        </Secao>
      )}

      <Secao titulo="Endereço">
        <Campo rotulo="CEP"><input inputMode="numeric" className={campo} {...mudar('cep')} onBlur={buscarCep} /></Campo>
        <Campo rotulo="Rua"><input className={campo} {...mudar('logradouro')} /></Campo>
        <Campo rotulo="Número"><input className={campo} {...mudar('numero')} /></Campo>
        <Campo rotulo="Complemento"><input className={campo} {...mudar('complemento')} /></Campo>
        <Campo rotulo="Bairro"><input className={campo} {...mudar('bairro')} /></Campo>
        <Campo rotulo="Cidade"><input className={campo} {...mudar('cidade')} /></Campo>
        <Campo rotulo="UF"><input maxLength={2} className={campo} {...mudar('uf')} /></Campo>
      </Secao>

      <Secao titulo="Origem e observações">
        <Campo rotulo="Como conheceu a clínica">
          <select className={campo} {...mudar('origem')}>
            <option value="">Não informado</option>
            {origens.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Etiquetas (separe por vírgula)"><input className={campo} {...mudar('etiquetas')} placeholder="VIP, Laser, Sensível a dor" /></Campo>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-sm font-medium">Observações</span>
          <textarea rows={3} className={`${campo} h-auto py-2.5`} {...mudar('observacoes')} />
        </label>
      </Secao>
    </form>
  )
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-6">
      <h3 className="font-semibold mb-4">{titulo}</h3>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  )
}
