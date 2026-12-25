// ==========================================
// 🔂 GOLPE REPETIDO — lógica pura. Efeito `golpe_repetido` de quem DEFENDE (propriedade BASE; o valor é quantas desvantagens): quem repete contra
// ele um golpe que já tentou nesta luta rola com desvantagem ("a postura já conhece este golpe").
// "O mesmo golpe" = as mesmas Habilidades de Ataque/Infusão, Técnicas e arma em uso (as Formas ligadas não contam). A assinatura vai no Acerto do
// Feed como um código, sem revelar nomes; a memória é o próprio Feed, então um golpe que já saiu dele deixa de contar.
// ==========================================
import { fontesDoGolpe } from './fontesDoGolpe.js';
import { armaVirtualDaArmaEspiritual } from './armaEspiritualDano.js';
import { montarContextoDeCombate, condicoesDoGolpe, valoresDeEfeitos } from './efeitosCondicionais.js';

export const ATRIBUTO_GOLPE_REPETIDO = 'golpe_repetido';
export const LIMITE_GOLPE_REPETIDO = 10;
const VALIDADE_MS = 3 * 60 * 60 * 1000; // uma sessão: o Feed pode guardar golpes de outro dia

const lista = (v) => (Array.isArray(v) ? v : []);
const chave = (n) => String(n || '').trim().toLowerCase();

function codigo(texto) {
    let h = 5381;
    for (let i = 0; i < texto.length; i++) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0;
    return h.toString(36);
}

export function assinaturaDoGolpe(ficha) {
    if (!ficha || typeof ficha !== 'object') return '';
    const { poderes, tecnicas } = fontesDoGolpe(ficha);
    const partes = [
        ...poderes.filter(p => (p.uso === 'ataque' || p.uso === 'infusao')).map(p => `p${p.id}`),
        ...tecnicas.map(m => `t${m.id}`),
        ...lista(ficha.inventario).filter(i => i && i.equipado && i.tipo === 'arma').map(i => `a${i.id}`),
        // ⚔️ A Arma Espiritual equipada também muda o golpe (equipar/desequipar = golpe novo para quem já defendeu).
        ...(armaVirtualDaArmaEspiritual(ficha) ? ['aarma_espiritual'] : []),
    ].sort();
    return codigo(partes.join('|') || 'desarmado');
}

// Desvantagens que `alvo` (com a ficha `fichaAlvo`) impõe a este golpe de `atacante` (`fichaAtacante`: para as condições golpe_*). 0 = golpe novo ou alvo sem o efeito.
export function desvantagemPorRepetir({ fichaAlvo, alvo, atacante, fichaAtacante = null, assinatura, feed, agora = Date.now() }) {
    if (!fichaAlvo || !assinatura || !(Number(fichaAlvo.iniciativa) > 0)) return 0;
    const valor = Math.max(0, ...valoresDeEfeitos(fichaAlvo, ATRIBUTO_GOLPE_REPETIDO, { contexto: { ...montarContextoDeCombate(fichaAlvo), ...(fichaAtacante ? condicoesDoGolpe(fichaAtacante) : {}) } }).map(v => Math.floor(v)));
    if (!(valor > 0)) return 0;
    const jaTentou = lista(feed).some(f => f && f.tipo === 'acerto' && f.assinaturaGolpe === assinatura && chave(f.nome) === chave(atacante)
        && agora - (Number(f.ts) || 0) < VALIDADE_MS && Object.values(f.alvosArea || {}).some(a => a && !a.cancelado && chave(a.nome) === chave(alvo)));
    return jaTentou ? Math.min(LIMITE_GOLPE_REPETIDO, valor) : 0;
}
