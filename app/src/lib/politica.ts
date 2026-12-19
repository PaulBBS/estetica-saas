/** Campos da clínica usados para descrever a política à cliente. */
export type Politica = {
  sinal_percentual: number
  sinal_prazo_minutos: number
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
  politica_cancelamento: string | null
}

export function reais(centavos: number) {
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function duracao(minutos: number) {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h && m) return `${h}h${String(m).padStart(2, '0')}`
  if (h) return h === 1 ? '1 hora' : `${h} horas`
  return `${m} minutos`
}

/** Texto em português simples, como a cliente vê antes de confirmar o horário. */
export function resumoPolitica(p: Politica): string[] {
  const linhas: string[] = []
  const momentos = [p.paga_no_atendimento && 'no dia do atendimento', p.vende_pacote && 'em pacote antecipado'].filter(Boolean)
  linhas.push(`Você pode pagar ${momentos.join(' ou ')}.`)
  if (p.sinal_percentual > 0) {
    linhas.push(`Para garantir o horário, pague um sinal de ${p.sinal_percentual}% do valor em até ${duracao(p.sinal_prazo_minutos)}.`)
  }
  if (p.cancelamento_prazo_minutos > 0) {
    linhas.push(`Cancele ou remarque sem custo até ${duracao(p.cancelamento_prazo_minutos)} antes do horário.`)
  } else {
    linhas.push('Você pode cancelar ou remarcar sem custo até o horário marcado.')
  }
  if (p.sinal_percentual > 0 && p.cancelamento_prazo_minutos > 0) {
    const destino = { credito: 'vira crédito para outro horário', devolve: 'é devolvido', perde: 'não é devolvido' }[p.cancelamento_tardio_sinal]
    linhas.push(`Depois desse prazo, o sinal ${destino}.`)
  }
  const falta: string[] = []
  if (p.sinal_percentual > 0 && p.falta_perde_sinal) falta.push('o sinal não é devolvido')
  if (p.vende_pacote && p.falta_desconta_pacote) falta.push('a sessão do pacote é descontada')
  if (p.falta_taxa_tipo === 'fixa' && p.falta_taxa_centavos) falta.push(`é cobrada uma taxa de ${reais(p.falta_taxa_centavos)} no próximo atendimento`)
  if (p.falta_taxa_tipo === 'percentual' && p.falta_taxa_percentual) falta.push(`é cobrada uma taxa de ${p.falta_taxa_percentual}% do serviço no próximo atendimento`)
  linhas.push(falta.length ? `Se faltar sem avisar, ${falta.join(', ')}.` : 'Se faltar sem avisar, a falta fica registrada.')
  if (p.estorno_cartao_desconta_taxa) {
    linhas.push('Pagamentos no cartão devolvidos depois do prazo de cancelamento da administradora têm a taxa do cartão descontada.')
  }
  if (p.politica_cancelamento) linhas.push(p.politica_cancelamento)
  return linhas
}
