// ==========================================
// 🔒 ACESSO À ARMA ESPIRITUAL / FANTASMA NOBRE — lógica pura.
// Nem todo personagem tem uma Arma Espiritual: quem NÃO tem acesso nem enxerga os capítulos dela na
// Ficha Definitiva (só Arsenal Místico e Suprimentos). O Mestre/Co-Mestre concede o acesso por
// personagem (ficha.armaEspiritual.acessoArma). O Mestre sempre vê tudo.
// ==========================================

const CAMPOS_TEXTO = ['nome', 'epiteto', 'cantico', 'danoBase', 'avatarHumano', 'avatarArma'];
const CAMPOS_LISTA = ['passivas', 'runas', 'formas', 'formasVerdadeiras', 'passivasVerdadeira', 'runasVerdadeira', 'passivasFantasma', 'runasFantasma'];

// A Arma Espiritual já foi preenchida? (usado só pra fichas ANTIGAS, sem a flag de acesso: quem já
// tinha uma Arma montada continua com acesso; quem nunca teve, não.)
export function armaEspiritualTemConteudo(arma) {
    if (!arma || typeof arma !== 'object') return false;
    if (CAMPOS_TEXTO.some(c => typeof arma[c] === 'string' && arma[c].trim() !== '')) return true;
    return CAMPOS_LISTA.some(c => Array.isArray(arma[c]) && arma[c].length > 0);
}

// Valor explícito da flag quando existe; senão deriva do conteúdo (fichas antigas).
export function temAcessoArmaEspiritual(ficha) {
    const arma = ficha && ficha.armaEspiritual;
    if (arma && typeof arma.acessoArma === 'boolean') return arma.acessoArma;
    return armaEspiritualTemConteudo(arma);
}

// Quem enxerga os capítulos da Arma Espiritual: o Mestre sempre; o jogador só com acesso.
export function podeVerArmaEspiritual(ficha, isMestre) {
    return !!isMestre || temAcessoArmaEspiritual(ficha);
}

// Capítulos visíveis: sem acesso, só os que não são da Arma Espiritual.
export function filtrarCapitulos(capitulos, idsArma, podeVerArma) {
    return podeVerArma ? capitulos : capitulos.filter(c => !idsArma.includes(c.id));
}

// Aba efetiva: se a escolhida não está disponível (ex.: acesso retirado), cai na primeira visível.
export function resolverAbaVisivel(abaId, capitulosVisiveis) {
    if (capitulosVisiveis.some(c => c.id === abaId)) return abaId;
    return capitulosVisiveis.length > 0 ? capitulosVisiveis[0].id : abaId;
}

// ==========================================
// ⚜️ SELOS DO RELICÁRIO — o que o Mestre/Co-Mestre libera em cada personagem.
// Arma Espiritual (acessoArma), Forma Verdadeira (acessoVerdadeira, nasce liberada: ausente = sim)
// e Fantasma Nobre (acessoFantasma, nasce selado). Verdadeira e Fantasma só valem com a Arma liberada.
// ==========================================
export const SELOS_RELICARIO = [
    { id: 'arma', campo: 'acessoArma', label: 'Arma Espiritual', icon: '🗡️' },
    { id: 'verdadeira', campo: 'acessoVerdadeira', label: 'Forma Verdadeira', icon: '👑' },
    { id: 'fantasma', campo: 'acessoFantasma', label: 'Fantasma Nobre', icon: '⚜️' },
];

export function lerSelosRelicario(ficha) {
    const arma = (ficha && ficha.armaEspiritual) || {};
    return {
        arma: temAcessoArmaEspiritual(ficha),
        verdadeira: arma.acessoVerdadeira !== false,
        fantasma: !!arma.acessoFantasma,
    };
}

// O jogador enxerga o Fantasma Nobre só com a Arma E o selo do Fantasma liberados.
export function temAcessoFantasmaNobre(ficha) {
    const s = lerSelosRelicario(ficha);
    return s.arma && s.fantasma;
}

// ==========================================
// 📚 PARTES DO RELICÁRIO: Arma Espiritual, Fantasma Nobre e Arsenal & Suprimentos (cada uma com os seus capítulos).
// ==========================================
export const PARTES_RELICARIO = [
    { id: 'arma', label: 'Arma Espiritual', icon: '🗡️', selo: 'arma', capitulos: ['altar', 'passivas', 'formas', 'verdadeiras'] },
    { id: 'fantasma', label: 'Fantasma Nobre', icon: '⚜️', selo: 'fantasma', capitulos: ['fantasma'] },
    { id: 'arsenal', label: 'Arsenal & Suprimentos', icon: '🎒', selo: null, capitulos: ['arsenal', 'suprimentos'] },
];

// Partes que aparecem: o Mestre vê todas; o jogador vê a Arma com o selo dela, o Fantasma com os dois selos, e sempre o Arsenal.
export function partesVisiveisRelicario(ficha, isMestre) {
    return PARTES_RELICARIO.filter(p => {
        if (isMestre || p.id === 'arsenal') return true;
        if (p.id === 'arma') return temAcessoArmaEspiritual(ficha);
        if (p.id === 'fantasma') return temAcessoFantasmaNobre(ficha);
        return false;
    });
}

// A parte está selada para o jogador? (o Mestre vê, mas com o cadeado à mostra)
export function parteSeladaParaJogador(parte, ficha) {
    if (!parte || !parte.selo) return false;
    return parte.id === 'fantasma' ? !temAcessoFantasmaNobre(ficha) : !temAcessoArmaEspiritual(ficha);
}

export function parteDoCapitulo(capituloId) {
    const p = PARTES_RELICARIO.find(x => x.capitulos.includes(capituloId));
    return p ? p.id : null;
}
