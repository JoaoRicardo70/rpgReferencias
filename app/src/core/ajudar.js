// ==========================================
// 🤝 AJUDAR — lógica pura. Uma Ação para ajudar um aliado a atacar um inimigo: o próximo Acerto do aliado contra AQUELE inimigo
// rola com +1 vantagem por ajuda. Fica na ficha de quem foi ajudado: ficha.combate.ajudas = [{ de, alvo, restam }].
// Quem ajuda precisa estar a 1 quadrado do inimigo. Efeito `ajudar_bonus` (BASE; o valor é o alcance em quadrados, ex.: 6 = 9 m):
// Ajudar custa Ação Bônus e alcança mais longe (Mestre em Táticas).
// A ajuda acaba ao ser usada, no fim do combate, no descanso ou depois do próximo turno inteiro do aliado.
// ==========================================
export const ALCANCE_AJUDAR = 1;
export const LIMITE_AJUDAS = 5;
const TURNOS_DA_AJUDA = 2; // cai 1 no começo de cada turno do aliado: vale até o fim do próximo turno dele

const chave = (n) => String(n || '').replace(/[.#$[\]/]/g, '_').trim().toLowerCase();
export const mesmoPersonagem = (a, b) => !!chave(a) && chave(a) === chave(b);

export function ajudasDaFicha(ficha) {
    const bruto = ficha && ficha.combate && ficha.combate.ajudas;
    const lista = Array.isArray(bruto) ? bruto : (bruto && typeof bruto === 'object' ? Object.values(bruto) : []);
    return lista.filter(a => a && a.de && a.alvo && Number(a.restam) > 0)
        .map(a => ({ de: String(a.de), alvo: String(a.alvo), restam: Math.min(TURNOS_DA_AJUDA, Math.floor(Number(a.restam))) }))
        .slice(-LIMITE_AJUDAS);
}

export const ajudasContra = (ficha, nomeAlvo) => ajudasDaFicha(ficha).filter(a => mesmoPersonagem(a.alvo, nomeAlvo));

// Lista nova com a ajuda somada (a mesma pessoa contra o mesmo inimigo renova, não empilha).
export function somarAjuda(ficha, { de, alvo }) {
    const outras = ajudasDaFicha(ficha).filter(a => !(mesmoPersonagem(a.de, de) && mesmoPersonagem(a.alvo, alvo)));
    return [...outras, { de: String(de), alvo: String(alvo), restam: TURNOS_DA_AJUDA }].slice(-LIMITE_AJUDAS);
}

// Lista sem as ajudas contra `nomeAlvo` (o ataque foi feito).
export const ajudasDepoisDoAtaque = (ficha, nomeAlvo) => ajudasDaFicha(ficha).filter(a => !mesmoPersonagem(a.alvo, nomeAlvo));

// Começo do turno do dono. A lista vazia fica gravada para o servidor receber a limpeza. Devolve quantas havia.
export function passarTurnoDasAjudas(ficha) {
    if (!ficha || !ficha.combate || !ficha.combate.ajudas) return 0;
    const antes = ajudasDaFicha(ficha);
    ficha.combate.ajudas = antes.map(a => ({ ...a, restam: a.restam - 1 })).filter(a => a.restam > 0);
    return antes.length;
}

export function zerarAjudas(ficha) {
    if (ficha && ficha.combate && ficha.combate.ajudas) delete ficha.combate.ajudas;
}

export const textoAjudaRecebida = (a) => `🤝 ${a.de} ajuda contra ${a.alvo}: +1 vantagem no próximo ataque`;
