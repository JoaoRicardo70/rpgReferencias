// ==========================================
// 🎲 INICIATIVA — lógica pura da rolagem (1d20 + bônus de efeitos de Iniciativa, mínimo 1), a mesma do botão "🎲 Rolar" do Mapa,
// usada também pelo Mestre para rolar a iniciativa dos NPCs da cena de uma vez (MapaFormContext > rolarIniciativaDosNpcs) e pela
// Gaveta de Tokens quando o NPC já entra na ordem de turno.
// ==========================================
import { somarBonusBase } from './engine.js';
import { montarContextoDeCombate } from './efeitosCondicionais.js';
import { ehNpc } from './tipoPersonagem.js';
import { estaDerrotado } from './expansaoDominio.js';

// `sorteio`: função que devolve [0, 1) (Math.random por padrão; os testes passam uma fixa).
export function rolarIniciativaDaFicha(ficha, sorteio = Math.random) {
    let bonus = 0;
    try { bonus = Math.floor(Number(somarBonusBase(ficha || {}, 'iniciativa', { ...montarContextoDeCombate(ficha || {}), emCombate: true })) || 0); } catch { bonus = 0; }
    const r = Number(sorteio());
    const dado = Math.min(20, Math.max(1, Math.floor((Number.isFinite(r) ? r : 0) * 20) + 1));
    return { dado, bonus, total: Math.max(1, dado + bonus) };
}

export const textoDaRolagem = (nome, { dado, bonus, total }) => `${nome} ${dado}${bonus ? ` ${bonus > 0 ? '+' : '-'} ${Math.abs(bonus)}` : ''} = ${total}`;

// Está na cena `cenaId`? (posição nova em posicoes[cena] ou a antiga em posicao.cenaId — a mesma regra de ordemIniciativa)
export function estaNaCena(ficha, cenaId) {
    if (!ficha) return false;
    const pos = ficha.posicoes ? ficha.posicoes[cenaId] : null;
    if (pos) return true;
    return !!(ficha.posicao && (ficha.posicao.cenaId || 'default') === cenaId);
}

// NPCs da cena ainda fora da ordem (iniciativa 0 ou vazia), sem os caídos (Vida 0 / inconsciente): [[nome, ficha]], em ordem de nome.
export function npcsSemIniciativaNaCena(personagens, cenaId) {
    return Object.entries(personagens || {})
        .filter(([, f]) => f && typeof f === 'object' && ehNpc(f) && estaNaCena(f, cenaId) && !(Number(f.iniciativa) > 0) && !estaDerrotado(f))
        .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));
}
