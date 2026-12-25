// ==========================================
// 🔁 FORMAS DE COMBATE DA ARMA ESPIRITUAL — lógica pura. Uma mesma Arma Espiritual pode virar armas diferentes (Io-iôs, Katana...),
// cada uma com o próprio tipo e dano. É independente dos estados Base / Forma Verdadeira / Fantasma Nobre.
//   ficha.armaEspiritual.formasArma  = [{ id, nome, dano: '250d4', armaTipo?, atributos?: [{ atributo, multiplica, fator? }] }]
//   ficha.armaEspiritual.formaArmaId = a forma em uso (ausente = a arma como ela é)
// Com uma forma em uso, o dado, os atributos e o tipo dela valem no lugar dos da arma; o que a forma não preencher vem da arma.
// ==========================================
import { reliquiaEmUso } from './acessoArmaEspiritual.js';

// Sem `chave`, vale a relíquia em uso (Arma Espiritual ou Fantasma Nobre).
const reliquia = (ficha, chave) => (ficha ? (chave ? ficha[chave] : reliquiaEmUso(ficha)) : undefined);
const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []));
const texto = (v, max) => String(v ?? '').trim().slice(0, max);

export const LIMITE_FORMAS_ARMA = 8;

export function formasDaArma(ficha, chave) {
    const r = reliquia(ficha, chave);
    return lista(r && r.formasArma)
        .filter(f => f && typeof f === 'object' && texto(f.id, 40))
        .slice(0, LIMITE_FORMAS_ARMA)
        .map(f => ({ id: texto(f.id, 40), nome: texto(f.nome, 40) || 'Forma sem nome', dano: texto(f.dano, 60), armaTipo: texto(f.armaTipo, 30), atributos: lista(f.atributos) }));
}

// A forma em uso, ou null.
export function formaDaArmaEmUso(ficha, chave) {
    const r = reliquia(ficha, chave);
    const id = texto(r && r.formaArmaId, 40);
    return id ? formasDaArma(ficha, chave).find(f => f.id === id) || null : null;
}

// "Espada" ou "Espada (Io-iôs)".
export function nomeDaArmaComForma(ficha, chave) {
    const a = reliquia(ficha, chave);
    const nome = (a && typeof a.nome === 'string' && a.nome.trim()) || (chave === 'fantasmaNobre' ? 'Fantasma Nobre' : 'Arma Espiritual');
    const forma = formaDaArmaEmUso(ficha, chave);
    return forma ? `${nome} (${forma.nome})` : nome;
}

export function tipoDaArmaEspiritual(ficha, chave) {
    const forma = formaDaArmaEmUso(ficha, chave);
    const r = reliquia(ficha, chave);
    return (forma && forma.armaTipo) || (r && r.armaTipo) || '';
}

// Troca a forma no RASCUNHO ('' = a arma como ela é). Devolve true se mudou.
export function trocarFormaDaArma(ficha, id, chave) {
    const a = reliquia(ficha, chave);
    if (!a) return false;
    const nova = texto(id, 40);
    if (nova && !formasDaArma(ficha, chave).some(f => f.id === nova)) return false;
    if (texto(a.formaArmaId, 40) === nova) return false;
    if (nova) a.formaArmaId = nova; else delete a.formaArmaId;
    return true;
}
