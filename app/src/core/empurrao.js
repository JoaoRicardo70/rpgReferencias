// ==========================================
// 👊 EMPURRÃO — Poderes e Habilidades podem ter `empurrao: N` (casas). Ao acertar alguém, o app cria um PEDIDO em
// `cenario.empurroes[id]`; o Mestre o vê no Mapa com o arremesso já montado (core/obstaculos.js) e confirma.
// ==========================================
export const EMPURRAO_MAXIMO = 30; // casas (o Mapa tem 30)
export const LIMITE_PEDIDOS = 30; // um golpe em área pede um por alvo

// ---------- o que a Técnica define (poder.arremesso / habilidade.arremesso) ----------
export const DIFICULDADE_DE_TECNICA = 3; // técnica feita para empurrar/puxar é mais difícil de resistir que um golpe comum
export const DIFICULDADE_MAXIMA = 30;
export const ATRIBUTOS_DO_ARREMESSO = [
    ['forca', 'Força'], ['destreza', 'Destreza'], ['constituicao', 'Constituição'], ['stamina', 'Stamina'],
    ['sabedoria', 'Sabedoria'], ['inteligencia', 'Inteligência'], ['energiaEsp', 'Energia Esp.'], ['carisma', 'Carisma'],
];
export const TIPOS_REQUISITO = [
    { id: 'dominio', rotulo: 'Domínio em (nível mínimo)' },
    { id: 'atributo', rotulo: 'Atributo mínimo' },
    { id: 'tecnica', rotulo: 'Técnica ou Habilidade chamada' },
];
const atributoValido = (a) => ATRIBUTOS_DO_ARREMESSO.some(([id]) => id === a);

// Só o que foi preenchido; null = tudo padrão.
export function normalizarTecnica(t) {
    if (!t || typeof t !== 'object') return null;
    const r = {};
    if (t.puxa) r.puxa = true;
    if (atributoValido(t.atq)) r.atq = t.atq;
    if (atributoValido(t.def)) r.def = t.def;
    if (t.dif !== '' && t.dif !== null && t.dif !== undefined && Number.isFinite(Number(t.dif))) r.dif = Math.min(DIFICULDADE_MAXIMA, Math.max(0, Math.floor(Number(t.dif))));
    const q = t.req;
    if (q && TIPOS_REQUISITO.some(x => x.id === q.tipo)) {
        const nome = String(q.nome || '').trim().slice(0, 60);
        const valor = Math.max(0, Math.floor(Number(q.valor) || 0));
        if (q.tipo === 'atributo' && atributoValido(nome) && valor > 0) r.req = { tipo: q.tipo, nome, valor };
        if (q.tipo === 'dominio' && nome) r.req = { tipo: q.tipo, nome, valor: valor || 1 };
        if (q.tipo === 'tecnica' && nome) r.req = { tipo: q.tipo, nome };
    }
    return Object.keys(r).length > 0 ? r : null;
}

export function descreverRequisito(req) {
    if (!req) return '';
    if (req.tipo === 'dominio') return `Domínio em ${req.nome} ${req.valor}+`;
    if (req.tipo === 'atributo') return `${ATRIBUTOS_DO_ARREMESSO.find(([id]) => id === req.nome)?.[1] || req.nome} ${req.valor}+`;
    return req.nome;
}

export function normalizarEmpurrao(v) {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n > 0 ? Math.min(EMPURRAO_MAXIMO, n) : 0;
}

// O maior empurrão entre as fontes de um golpe: { casas, nome } ou null. Empurrões não se somam.
export function maiorEmpurrao(fontes) {
    return (Array.isArray(fontes) ? fontes : []).reduce((melhor, f) => {
        const casas = normalizarEmpurrao(f?.empurrao);
        return casas > (melhor?.casas || 0) ? { casas, nome: String(f.nome || 'Golpe'), ...(f.arremesso ? { tecnica: f.arremesso } : {}) } : melhor;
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
