const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatarMoeda(v: number): string {
  return moeda.format(v);
}

/** Converte 'aaaa-mm-dd' em 'dd/mm/aaaa' sem passar por Date (evita deslocar o dia por fuso). */
export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Idade em anos completos em `hojeIso`, ambos 'aaaa-mm-dd'. */
export function idade(nascimentoIso: string, hojeIso: string): number {
  const [na, nm, nd] = nascimentoIso.split('-').map(Number);
  const [ha, hm, hd] = hojeIso.split('-').map(Number);
  let anos = ha - na;
  if (hm < nm || (hm === nm && hd < nd)) anos -= 1;
  return anos;
}

export function arredondar2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

/** Data de hoje no fuso America/Fortaleza, em 'aaaa-mm-dd'. */
export function hojeFortaleza(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
}
