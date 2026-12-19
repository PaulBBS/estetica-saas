import { useEffect, useState } from 'react'
import { nomeDoPapel, supabase, type Papel } from '../lib/supabase'
import { Icone, type NomeIcone } from '../componentes/Icone'
import { ConfigClinica } from './ConfigClinica'
import { Usuarios } from './Usuarios'
import { Clientes } from './Clientes'
import { Cadastros } from './Cadastros'
import { Agenda } from './Agenda'

export type MinhaClinica = { id: string; nome_fantasia: string; papel: Papel }

type Registro = { id: number; tabela: string; acao: string; feito_em: string }

type Tela = 'inicio' | 'clinica' | 'usuarios' | 'clientes' | 'cadastros' | 'agenda'

const menuLateral: { nome: string; icone: NomeIcone; tela?: Tela }[] = [
  { nome: 'Início', icone: 'inicio', tela: 'inicio' },
  { nome: 'Agenda', icone: 'agenda', tela: 'agenda' },
  { nome: 'Clientes', icone: 'clientes', tela: 'clientes' },
  { nome: 'Serviços e equipe', icone: 'servicos', tela: 'cadastros' },
  { nome: 'Financeiro', icone: 'financeiro' },
  { nome: 'Configurações da clínica', icone: 'configuracoes', tela: 'clinica' },
  { nome: 'Usuários e acessos', icone: 'acessos', tela: 'usuarios' },
]

const secoes = ['Agenda', 'Clientes', 'Serviços', 'Equipe e salas', 'Caixa', 'Pacotes']
const atalhos = ['Agendar', 'Nova cliente', 'Receber', 'Vender pacote', 'Lembrete', 'Abrir caixa', 'Anamnese', 'Relatórios']

const nomeDaTabela: Record<string, string> = {
  clinicas: 'Dados da clínica',
  horarios_funcionamento: 'Horário de funcionamento',
  dias_fechados: 'Dias fechados',
  acessos: 'Acesso de usuário',
  convites: 'Convite',
  clientes: 'Cadastro de cliente',
  clientes_contato: 'Contato de cliente',
  profissionais: 'Profissional',
  salas: 'Sala',
  servicos: 'Serviço',
  agendamentos: 'Agendamento',
}
const nomeDaAcao: Record<string, string> = { INSERT: 'criado', UPDATE: 'alterado', DELETE: 'removido' }

/** Tela inicial no visual aprovado em 09/12. Números aparecem conforme cada módulo fica pronto. */
export function Inicio({ clinicas, email, meuId, aoCadastrar }: { clinicas: MinhaClinica[]; email: string; meuId: string; aoCadastrar: () => void }) {
  const [atualId, setAtualId] = useState(clinicas[0].id)
  const atual = clinicas.find((c) => c.id === atualId) ?? clinicas[0]
  const [historico, setHistorico] = useState<Registro[] | null>(null)
  const [tela, setTela] = useState<Tela>('inicio')

  useEffect(() => {
    if (atual.papel !== 'dono') return setHistorico([])
    supabase!
      .from('log_alteracoes')
      .select('id, tabela, acao, feito_em')
      .eq('clinica_id', atual.id)
      .order('feito_em', { ascending: false })
      .limit(5)
      .then(({ data }) => setHistorico((data as Registro[]) ?? []))
  }, [atual.id, atual.papel])

  const primeiroNome = email.split('@')[0]

  return (
    <div className="min-h-screen flex">
      <div className="w-full min-h-screen bg-painel flex flex-wrap">
        <nav aria-label="Menu principal" className="flex flex-[1_1_280px] max-w-[300px] min-w-0">
          <div className="w-16 bg-primaria flex flex-col items-center gap-3.5 py-5">
            <div className="h-10 w-10 rounded-xl bg-white text-primaria font-bold flex items-center justify-center">E</div>
            {menuLateral.filter((m) => m.tela !== 'usuarios' || atual.papel === 'dono').map((m, i) => (
              <button key={m.nome} aria-label={m.nome} title={m.tela ? m.nome : `${m.nome}: em breve`} disabled={!m.tela}
                aria-current={m.tela === tela ? 'page' : undefined} onClick={() => m.tela && setTela(m.tela)}
                className={`h-11 w-11 rounded-xl flex items-center justify-center ${i === 0 ? 'mt-4 ' : ''}${m.tela === tela ? 'bg-white/20 text-white' : 'text-[#dcebfa] hover:bg-white/10 disabled:opacity-50'}`}>
                <Icone nome={m.icone} />
              </button>
            ))}
            <div className="flex-1" />
            <button aria-label="Sair" onClick={() => supabase!.auth.signOut()} className="h-11 w-11 rounded-xl text-[#dcebfa] hover:bg-white/10 flex items-center justify-center">
              <Icone nome="sair" />
            </button>
          </div>
          <div className="flex-1 min-w-0 bg-white px-5 py-7 flex flex-col gap-1.5">
            {clinicas.length > 1 ? (
              <label className="block">
                <span className="sr-only">Clínica</span>
                <select value={atual.id} onChange={(e) => setAtualId(e.target.value)} className="w-full text-lg font-bold bg-transparent outline-none">
                  {clinicas.map((c) => <option key={c.id} value={c.id}>{c.nome_fantasia}</option>)}
                </select>
              </label>
            ) : (
              <h2 className="text-lg font-bold">{atual.nome_fantasia}</h2>
            )}
            <p className="text-[13px] text-suave mb-4">{nomeDoPapel[atual.papel]}</p>
            {secoes.map((s) => (
              <span key={s} className="flex justify-between rounded-[10px] px-3 py-2.5 text-sm text-suave">
                {s}<span className="text-xs">em breve</span>
              </span>
            ))}
            <div className="flex-1 min-h-6" />
            {atual.papel === 'dono' && (
              <button onClick={aoCadastrar} className="text-left rounded-xl bg-[#f1f6fc] p-4 text-[13px] font-semibold text-primaria">Cadastrar outra clínica</button>
            )}
            <button onClick={() => setTela('agenda')} className="mt-3 h-11 rounded-xl bg-primaria text-white text-sm font-semibold hover:bg-primaria-escura">+ Novo agendamento</button>
          </div>
        </nav>

        <main className="flex-[999_1_560px] min-w-0 p-7 flex flex-col gap-6">
          {tela === 'agenda' ? <Agenda key={atual.id} clinicaId={atual.id} papel={atual.papel} />
          : tela === 'cadastros' ? <Cadastros key={atual.id} clinicaId={atual.id} papel={atual.papel} />
          : tela === 'clientes' ? <Clientes key={atual.id} clinicaId={atual.id} papel={atual.papel} />
          : tela === 'clinica' ? <ConfigClinica key={atual.id} clinicaId={atual.id} papel={atual.papel} />
          : tela === 'usuarios' && atual.papel === 'dono' ? <Usuarios key={atual.id} clinicaId={atual.id} nomeClinica={atual.nome_fantasia} meuId={meuId} /> : <>
          <div className="flex flex-wrap gap-4 items-center justify-between">
            <label className="flex-[1_1_320px] max-w-[460px] flex items-center gap-2.5 h-11 rounded-xl border border-linha bg-white px-3.5 text-suave">
              <Icone nome="busca" tamanho={16} />
              <span className="sr-only">Buscar</span>
              <input placeholder="Buscar cliente, serviço ou telefone…" className="flex-1 bg-transparent text-sm text-texto outline-none" />
            </label>
            <div className="flex items-center gap-4">
              <button aria-label="Notificações" className="h-11 w-11 flex items-center justify-center text-suave"><Icone nome="sino" /></button>
              <span className="text-[15px] font-semibold">Olá, {primeiroNome}</span>
            </div>
          </div>

          <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
            <Indicador titulo="Faturamento do mês" destaque />
            <Indicador titulo="Ocupação da agenda" />
            <Indicador titulo="Atendimentos hoje" />
          </div>

          <section className="flex flex-col gap-3.5">
            <h3 className="text-lg font-bold">Acesso rápido</h3>
            <div className="grid gap-3.5 grid-cols-[repeat(auto-fill,minmax(74px,1fr))]">
              {atalhos.map((a) => (
                <button key={a} disabled title="Disponível quando o módulo estiver pronto" className="flex flex-col items-center gap-2 opacity-60">
                  <span className="h-14 w-14 rounded-2xl bg-white shadow-[0_2px_8px_rgba(31,42,55,0.06)] flex items-center justify-center">
                    <span className="h-7 w-7 rounded-lg bg-primaria-clara" />
                  </span>
                  <span className="text-xs">{a}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-3.5">
            <h3 className="text-lg font-bold">Agenda de hoje</h3>
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-suave">Abra a <button className="font-semibold text-primaria" onClick={() => setTela('agenda')}>Agenda</button> para ver e marcar os atendimentos do dia.</div>
          </section>
          </>}
        </main>

        {tela === 'inicio' && <aside className="flex-[1_1_280px] max-w-[320px] min-w-0 bg-white px-5 py-7 flex flex-col gap-4">
          <h3 className="text-xl font-bold">Atividade</h3>
          {atual.papel !== 'dono' && <p className="text-sm text-suave">O histórico de alterações é visível só para o dono.</p>}
          {historico?.length === 0 && atual.papel === 'dono' && <p className="text-sm text-suave">Nenhuma alteração ainda.</p>}
          <ol className="border-l-2 border-[#e3ecf6] ml-1.5">
            {historico?.map((r) => (
              <li key={r.id} className="relative pl-[18px] pb-5">
                <span className="absolute -left-[7px] top-1 h-3 w-3 rounded-full border-2 border-primaria bg-white" />
                <div className="text-xs font-semibold text-primaria">
                  {new Date(r.feito_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </div>
                <div className="text-sm font-semibold mt-1">{nomeDaTabela[r.tabela] ?? r.tabela} {nomeDaAcao[r.acao] ?? ''}</div>
              </li>
            ))}
          </ol>
        </aside>}
      </div>
    </div>
  )
}

function Indicador({ titulo, destaque }: { titulo: string; destaque?: boolean }) {
  return (
    <div className={`rounded-2xl p-5 flex flex-col gap-1.5 ${destaque ? 'bg-primaria text-white' : 'bg-white'}`}>
      <span className={`text-[13px] ${destaque ? 'text-[#dcebfa]' : 'text-suave'}`}>{titulo}</span>
      <strong className="text-2xl">—</strong>
      <span className={`text-xs ${destaque ? 'text-[#dcebfa]' : 'text-suave'}`}>disponível com o módulo correspondente</span>
    </div>
  )
}
