// ==========================================
// ⏱️ DANO ADIADO — lógica pura, sem imports. Parte de um golpe que volta no começo do PRÓXIMO turno de quem o sofreu ("Ao acertar" >
// repetirDanoAlvo; ex.: relâmpago crítico). Fica em ficha.combate.danosAdiados = [{ valor, origem }], em pontos de golpe, já depois das
// reduções. Cada um age uma vez; o fim da luta limpa o que sobrou.
// ==========================================
export const CAMINHO_DANOS_ADIADOS = 'combate/danosAdiados';
export const LIMITE_DANOS_ADIADOS = 20;

export function danosAdiados(ficha) {
    const bruto = ficha && ficha.combate && ficha.combate.danosAdiados;
    return (bruto && typeof bruto === 'object' ? Object.values(bruto) : []).filter(d => d && Number(d.valor) > 0)
        .map(d => ({ valor: Math.floor(Number(d.valor)), origem: String(d.origem || '').slice(0, 80) }));
}

// Lista nova com mais um (a mais antiga sai quando enche).
export function somarDanoAdiado(ficha, valor, origem = '') {
    const v = Math.floor(Number(valor) || 0);
    const lista = danosAdiados(ficha);
    return v > 0 ? [...lista, { valor: v, origem: String(origem).slice(0, 80) }].slice(-LIMITE_DANOS_ADIADOS) : lista;
}

// Tira todos do rascunho e devolve o que cobrar agora: { total, texto }.
export function cobrarDanosAdiados(ficha) {
    const lista = danosAdiados(ficha);
    if (!ficha || !ficha.combate || ficha.combate.danosAdiados === undefined || ficha.combate.danosAdiados === null) return { total: 0, texto: '' };
    ficha.combate.danosAdiados = null;
    const total = lista.reduce((t, d) => t + d.valor, 0);
    const origens = [...new Set(lista.map(d => d.origem).filter(Boolean))].join(', ');
    return { total, texto: total > 0 ? `⏱️ O golpe anterior volta${origens ? ` (${origens})` : ''}: -${total.toLocaleString('pt-BR')}` : '' };
}
