import { useState, type FormEvent } from 'react'
import { soDigitos, supabase } from '../lib/supabase'
import { botaoPrimario, botaoTexto, campo, Campo, CartaoCentral, Erro } from '../componentes/ui'

export function CriarClinica({ aoTerminar, aoVoltar }: { aoTerminar: () => void; aoVoltar?: () => void }) {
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
    <CartaoCentral titulo="Cadastrar clínica">
      <form onSubmit={enviar} className="space-y-4">
        <Campo rotulo="Nome da clínica">
          <input className={campo} required value={nome} onChange={(e) => setNome(e.target.value)} />
        </Campo>
        <fieldset className="flex gap-5 text-sm">
          <legend className="sr-only">Tipo de documento</legend>
          <label className="flex items-center gap-2"><input type="radio" checked={tipo === 'cnpj'} onChange={() => setTipo('cnpj')} /> CNPJ</label>
          <label className="flex items-center gap-2"><input type="radio" checked={tipo === 'cpf'} onChange={() => setTipo('cpf')} /> CPF (autônoma)</label>
        </fieldset>
        <Campo rotulo={tipo.toUpperCase()}>
          <input className={campo} required inputMode="numeric" value={documento} onChange={(e) => setDocumento(e.target.value)} />
        </Campo>
        <Campo rotulo="WhatsApp da clínica">
          <input className={campo} required inputMode="tel" placeholder="(99) 99999-9999" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
        </Campo>
        <Erro texto={erro} />
        <button className={`${botaoPrimario} w-full`} disabled={enviando}>{enviando ? 'Salvando…' : 'Cadastrar'}</button>
        {aoVoltar && <button type="button" className={`${botaoTexto} w-full`} onClick={aoVoltar}>Voltar</button>}
      </form>
    </CartaoCentral>
  )
}
