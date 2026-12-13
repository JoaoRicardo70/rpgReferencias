// ==========================================
// 🔮 HUD 3D, etapa (b): as esferas do Mestre no canto da tela cheia (components/mapa/MapaEsferasMestre.jsx).
// Cada esfera abre um painel com ferramentas que já existem na barra do Mestre do Mapa. Lógica pura aqui.
// ==========================================

// Ícones (traços SVG 24×24) do mockup do HUD.
export const ESFERAS_MESTRE = [
    { id: 'npcs', nome: 'NPCs e monstros', icone: 'M5 10a7 7 0 0 1 14 0v4l2 4H3l2-4zM9 11h.01M15 11h.01' },
    { id: 'efeitos', nome: 'Efeitos e zonas', icone: 'M12 2l2.5 6.5L21 9l-5 4.5L17.5 21 12 17l-5.5 4L8 13.5 3 9l6.5-.5z' },
    { id: 'estruturas', nome: 'Estruturas e arremesso', icone: 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6' },
    { id: 'cenas', nome: 'Cenas', icone: 'M4 5h16v14H4zM4 9h16M9 5l-2 4M15 5l-2 4' },
    { id: 'visibilidade', nome: 'Visibilidade', icone: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z' },
    { id: 'combate', nome: 'Combate', icone: 'M4 20l7-7M14 4l6 6-8 8-6-6zM20 20l-7-7' },
    { id: 'feed', nome: 'Feed de combate', icone: 'M4 6h16M4 12h16M4 18h10' },
];

export const esferaPorId = (id) => ESFERAS_MESTRE.find(e => e.id === id) || null;

// Clicar na esfera aberta fecha; em outra, troca.
export const proximaEsfera = (aberta, clicada) => (aberta === clicada ? '' : clicada);

// A ficha está nesta cena? Mesma regra do painel de Iniciativa: posicoes[cenaId] (novo) ou posicao.cenaId (antigo).
export function estaNaCena(ficha, cenaId) {
    if (!ficha) return false;
    if (ficha.posicoes && ficha.posicoes[cenaId]) return true;
    return !!(ficha.posicao && (ficha.posicao.cenaId || 'default') === cenaId);
}

// Quem está na cena, em ordem alfabética, marcando quem está oculto dos jogadores.
export function entidadesDaCena(jogadores, cenaId, tokensOcultos = []) {
    const ocultos = new Set(Array.isArray(tokensOcultos) ? tokensOcultos : []);
    return Object.entries(jogadores || {})
        .filter(([, f]) => estaNaCena(f, cenaId))
        .map(([nome]) => ({ nome, oculto: ocultos.has(nome) }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Nova lista de tokens ocultos depois de esconder/mostrar `nome` (sem repetir). Lista vazia vira null (apaga o campo).
export function alternarTokenOculto(tokensOcultos, nome) {
    const lista = Array.isArray(tokensOcultos) ? tokensOcultos.filter(Boolean) : [];
    const nova = lista.includes(nome) ? lista.filter(t => t !== nome) : [...lista, nome];
    return nova.length > 0 ? nova : null;
}
