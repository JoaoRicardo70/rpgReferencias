// ==========================================
// 🌀 EXPANSÃO DE DOMÍNIO — lógica pura (etapa 1: área, quem está dentro, Acerto Garantido, fim).
//   Item do Grimório com `categoria: 'expansao'`. A configuração fica em `poder.expansao` (normalizarExpansao) e,
//   enquanto ela está aberta no Mapa, o registro da área fica em `poder.expansaoAtiva` = { cenaId, x, y, z, raio, em, atingidos }.
//   Quem abre/fecha o registro é o app do dono (ou do Mestre, para NPCs): hooks/useExpansoesDeDominio.js.
//   - Área: base em casas, +25% a cada vez que o Poder do usuário é 10x o Poder médio dos jogadores; nunca abaixo da base;
//     a Aberta tem o dobro da base.
//   - Dentro = mesma regra das Zonas do Mapa: max(|dx|, |dy|, |dz| / escala) <= raio.
//   - Acerto Garantido: o dono acerta automaticamente quem está dentro da Expansão dele.
//   - Fim: troca de cena, derrota do usuário (Vida 0 ou Inconsciente) sem "continua com a derrota", ou o próprio item desligado.
// ==========================================
import { stacksDe } from './condicoes.js';
import { ehNpc } from './tipoPersonagem.js';
import { getPosicaoEntidade } from './alcance.js';

export const CATEGORIA_EXPANSAO = 'expansao';
export const TIPOS_EXPANSAO = [
    { id: 'fechada', rotulo: 'Fechada', dica: 'Espaço fechado; muito difícil de sair.' },
    { id: 'aberta', rotulo: 'Aberta', dica: 'Área maior (o dobro da base) e efeitos mais intensos; sustentada por um Totem.' },
    { id: 'especial', rotulo: 'Especial', dica: 'Regra própria, descrita pelo Mestre.' },
];
export const AREA_BASE_PADRAO = 10;
export const AREA_BASE_MAX = 100;
export const RAIO_MAXIMO = 200;
export const CRESCIMENTO_POR_DEZENA = 0.25;
export const LIMITE_PENALIDADE_EXPANSAO = 50;
const ESCALA_PADRAO = 1.5;

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const sanitizar = (n) => (!n ? '' : String(n).replace(/[.#$\[\]\/]/g, '_').trim());

export const ehExpansao = (p) => !!(p && p.categoria === CATEGORIA_EXPANSAO);

export function normalizarExpansao(bruto) {
    const b = bruto && typeof bruto === 'object' ? bruto : {};
    const tipo = TIPOS_EXPANSAO.some(t => t.id === b.tipo) ? b.tipo : 'fechada';
    const base = Math.floor(num(b.areaBase));
    return {
        tipo,
        areaBase: base > 0 ? Math.min(AREA_BASE_MAX, base) : AREA_BASE_PADRAO,
        continuaAposDerrota: b.continuaAposDerrota === true,
        // 🧱 Fechada com a barreira invertida (o lado de fora reforçado): segredo do usuário.
        invertida: tipo === 'fechada' && b.invertida === true,
        efeitosInimigos: b.efeitosInimigos && typeof b.efeitosInimigos === 'object' ? b.efeitosInimigos : null,
    };
}

// Poder médio (média simples) dos jogadores, sem NPCs. `poderDe(ficha)` devolve o Poder Calculado. 0 = não há jogadores.
export function poderMedioJogadores(fichas, poderDe) {
    const valores = Object.values(fichas || {})
        .filter(f => f && typeof f === 'object' && !ehNpc(f))
        .map(f => num(poderDe(f)))
        .filter(v => v > 0);
    if (valores.length === 0) return 0;
    return valores.reduce((a, b) => a + b, 0) / valores.length;
}

// Raio em casas. Sem média (ou sem Poder) fica na base.
export function raioDaExpansao(config, poderUsuario, poderMedio) {
    const c = normalizarExpansao(config);
    const base = c.areaBase * (c.tipo === 'aberta' ? 2 : 1);
    const p = num(poderUsuario);
    const m = num(poderMedio);
    const dezenas = p > 0 && m > 0 ? Math.max(0, Math.log10(p / m)) : 0;
    const raio = Math.round(base * (1 + CRESCIMENTO_POR_DEZENA * dezenas));
    return Math.max(1, Math.min(RAIO_MAXIMO, Math.max(base, raio)));
}

export const escalaDaCena = (cenario, cenaId) => num(cenario?.lista?.[cenaId]?.escala) || ESCALA_PADRAO;

// A posição `pos` ({x, y, z}) está dentro da área `ativa`?
export function posicaoDentro(ativa, pos, escala = ESCALA_PADRAO) {
    if (!ativa || !pos || !Number.isFinite(num(ativa.raio)) || ativa.x === undefined || pos.x === undefined) return false;
    const dx = Math.abs(num(pos.x) - num(ativa.x));
    const dy = Math.abs(num(pos.y) - num(ativa.y));
    const dz = Math.floor(Math.abs(num(pos.z) - num(ativa.z)) / (num(escala) || ESCALA_PADRAO));
    return Math.max(dx, dy, dz) <= num(ativa.raio);
}

// A ficha está dentro da área aberta? (precisa estar posicionada na cena da Expansão)
export function fichaDentro(ativa, ficha, cenario) {
    if (!ativa || !ativa.cenaId || !ficha) return false;
    const pos = getPosicaoEntidade(ficha, ativa.cenaId);
    if (!pos || (pos.cenaId && pos.cenaId !== ativa.cenaId)) return false;
    return posicaoDentro(ativa, pos, escalaDaCena(cenario, ativa.cenaId));
}

// Expansões abertas na cena: [{ dono, ficha, poder, ativa }]. `fichas` = { nome: ficha } (inclua a própria).
export function expansoesAbertas(fichas, cenaId) {
    const saida = [];
    Object.keys(fichas || {}).forEach((dono) => {
        const ficha = fichas[dono];
        if (!ficha || !Array.isArray(ficha.poderes)) return;
        ficha.poderes.forEach((p) => {
            if (!ehExpansao(p) || !p.ativa || !p.expansaoAtiva) return;
            if (cenaId && p.expansaoAtiva.cenaId !== cenaId) return;
            saida.push({ dono, ficha, poder: p, ativa: p.expansaoAtiva });
        });
    });
    return saida;
}

// 🛡️ A ficha está com um Domínio Simples ligado (core/dominioSimples.js)? Cópia mínima da regra, sem importar aquele módulo
// (ele depende deste). Com o Domínio Simples, as Expansões não impõem efeitos negativos nem o Acerto Garantido.
export const protegidoPorDominioSimples = (ficha) => !!(ficha && Array.isArray(ficha.poderes) && ficha.poderes.some(p => p && p.ativa && !ehExpansao(p) && p.dominioSimples && typeof p.dominioSimples === 'object' && p.dominioSimples.ativo !== false));

// 🎯 Acerto Garantido: o atacante tem uma Expansão aberta e o alvo está dentro dela (e sem Domínio Simples).
export function acertoGarantidoPorExpansao(fichaAtacante, fichaAlvo, cenario) {
    if (!fichaAtacante || !fichaAlvo || fichaAtacante === fichaAlvo || !Array.isArray(fichaAtacante.poderes)) return false;
    if (protegidoPorDominioSimples(fichaAlvo)) return false;
    return fichaAtacante.poderes.some(p => ehExpansao(p) && p.ativa && p.expansaoAtiva && fichaDentro(p.expansaoAtiva, fichaAlvo, cenario));
}

// Ficha sem Vida registrada (NPC antigo) não conta como derrotada pela Vida.
export const estaDerrotado = (ficha) => {
    if (!ficha) return false;
    const vida = Number(ficha.vida && ficha.vida.atual);
    return (ficha.vida && ficha.vida.atual !== undefined && ficha.vida.atual !== null && Number.isFinite(vida) && vida <= 0) || stacksDe(ficha, 'inconsciente') > 0;
};

// Por que esta Expansão aberta deve se desfazer agora? '' = continua.
export function motivoDeFim(ficha, p, cenaAtiva) {
    if (!ehExpansao(p) || !p.ativa || !p.expansaoAtiva) return '';
    if (p.expansaoAtiva.cenaId !== (cenaAtiva || 'default')) return 'a cena acabou';
    if (!normalizarExpansao(p.expansao).continuaAposDerrota && estaDerrotado(ficha)) return 'o usuário foi derrotado';
    return '';
}

// Nomes que estão dentro da área e ainda não receberam os efeitos de entrada.
export function novosDentro(ativa, fichas, cenario, filtro = () => true) {
    const ja = new Set((ativa && Array.isArray(ativa.atingidos) ? ativa.atingidos : []).map(sanitizar));
    return Object.keys(fichas || {}).filter(n => !ja.has(sanitizar(n)) && filtro(n, fichas[n]) && fichaDentro(ativa, fichas[n], cenario));
}
