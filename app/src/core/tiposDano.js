// ==========================================
// 🗡️ TIPOS DE DANO — um golpe pode ter VÁRIOS (ex.: Cortante + Fogo); o dano não é dividido: vale toda Redução ou fraqueza que combinar
// com algum deles (core/reducaoDano.js). O Elemento continua sendo escolhido como sempre; aqui ficam os outros tipos.
// Lacerante atravessa QUAISQUER defesas FÍSICAS; Necrótico, quaisquer defesas ENERGÉTICAS. (Dano Verdadeiro, à parte, atravessa tudo.)
// Poderes, Técnicas e armas declaram `tiposDano: [...]`; o golpe é a união deles com o que for marcado na hora.
// ==========================================
import { chaveElemento } from './elementos.js';

export const PREFIXO_TIPO_DANO = 'dano:';

export const NATUREZA_FISICA = 'fisica';
export const NATUREZA_ENERGETICA = 'energetica';
export const NATUREZA_OUTRA = 'outra';

export const NATUREZAS_DEFESA = [
    { id: NATUREZA_FISICA, rotulo: 'Física' },
    { id: NATUREZA_ENERGETICA, rotulo: 'Energética' },
    { id: NATUREZA_OUTRA, rotulo: 'Outra' }
];

export const TIPOS_DANO = [
    { id: 'perfurante', nome: 'Perfurante', icone: '📌', natureza: NATUREZA_FISICA },
    { id: 'cortante', nome: 'Cortante', icone: '🔪', natureza: NATUREZA_FISICA },
    { id: 'contundente', nome: 'Contundente', icone: '🔨', natureza: NATUREZA_FISICA },
    { id: 'magico', nome: 'Mágico', icone: '✨', natureza: NATUREZA_ENERGETICA },
    { id: 'energetico', nome: 'Energético', icone: '⚡', natureza: NATUREZA_ENERGETICA },
    { id: 'psiquico', nome: 'Psíquico', icone: '🌀', natureza: NATUREZA_OUTRA, descricao: 'dano de Genjutsu: só Reduções de Psíquico ou de Todo dano o reduzem' },
    { id: 'lacerante', nome: 'Lacerante', icone: '🩸', atravessa: NATUREZA_FISICA, descricao: 'atravessa quaisquer defesas físicas' },
    { id: 'necrotico', nome: 'Necrótico', icone: '💀', atravessa: NATUREZA_ENERGETICA, descricao: 'atravessa quaisquer defesas energéticas' }
];

const POR_ID = new Map(TIPOS_DANO.map(t => [t.id, t]));

export const infoTipoDano = (id) => POR_ID.get(id) || null;

export function rotuloTipoDano(id) {
    const t = POR_ID.get(id);
    return t ? `${t.icone} ${t.nome}` : String(id || '');
}

// Lista limpa (ids conhecidos, sem repetir, na ordem oficial).
export function normalizarTiposDano(lista) {
    const marcados = new Set((Array.isArray(lista) ? lista : []).map(x => String(x || '').trim().toLowerCase()));
    return TIPOS_DANO.filter(t => marcados.has(t.id)).map(t => t.id);
}

// Tipos do golpe: os de cada fonte usada (Poderes, Técnicas, arma) mais os marcados na hora.
export function juntarTiposDano(fontes, manuais) {
    const todos = [...(Array.isArray(manuais) ? manuais : [])];
    (Array.isArray(fontes) ? fontes : []).forEach(f => { if (f && Array.isArray(f.tiposDano)) todos.push(...f.tiposDano); });
    return normalizarTiposDano(todos);
}

export const descreverTiposDano = (lista) => normalizarTiposDano(lista).map(rotuloTipoDano).join(' · ');

export function naturezasAtravessadas(tipos) {
    return new Set(normalizarTiposDano(tipos).map(id => POR_ID.get(id).atravessa).filter(Boolean));
}

// "fisico" como alvo de Redução = golpe sem elemento. Um golpe declarado só Mágico/Energético/Psíquico, mesmo sem elemento, não é físico.
export function ehGolpeSemFisico(tipos) {
    const lista = normalizarTiposDano(tipos);
    const tem = (natureza) => lista.some(id => POR_ID.get(id).natureza === natureza);
    return (tem(NATUREZA_ENERGETICA) || lista.includes('psiquico')) && !tem(NATUREZA_FISICA);
}

function naturezaDoAlvo(alvo) {
    const a = String(alvo || '').trim().toLowerCase();
    if (!a || a === 'todos' || a.startsWith('tipo:')) return NATUREZA_OUTRA;
    if (a === 'cat:cinetico') return NATUREZA_FISICA;
    if (a.startsWith('pol:') || a.startsWith('cat:')) return NATUREZA_ENERGETICA;
    if (a.startsWith(PREFIXO_TIPO_DANO)) return (POR_ID.get(a.slice(PREFIXO_TIPO_DANO.length)) || {}).natureza || NATUREZA_OUTRA;
    return chaveElemento(a) === 'fisico' ? NATUREZA_FISICA : NATUREZA_ENERGETICA;
}

const naturezaValida = (n) => NATUREZAS_DEFESA.some(x => x.id === n);

// Natureza de uma Redução da ficha: a escolhida; senão deduzida dos alvos (todos físicos / todos energéticos; misturou = Outra).
export function naturezaDaReducao(reducao, alvos) {
    if (reducao && naturezaValida(reducao.natureza)) return reducao.natureza;
    const lista = (Array.isArray(alvos) ? alvos : []).map(naturezaDoAlvo);
    if (lista.length === 0) return NATUREZA_OUTRA;
    return lista.every(n => n === lista[0]) ? lista[0] : NATUREZA_OUTRA;
}

// Reduções que vêm de EFEITOS (Poderes, Itens...) não têm campo próprio: a natureza fica na ficha, pelo nome do efeito.
export function chaveNaturezaEfeito(nome) {
    return String(nome || '').trim().toLowerCase().replace(/[.#$[\]/]/g, '_').slice(0, 60) || 'reducao';
}

export function naturezaDoEfeito(ficha, nome) {
    const n = ficha && ficha.naturezaReducoes && ficha.naturezaReducoes[chaveNaturezaEfeito(nome)];
    return naturezaValida(n) ? n : NATUREZA_OUTRA;
}
