// ==========================================
// 🌀 EXPANSÃO ESPECIAL "ALMA" (etapa 5) — plano separado DENTRO da mesma cena. Lógica pura.
//   Ao abrir, o usuário e os escolhidos (inimigos dentro da área; aliados e neutros se a Expansão mandar) ficam num plano à parte:
//   cada um ganha na ficha `combate.planoExpansao` = { chave, dono, nome } (chave = core/expansaoDominio.js > chaveDaExpansao).
//   Ninguém sai da cena: iniciativa, turnos e posições continuam como estão (os tokens ficam onde estavam). A regra é só:
//   quem está num plano só alcança quem está no mesmo plano (golpes, Habilidades, áreas), e quem está fora não alcança quem está dentro.
//   Os efeitos da Expansão (Acerto Garantido, penalidades, efeitos de entrada) valem para quem está no plano, onde quer que o token esteja.
//   Marca velha (a Expansão acabou e ninguém limpou): só vale se a Expansão ainda está aberta (`chavesValidas`).
// ==========================================

// Chave do plano da ficha ('' = fora de qualquer plano). `chavesValidas` (Set, opcional): ignora marcas de Expansões que já acabaram.
export function planoDe(ficha, chavesValidas = null) {
    const m = ficha && ficha.combate && ficha.combate.planoExpansao;
    const chave = m && typeof m === 'object' ? String(m.chave || '') : '';
    if (!chave) return '';
    if (chavesValidas && !chavesValidas.has(chave)) return '';
    return chave;
}

export const emPlanosDiferentes = (fichaA, fichaB, chavesValidas = null) => !!(fichaA && fichaB) && planoDe(fichaA, chavesValidas) !== planoDe(fichaB, chavesValidas);

// Texto para quem tenta alcançar alguém em outro plano (null = pode).
export function motivoOutroPlano(fichaAtor, fichaAlvo, chavesValidas = null) {
    if (!emPlanosDiferentes(fichaAtor, fichaAlvo, chavesValidas)) return null;
    const meu = planoDe(fichaAtor, chavesValidas);
    const m = (meu ? fichaAtor : fichaAlvo).combate.planoExpansao;
    const onde = m && m.nome ? `da Expansão ${m.nome}${m.dono ? ` (${m.dono})` : ''}` : 'de uma Expansão';
    return meu ? `Você está no plano ${onde}: só alcança quem está lá dentro.` : `O alvo está no plano ${onde}: quem está fora não o alcança.`;
}

// Chaves dos planos abertos agora (Expansões Especiais abertas com plano). `fichas` = { nome: ficha }. Cache pela referência.
let cache = null;
export function chavesDePlanosAbertos(fichas) {
    if (cache && cache.f === fichas) return cache.v;
    const v = new Set();
    Object.values(fichas || {}).forEach((f) => {
        (f && Array.isArray(f.poderes) ? f.poderes : []).forEach((p) => {
            if (p && p.ativa && p.expansaoAtiva && p.expansaoAtiva.plano) v.add(String(p.expansaoAtiva.plano));
        });
    });
    cache = { f: fichas, v };
    return v;
}
