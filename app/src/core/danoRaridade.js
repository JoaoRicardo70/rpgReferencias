// ==========================================
// 🎲 DANO PADRÃO POR RARIDADE — lógica pura. O dado que uma arma rola por padrão, definido pelo Mestre da mesa. Vale como ponto de
// partida ao forjar no Arsenal, no Catálogo de Itens, na Forja, nas criações da Sexta-Feira e nos NPCs; qualquer arma pode fugir dele.
// As chaves são as raridades do Arsenal (components/arsenal/ArsenalFormContext.jsx > RARIDADES).
// ==========================================
export const DADOS_POR_RARIDADE = {
    comum: { qtd: 50, faces: 4 },
    rara: { qtd: 75, faces: 5 },
    'avançada': { qtd: 100, faces: 4 },
    lendaria: { qtd: 125, faces: 4 },
    'lendaria (Longuinus)': { qtd: 250, faces: 4 }, // as 13 Longinus
    espiritual: { qtd: 250, faces: 4 },
    'fantasma nobre': { qtd: 250, faces: 8 },
};
export const RARIDADES_PADRAO = Object.keys(DADOS_POR_RARIDADE);
export const ROTULO_RARIDADE = {
    comum: 'Comum', rara: 'Rara', 'avançada': 'Avançada', lendaria: 'Lendária', 'lendaria (Longuinus)': 'Lendária (Longinus)', espiritual: 'Espiritual', 'fantasma nobre': 'Fantasma Nobre',
};

const simples = (t) => String(t ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// "Lendária", "raro", "Lendaria (Longuinus)" → a chave do Arsenal; '' quando não é uma delas.
export function chaveDaRaridade(raridade) {
    const t = simples(raridade);
    if (!t) return '';
    if (/longu?inus/.test(t)) return 'lendaria (Longuinus)';
    const sem = t.replace(/o$/, 'a');
    return RARIDADES_PADRAO.find(r => simples(r) === t || simples(r) === sem) || '';
}

// Dado padrão da raridade; desconhecida ou vazia conta como comum.
export const dadoPadrao = (raridade) => ({ ...DADOS_POR_RARIDADE[chaveDaRaridade(raridade) || 'comum'] });
export const textoDadoPadrao = (raridade) => { const d = dadoPadrao(raridade); return `${d.qtd}d${d.faces}`; };
export const resumoDosPadroes = () => RARIDADES_PADRAO.map(r => `${ROTULO_RARIDADE[r]} ${textoDadoPadrao(r)}`).join(', ');

// Trocar a raridade troca o dado só quando ele ainda é um padrão (ou o 1d20 antigo, ou vazio): um dado escolhido à mão fica.
export function dadoAoTrocarRaridade({ qtd, faces, nova }) {
    const q = parseInt(qtd, 10);
    const f = parseInt(faces, 10);
    const ehPadrao = !(q > 0) || !(f > 0) || (q === 1 && f === 20) || RARIDADES_PADRAO.some(r => DADOS_POR_RARIDADE[r].qtd === q && DADOS_POR_RARIDADE[r].faces === f);
    return ehPadrao ? dadoPadrao(nova) : { qtd: q, faces: f };
}

// 🗡️ As relíquias do Relicário (ficha.armaEspiritual / ficha.fantasmaNobre) e o 3º estágio, que já é Fantasma Nobre.
export const dadoPadraoDaReliquia = (chave) => textoDadoPadrao(chave === 'fantasmaNobre' || chave === 'fantasma' ? 'fantasma nobre' : 'espiritual');
