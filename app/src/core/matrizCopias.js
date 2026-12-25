// ==========================================
// 🛠️ MATRIZ UTILITÁRIA (Vertente Utilitário, ficha.combate.copias) — lógica pura.
//   Guarda o que o personagem copiou (Mimetismo, cópia de buff...). Uma cópia pode trazer um efeito de combate (Acerto, Evasiva,
//   Resistência ou Iniciativa, valor ± até LIMITE_VALOR_COPIA) que entra como efeito BASE (core/efeitosCondicionais.js > coletarEfeitos).
//   O jogador registra; vale depois que o Mestre/Co-Mestre aprova (o que o Mestre registra já vale).
//   Capacidade: quantas cópias com efeito ficam ativas ao mesmo tempo, pelo nível da Vertente (core/vertentes.js > capacidadeDaMatriz).
//   Cópias antigas ({ nome, efeito }) continuam como anotação aprovada, sem efeito numérico.
// ==========================================
import { capacidadeDaMatriz } from './vertentes.js';

export const ALVOS_COPIA = [
    { id: 'livre', rotulo: 'Só anotação' },
    { id: 'acerto', rotulo: 'Acerto' },
    { id: 'evasiva', rotulo: 'Evasiva (defesa)' },
    { id: 'resistencia', rotulo: 'Resistência (defesa)' },
    { id: 'iniciativa', rotulo: 'Iniciativa' },
];
const IDS_ALVO = new Set(ALVOS_COPIA.map(a => a.id));
export const LIMITE_VALOR_COPIA = 50;
export const LIMITE_COPIAS = 30;

const texto = (v) => String(v == null ? '' : v).trim();
const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const limitarValor = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(-LIMITE_VALOR_COPIA, Math.min(LIMITE_VALOR_COPIA, n)) : 0; };

export function normalizarCopia(c, i = 0) {
    return {
        ...c,
        id: texto(c.id) || `c${i}`,
        nome: texto(c.nome),
        efeito: texto(c.efeito),
        alvo: IDS_ALVO.has(c.alvo) ? c.alvo : 'livre',
        valor: limitarValor(c.valor),
        estado: c.estado === 'pendente' ? 'pendente' : 'ativa',
    };
}

export const copiasDaFicha = (ficha) => comoLista(ficha?.combate?.copias).map(normalizarCopia);
const comEfeito = (c) => c.alvo !== 'livre' && c.valor !== 0;

// Cópias ativas com efeito, até a capacidade (as mais antigas primeiro). Sem a Vertente Utilitário a capacidade é 0: as cópias
// ficam guardadas como anotação, sem efeito; quem não cabe também fica guardado.
export function copiasEmEfeito(ficha) {
    const cap = capacidadeDaMatriz(ficha);
    return copiasDaFicha(ficha).filter(c => c.estado === 'ativa' && comEfeito(c)).slice(0, cap);
}

export function efeitosDasCopias(ficha) {
    return copiasEmEfeito(ficha).map(c => ({ nome: `Cópia: ${c.nome}`, atributo: c.alvo, propriedade: 'base', valor: c.valor }));
}

export function registrarCopia(f, { nome, efeito, alvo, valor }, { isMestre = false, autor = '', agora = Date.now() } = {}) {
    if (!f || !texto(nome)) return null;
    if (!f.combate || typeof f.combate !== 'object') f.combate = {};
    const lista = copiasDaFicha(f);
    if (lista.length >= LIMITE_COPIAS) return null;
    const nova = normalizarCopia({
        id: `c${agora.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, nome: texto(nome).slice(0, 80), efeito: texto(efeito).slice(0, 200),
        alvo, valor, estado: isMestre ? 'ativa' : 'pendente', ...(texto(autor) ? { autor: texto(autor) } : {}),
    });
    f.combate.copias = [...lista, nova];
    return nova;
}

export function aprovarCopia(f, id) {
    const lista = copiasDaFicha(f);
    const c = lista.find(x => x.id === id);
    if (!c || c.estado === 'ativa') return false;
    c.estado = 'ativa';
    f.combate.copias = lista;
    return true;
}

export function removerCopia(f, id) {
    const lista = copiasDaFicha(f);
    if (!lista.some(x => x.id === id)) return false;
    f.combate.copias = lista.filter(x => x.id !== id);
    return true;
}

// O que veio de outros por caminhos reais (Ensinar, Dar, Arquivo da Singularidade): [{ nome, de, como }].
export function aprendidasDeOutros(ficha) {
    const saida = [];
    const ver = (i) => {
        if (texto(i.ensinadoPor)) saida.push({ nome: texto(i.nome), de: texto(i.ensinadoPor), como: 'ensinada' });
        else if (i.despertarSingularidade && typeof i.despertarSingularidade === 'object') saida.push({ nome: texto(i.nome), de: texto(i.despertarSingularidade.de), como: 'singularidade' });
    };
    comoLista(ficha?.poderes).forEach(ver);
    comoLista(ficha?.ataquesElementais).forEach(ver);
    return saida.filter(x => x.nome);
}

export const rotuloAlvoCopia = (alvo) => ALVOS_COPIA.find(a => a.id === alvo)?.rotulo || 'Só anotação';
