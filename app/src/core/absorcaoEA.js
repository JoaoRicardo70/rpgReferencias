// ==========================================
// 👑 DOMINAÇÃO MONÁRQUICA da EA (Scathach Tilith) — lógica pura.
// • Almas: a cada golpe que causa Dano enquanto a EA está equipada (e é a relíquia em uso), +1 no contador
//   "Almas (Dominação Monárquica)" da ficha (criado sozinho, permanente, 0–9999). O jogador pode mexer nele como em qualquer contador.
// • Armas: as armas do inventário de raridade MENOR que a da relíquia podem ser absorvidas. Saem do inventário e ficam
//   guardadas na relíquia (reliquia.armasAbsorvidas) INTEIRAS (cópia do item, com dados, efeitos e tudo), e podem voltar ao
//   inventário. Raridade desconhecida (épico, mítico... da escala do Relicário) não é absorvível: na dúvida, fica.
// Tudo trabalha no RASCUNHO (dentro de updateFicha). Nada aqui apaga mecânica: só acrescenta.
// ==========================================
import { ehAEA } from './relicarioEA.js';
import { chaveReliquiaEmUso, reliquiaEstaEquipada } from './acessoArmaEspiritual.js';
import { adicionarContador, mudarContador, listaDeContadores, LIMITE_VALOR_CONTADOR } from './contadores.js';

export const ID_CONTADOR_ALMAS = 'ct_almas_ea';
export const NOME_CONTADOR_ALMAS = 'Almas (Dominação Monárquica)';
export const LIMITE_ARMAS_ABSORVIDAS = 200;

// Mesma ordem do Arsenal (components/arsenal/ArsenalFormContext.jsx > RARIDADES): índice maior = mais rara.
export const ORDEM_RARIDADE = ['comum', 'rara', 'avançada', 'lendaria', 'lendaria (Longuinus)', 'espiritual', 'fantasma nobre'];
const RARIDADE_PADRAO_RELIQUIA = { armaEspiritual: 'espiritual', fantasmaNobre: 'fantasma nobre' };

const semAcento = (v) => String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const ORDEM_SEM_ACENTO = ORDEM_RARIDADE.map(semAcento);
// Índice da raridade (sem acento/maiúscula; vazio = comum) ou -1 se desconhecida.
const indiceRaridade = (r) => ORDEM_SEM_ACENTO.indexOf(semAcento(r) || 'comum');

// A EA está equipada e é a relíquia que o motor lê agora? Devolve a chave ('armaEspiritual'|'fantasmaNobre') ou null.
export function chaveDaEAEmUso(ficha) {
    if (!ficha || typeof ficha !== 'object') return null;
    const chave = chaveReliquiaEmUso(ficha);
    const r = ficha[chave];
    return r && ehAEA(r) && reliquiaEstaEquipada(ficha, chave) ? chave : null;
}

// +1 Alma (no RASCUNHO). Devolve o novo total, ou null se a EA não está em uso / não coube contador (limite de contadores).
export function absorverAlma(ficha) {
    if (!chaveDaEAEmUso(ficha)) return null;
    let c = listaDeContadores(ficha).find(x => String(x.id) === ID_CONTADOR_ALMAS);
    if (!c) {
        if (!adicionarContador(ficha, { id: ID_CONTADOR_ALMAS, nome: NOME_CONTADOR_ALMAS, min: 0, max: LIMITE_VALOR_CONTADOR })) return null;
        c = listaDeContadores(ficha).find(x => String(x.id) === ID_CONTADOR_ALMAS);
    }
    if (!mudarContador(ficha, ID_CONTADOR_ALMAS, 1)) return null; // no teto (ou mínimo/máximo editado): nada muda, nada a anunciar
    const atual = listaDeContadores(ficha).find(x => String(x.id) === ID_CONTADOR_ALMAS);
    return atual ? atual.valor : null;
}

// Raridade da relíquia: a escrita nela (se for uma das conhecidas) ou a padrão da chave.
export function raridadeDaReliquia(ficha, chave) {
    const r = ficha && ficha[chave];
    const i = r && typeof r === 'object' && r.raridade ? indiceRaridade(r.raridade) : -1;
    return i >= 0 ? ORDEM_RARIDADE[i] : (RARIDADE_PADRAO_RELIQUIA[chave] || 'espiritual');
}

const ehArmaDoInventario = (i) => !!i && typeof i === 'object' && i.geradaPorPoder !== true && i.tipo === 'arma';

// Armas do inventário que a EA (na chave dada) pode absorver: raridade menor que a dela e não equipadas.
export function armasAbsorviveis(ficha, chave) {
    if (!ficha || !ficha[chave] || !ehAEA(ficha[chave])) return [];
    const teto = indiceRaridade(raridadeDaReliquia(ficha, chave));
    return (Array.isArray(ficha.inventario) ? ficha.inventario : [])
        .filter(i => { if (!ehArmaDoInventario(i) || i.equipado) return false; const r = indiceRaridade(i.raridade); return r >= 0 && r < teto; });
}

// Absorve (no RASCUNHO) as armas indicadas por id (ou todas as absorvíveis, sem ids). Devolve os nomes absorvidos.
export function absorverArmas(ficha, chave, ids, agora = Date.now()) {
    const podem = armasAbsorviveis(ficha, chave);
    const querIds = Array.isArray(ids) ? new Set(ids.map(String)) : null;
    const guardadas = Array.isArray(ficha?.[chave]?.armasAbsorvidas) ? ficha[chave].armasAbsorvidas : [];
    const vagas = Math.max(0, LIMITE_ARMAS_ABSORVIDAS - guardadas.length);
    const escolhidas = podem.filter(i => !querIds || querIds.has(String(i.id))).slice(0, vagas);
    if (escolhidas.length === 0) return [];
    const saem = new Set(escolhidas);
    ficha.inventario = ficha.inventario.filter(i => !saem.has(i));
    ficha[chave].armasAbsorvidas = [
        ...guardadas,
        ...escolhidas.map(i => ({ ...copiaProfunda(i), absorvidaEm: Number(agora) || Date.now() })),
    ];
    return escolhidas.map(i => String(i.nome || 'Arma'));
}

const copiaProfunda = (v) => JSON.parse(JSON.stringify(v));

// Texto curto do dano de uma arma guardada: "2d8 Cortante", ou o campo `dano` antigo, ou ''.
export function danoDaArmaAbsorvida(a) {
    if (!a || typeof a !== 'object') return '';
    const q = Number(a.dadosQtd), f = Number(a.dadosFaces);
    const dados = Number.isFinite(q) && q > 0 && Number.isFinite(f) && f > 0 ? `${q}d${f}` : String(a.dano || '').trim();
    return [dados, String(a.tipoDano || '').trim()].filter(Boolean).join(' ');
}

// Devolve (no RASCUNHO) a arma guardada de índice `indice` ao inventário, como era (desequipada). Devolve o nome ou null.
export function devolverArmaAbsorvida(ficha, chave, indice) {
    const lista = ficha && ficha[chave] && Array.isArray(ficha[chave].armasAbsorvidas) ? ficha[chave].armasAbsorvidas : null;
    if (!lista || !Number.isInteger(indice) || indice < 0 || indice >= lista.length || !lista[indice]) return null;
    const { absorvidaEm, ...item } = lista[indice];
    if (!Array.isArray(ficha.inventario)) ficha.inventario = [];
    ficha.inventario.push({ ...item, equipado: false });
    ficha[chave].armasAbsorvidas = lista.filter((_, i) => i !== indice);
    return String(item.nome || 'Arma');
}
