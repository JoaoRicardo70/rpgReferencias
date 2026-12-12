// ==========================================
// 👊 EMPURRÃO — Poderes e Habilidades podem ter `empurrao: N` (casas). Ao acertar alguém, o app cria um PEDIDO em
// `cenario.empurroes[id]`; o Mestre o vê no Mapa com o arremesso já montado (core/obstaculos.js) e confirma.
// ==========================================
export const EMPURRAO_MAXIMO = 30; // casas (o Mapa tem 30)
export const LIMITE_PEDIDOS = 30; // um golpe em área pede um por alvo

export function normalizarEmpurrao(v) {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n > 0 ? Math.min(EMPURRAO_MAXIMO, n) : 0;
}

// O maior empurrão entre as fontes de um golpe: { casas, nome } ou null. Empurrões não se somam.
export function maiorEmpurrao(fontes) {
    return (Array.isArray(fontes) ? fontes : []).reduce((melhor, f) => {
        const casas = normalizarEmpurrao(f?.empurrao);
        return casas > (melhor?.casas || 0) ? { casas, nome: String(f.nome || 'Golpe') } : melhor;
    }, null);
}

// Para onde o alvo voa: `casas` adiante, na linha que vai do atacante até ele. null se não dá para saber a direção.
export function destinoDoEmpurrao(posAtacante, posAlvo, casas) {
    if (!posAtacante || !posAlvo) return null;
    const dx = posAlvo.x - posAtacante.x;
    const dy = posAlvo.y - posAtacante.y;
    const distancia = Math.hypot(dx, dy);
    const n = normalizarEmpurrao(casas);
    if (!(distancia > 0) || !n) return null;
    return { x: Math.round(posAlvo.x + (dx / distancia) * n), y: Math.round(posAlvo.y + (dy / distancia) * n) };
}

export function posicaoDaFicha(ficha, cenaId) {
    const p = ficha?.posicoes?.[cenaId] || (ficha?.posicao && (ficha.posicao.cenaId || 'default') === cenaId ? ficha.posicao : null);
    return p && p.x !== undefined ? { x: Number(p.x), y: Number(p.y), z: Number(p.z) || 0 } : null;
}

// Pedidos pendentes de uma cena, do mais antigo ao mais novo.
export function listarPedidos(cenario, cenaId) {
    return Object.values(cenario?.empurroes || {})
        .filter(p => p && p.id && p.alvo && p.cenaId === cenaId && normalizarEmpurrao(p.casas))
        .sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
}
