// ============================================================================
// 🌳 ORIGEM E REQUISITOS — de onde uma Habilidade/Técnica nasce e o que precisa para usá-la.
// Lógica pura. Vale para os itens de `ficha.poderes` (qualquer categoria) e de `ficha.ataquesElementais`.
//
//  nasceDe     { tipo, id }  — só organiza (monta a árvore do Grimório). Tipos:
//                'poder' (qualquer item de ficha.poderes: Habilidade, Forma, Poder, Ocular, Infinity...),
//                'tecnica' (ficha.ataquesElementais), 'arma' (item do inventário), 'armaEspiritual', 'pacto' (ficha.seresSelados).
//  requisitos  [ ... ]       — o que precisa estar valendo AGORA para ligar/usar:
//                { tipo: 'ligado', ref: { tipo: 'poder'|'tecnica', id } }   Poder/Forma/Habilidade ligado ou Técnica equipada
//                { tipo: 'armaTipo', valores: ['espada', ...] }               uma arma equipada de um desses tipos
//                { tipo: 'desarmado' }                                         nenhuma arma equipada
//                { tipo: 'arma', id }                                          esta arma equipada (id 'arma_espiritual' = a Arma Espiritual)
//                { tipo: 'pacto', id }                                         este Pacto sincronizado
//  requisitosLiberados true  — o Mestre liberou à mão: os requisitos deixam de travar.
// ============================================================================
import { estadoEfetivoDaArma } from './armaEspiritualEfeitos.js';
import { ID_ARMA_ESPIRITUAL } from './armaEspiritualDano.js';
import { temAcessoArmaEspiritual } from './acessoArmaEspiritual.js';

export const LIMITE_REQUISITOS = 8;
export const LIMITE_TIPOS_ARMA_REQUISITO = 12;
export const LIMITE_TIPOS_ARMA_MESA = 40;
export const LIMITE_NOME_TIPO_ARMA = 30;

// Tipos de arma (valor gravado em item.armaTipo, minúsculo). A ordem é a da lista do Arsenal.
// Os 12 primeiros já existiam (não renomear: fichas antigas e as Classes usam esses valores).
export const TIPOS_ARMA = [
    { id: 'espada', rotulo: 'Espada' },
    { id: 'arco', rotulo: 'Arco' },
    { id: 'lança', rotulo: 'Lança' },
    { id: 'machado', rotulo: 'Machado' },
    { id: 'adaga', rotulo: 'Faca / Adaga (lâmina curta)' },
    { id: 'cajado', rotulo: 'Cajado' },
    { id: 'arma de fogo', rotulo: 'Arma de Fogo' },
    { id: 'manopla', rotulo: 'Manopla' },
    { id: 'foice', rotulo: 'Foice' },
    { id: 'chicote', rotulo: 'Chicote' },
    { id: 'martelo', rotulo: 'Martelo' },
    { id: 'escudo', rotulo: 'Escudo' },
    { id: 'arma energética', rotulo: 'Arma Energética' },
    { id: 'montaria', rotulo: 'Montaria' },
    { id: 'foice dupla', rotulo: 'Foice Dupla' },
    { id: 'lâminas duplas', rotulo: 'Lâminas Duplas' },
    { id: 'besta', rotulo: 'Besta' },
    { id: 'arremessável', rotulo: 'Arremessável (kunai, shuriken)' },
    { id: 'garra', rotulo: 'Garra' },
    { id: 'bastão', rotulo: 'Bastão' },
];

export const semAcento = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Nome de um tipo criado pelo Mestre: texto curto, minúsculo, sem caracteres que quebram caminhos.
export function normalizarNomeTipoArma(v) {
    const t = String(v ?? '').replace(/[.#$[\]/\\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, LIMITE_NOME_TIPO_ARMA);
    return t;
}

// Tipos criados pelo Mestre (cenario.tiposArmaExtra), sem repetir os da lista fixa.
export function tiposArmaExtra(cenario) {
    const bruto = cenario && cenario.tiposArmaExtra;
    const lista = Array.isArray(bruto) ? bruto : (bruto && typeof bruto === 'object' ? Object.values(bruto) : []);
    const fixos = new Set(TIPOS_ARMA.map(t => semAcento(t.id)));
    const vistos = new Set();
    const saida = [];
    lista.forEach(v => {
        const n = normalizarNomeTipoArma(v);
        const k = semAcento(n);
        if (!n || fixos.has(k) || vistos.has(k)) return;
        vistos.add(k);
        saida.push({ id: n, rotulo: n.charAt(0).toUpperCase() + n.slice(1), extra: true });
    });
    return saida.slice(0, LIMITE_TIPOS_ARMA_MESA);
}

// Lista completa (fixos + da mesa). `atual`: inclui um valor que não está em nenhuma lista (ficha antiga), para o select não perdê-lo.
export function tiposArmaDaMesa(cenario, atual = '') {
    const lista = [...TIPOS_ARMA, ...tiposArmaExtra(cenario)];
    const a = String(atual || '').trim();
    if (a && !lista.some(t => semAcento(t.id) === semAcento(a))) lista.push({ id: a, rotulo: a.charAt(0).toUpperCase() + a.slice(1), extra: true });
    return lista;
}

export function rotuloTipoArma(id, cenario) {
    const k = semAcento(id);
    const t = tiposArmaDaMesa(cenario).find(x => semAcento(x.id) === k);
    return t ? t.rotulo : String(id || '');
}

const idTexto = (v) => (v === undefined || v === null ? '' : String(v));
const TIPOS_ORIGEM = ['poder', 'tecnica', 'arma', 'armaEspiritual', 'pacto'];

export function normalizarOrigem(o) {
    if (!o || typeof o !== 'object') return null;
    const tipo = TIPOS_ORIGEM.includes(o.tipo) ? o.tipo : null;
    if (!tipo) return null;
    if (tipo === 'armaEspiritual') return { tipo, id: ID_ARMA_ESPIRITUAL };
    const id = idTexto(o.id).slice(0, 60);
    return id ? { tipo, id } : null;
}

function normalizarRequisito(r) {
    if (!r || typeof r !== 'object') return null;
    switch (r.tipo) {
        case 'ligado': {
            const ref = r.ref && typeof r.ref === 'object' ? r.ref : null;
            const tipo = ref && (ref.tipo === 'poder' || ref.tipo === 'tecnica') ? ref.tipo : null;
            const id = ref ? idTexto(ref.id).slice(0, 60) : '';
            return tipo && id ? { tipo: 'ligado', ref: { tipo, id } } : null;
        }
        case 'armaTipo': {
            const vistos = new Set();
            const valores = (Array.isArray(r.valores) ? r.valores : [])
                .map(v => normalizarNomeTipoArma(v))
                .filter(v => { const k = semAcento(v); if (!v || vistos.has(k)) return false; vistos.add(k); return true; })
                .slice(0, LIMITE_TIPOS_ARMA_REQUISITO);
            return valores.length ? { tipo: 'armaTipo', valores } : null;
        }
        case 'desarmado': return { tipo: 'desarmado' };
        case 'arma': {
            const id = idTexto(r.id).slice(0, 60);
            return id ? { tipo: 'arma', id } : null;
        }
        case 'pacto': {
            const id = idTexto(r.id).slice(0, 60);
            return id ? { tipo: 'pacto', id } : null;
        }
        default: return null;
    }
}

const chaveRequisito = (r) => r.tipo === 'ligado' ? `ligado|${r.ref.tipo}|${r.ref.id}` : r.tipo === 'armaTipo' ? `armaTipo|${r.valores.map(semAcento).sort().join(',')}` : `${r.tipo}|${r.id || ''}`;

// Lista limpa: só requisitos válidos, sem repetidos, no máximo LIMITE_REQUISITOS. Aceita objeto (Firebase guarda arrays como objeto às vezes).
export function normalizarRequisitos(lista) {
    const bruto = Array.isArray(lista) ? lista : (lista && typeof lista === 'object' ? Object.values(lista) : []);
    const vistos = new Set();
    const saida = [];
    bruto.forEach(r => {
        const n = normalizarRequisito(r);
        if (!n) return;
        const k = chaveRequisito(n);
        if (vistos.has(k)) return;
        vistos.add(k);
        saida.push(n);
    });
    return saida.slice(0, LIMITE_REQUISITOS);
}

// ---------- Leitura da ficha ----------
const lista = (v) => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
const achar = (arr, id) => lista(arr).find(x => x && idTexto(x.id) === idTexto(id)) || null;

export function acharPoder(ficha, id) { return achar(ficha && ficha.poderes, id); }
export function acharTecnica(ficha, id) { return achar(ficha && ficha.ataquesElementais, id); }
export function acharPacto(ficha, id) { return achar(ficha && ficha.seresSelados, id); }
export function acharArma(ficha, id) {
    if (idTexto(id) === ID_ARMA_ESPIRITUAL) {
        const a = ficha && ficha.armaEspiritual;
        return a && typeof a === 'object' ? { id: ID_ARMA_ESPIRITUAL, nome: (typeof a.nome === 'string' && a.nome.trim()) || 'Arma Espiritual', armaTipo: a.armaTipo || '', espiritual: true } : null;
    }
    return achar(ficha && ficha.inventario, id);
}

// A Arma Espiritual só entra nas listas (origem, requisito, árvore) para quem tem acesso a ela.
export const armaEspiritualDisponivel = (ficha) => (temAcessoArmaEspiritual(ficha) ? acharArma(ficha, ID_ARMA_ESPIRITUAL) : null);

const ehArma = (i) => !!i && (i.tipo === 'arma' || (i.tipo === 'artefato' && !!String(i.armaTipo || '').trim()));

// Armas em uso agora: as do inventário equipadas + a Arma Espiritual equipada (com acesso).
export function armasEquipadas(ficha) {
    const saida = lista(ficha && ficha.inventario).filter(i => ehArma(i) && i.equipado).map(i => ({ id: idTexto(i.id), nome: i.nome || 'Arma', armaTipo: i.armaTipo || '' }));
    if (estadoEfetivoDaArma(ficha)) {
        const a = ficha.armaEspiritual;
        saida.push({ id: ID_ARMA_ESPIRITUAL, nome: (typeof a.nome === 'string' && a.nome.trim()) || 'Arma Espiritual', armaTipo: a.armaTipo || '' });
    }
    return saida;
}

// O item de origem/requisito está "ligado"? Poder: ativa; Técnica: equipada.
function refLigada(ficha, ref) {
    if (ref.tipo === 'poder') { const p = acharPoder(ficha, ref.id); return { existe: !!p, ok: !!(p && p.ativa), nome: p ? p.nome : '' }; }
    const t = acharTecnica(ficha, ref.id);
    return { existe: !!t, ok: !!(t && t.equipado), nome: t ? t.nome : '' };
}

// Texto curto de um requisito ("Mangekyo Sharingan ligado", "Espada ou Lança na mão"...).
export function descreverRequisito(ficha, r, cenario = null) {
    if (!r) return '';
    switch (r.tipo) {
        case 'ligado': {
            const { existe, nome } = refLigada(ficha, r.ref);
            if (!existe) return `${r.ref.tipo === 'tecnica' ? 'Técnica' : 'Habilidade'} que não existe mais`;
            return r.ref.tipo === 'tecnica' ? `${nome} equipada` : `${nome} ligado(a)`;
        }
        case 'armaTipo': return `${r.valores.map(v => rotuloTipoArma(v, cenario)).join(' ou ')} na mão`;
        case 'desarmado': return 'estar desarmado';
        case 'arma': { const a = acharArma(ficha, r.id); return a ? `${a.nome} equipada` : 'uma arma que não existe mais'; }
        case 'pacto': { const p = acharPacto(ficha, r.id); return p ? `Pacto com ${p.nome || 'o ser'} sincronizado` : 'um Pacto que não existe mais'; }
        default: return '';
    }
}

export function requisitoAtendido(ficha, r) {
    switch (r && r.tipo) {
        case 'ligado': return refLigada(ficha, r.ref).ok;
        case 'armaTipo': {
            const quer = new Set(r.valores.map(semAcento));
            return armasEquipadas(ficha).some(a => quer.has(semAcento(a.armaTipo)));
        }
        case 'desarmado': return armasEquipadas(ficha).length === 0;
        case 'arma': return armasEquipadas(ficha).some(a => a.id === idTexto(r.id));
        case 'pacto': { const p = acharPacto(ficha, r.id); return !!(p && p.ativo); }
        default: return true;
    }
}

// { ok, liberado, faltando: [textos], total } — `ok` também quando o Mestre liberou (liberado = true).
export function avaliarRequisitos(ficha, item, cenario = null) {
    const reqs = normalizarRequisitos(item && item.requisitos);
    if (reqs.length === 0) return { ok: true, liberado: false, faltando: [], total: 0 };
    const faltando = reqs.filter(r => !requisitoAtendido(ficha, r)).map(r => descreverRequisito(ficha, r, cenario));
    const liberado = !!(item && item.requisitosLiberados);
    return { ok: faltando.length === 0 || liberado, liberado: liberado && faltando.length > 0, faltando, total: reqs.length };
}

export const textoFaltaRequisitos = (item, av) => `"${(item && item.nome) || 'Esta Habilidade'}" precisa de: ${av.faltando.join(' · ')}.`;

// ---------- Origem e árvore ----------
export function descreverNasceDe(ficha, origem) {
    const o = normalizarOrigem(origem);
    if (!o) return '';
    if (o.tipo === 'poder') { const p = acharPoder(ficha, o.id); return p ? p.nome : '(removida)'; }
    if (o.tipo === 'tecnica') { const t = acharTecnica(ficha, o.id); return t ? t.nome : '(removida)'; }
    if (o.tipo === 'arma' || o.tipo === 'armaEspiritual') { const a = acharArma(ficha, o.id); return a ? a.nome : '(removida)'; }
    const p = acharPacto(ficha, o.id);
    return p ? `Pacto com ${p.nome || 'o ser'}` : '(removido)';
}

const chaveDe = (tipo, id) => `${tipo}:${idTexto(id)}`;
// Chave de um item de ficha.poderes / ficha.ataquesElementais.
export const chavePoder = (id) => chaveDe('poder', id);
export const chaveTecnica = (id) => chaveDe('tecnica', id);
const chaveOrigem = (o) => chaveDe(o.tipo, o.id);

// Todos os itens com origem: [{ chave, tipo: 'poder'|'tecnica', item, pai: chave }].
function itensComOrigem(ficha) {
    const saida = [];
    lista(ficha && ficha.poderes).forEach(p => { const o = p && normalizarOrigem(p.nasceDe); if (o) saida.push({ chave: chavePoder(p.id), tipo: 'poder', item: p, pai: chaveOrigem(o) }); });
    lista(ficha && ficha.ataquesElementais).forEach(t => { const o = t && normalizarOrigem(t.nasceDe); if (o) saida.push({ chave: chaveTecnica(t.id), tipo: 'tecnica', item: t, pai: chaveOrigem(o) }); });
    return saida;
}

// Filhas diretas de uma chave ('poder:12', 'tecnica:5', 'arma:3', 'pacto:x').
export function filhasDe(ficha, chave) {
    return itensComOrigem(ficha).filter(x => x.pai === chave);
}

// Chaves de todas as descendentes (para não deixar escolher uma filha como mãe: evitaria ciclo).
export function descendentesDe(ficha, chave) {
    const todos = itensComOrigem(ficha);
    const saida = new Set();
    const fila = [chave];
    while (fila.length && saida.size < 500) {
        const atual = fila.shift();
        todos.forEach(x => { if (x.pai === atual && !saida.has(x.chave)) { saida.add(x.chave); fila.push(x.chave); } });
    }
    return saida;
}

// Opções de origem para o item `chaveAtual` (exclui ele mesmo e as descendentes). Grupos na ordem do select.
export function opcoesDeOrigem(ficha, chaveAtual = '', rotuloCategoria = (c) => c) {
    const bloqueadas = chaveAtual ? descendentesDe(ficha, chaveAtual) : new Set();
    if (chaveAtual) bloqueadas.add(chaveAtual);
    const saida = [];
    lista(ficha && ficha.poderes).forEach(p => {
        if (!p || p.id === undefined || bloqueadas.has(chavePoder(p.id))) return;
        saida.push({ valor: chavePoder(p.id), origem: { tipo: 'poder', id: idTexto(p.id) }, nome: p.nome || 'Sem nome', grupo: rotuloCategoria(p.categoria) });
    });
    lista(ficha && ficha.ataquesElementais).forEach(t => {
        if (!t || t.id === undefined || bloqueadas.has(chaveTecnica(t.id))) return;
        saida.push({ valor: chaveTecnica(t.id), origem: { tipo: 'tecnica', id: idTexto(t.id) }, nome: t.nome || 'Sem nome', grupo: 'Técnicas Elementais' });
    });
    lista(ficha && ficha.inventario).filter(ehArma).forEach(a => {
        saida.push({ valor: chaveDe('arma', a.id), origem: { tipo: 'arma', id: idTexto(a.id) }, nome: a.nome || 'Arma', grupo: 'Armas' });
    });
    const ea = armaEspiritualDisponivel(ficha);
    if (ea) saida.push({ valor: chaveDe('armaEspiritual', ID_ARMA_ESPIRITUAL), origem: { tipo: 'armaEspiritual', id: ID_ARMA_ESPIRITUAL }, nome: ea.nome, grupo: 'Armas' });
    lista(ficha && ficha.seresSelados).forEach(s => {
        if (!s || s.id === undefined) return;
        saida.push({ valor: chaveDe('pacto', s.id), origem: { tipo: 'pacto', id: idTexto(s.id) }, nome: `Pacto com ${s.nome || 'o ser'}`, grupo: 'Pactos' });
    });
    return saida;
}

export const valorDaOrigem = (origem) => { const o = normalizarOrigem(origem); return o ? chaveOrigem(o) : ''; };

// O requisito que "exigir a origem" cria (só Poder/Técnica/Arma/Pacto têm um "ligado" para exigir).
export function requisitoDaOrigem(origem) {
    const o = normalizarOrigem(origem);
    if (!o) return null;
    if (o.tipo === 'poder' || o.tipo === 'tecnica') return { tipo: 'ligado', ref: { tipo: o.tipo, id: o.id } };
    if (o.tipo === 'arma' || o.tipo === 'armaEspiritual') return { tipo: 'arma', id: o.id };
    return { tipo: 'pacto', id: o.id };
}

export const mesmoRequisito = (a, b) => { const na = normalizarRequisito(a); const nb = normalizarRequisito(b); return !!na && !!nb && chaveRequisito(na) === chaveRequisito(nb); };

// Árvore completa para o painel 🌳: raízes = itens sem origem (ou com origem que não existe mais) + armas/pactos que têm filhas.
// Cada nó: { chave, tipo, nome, grupo, ligado, faltando, filhos: [...] }. `rotuloCategoria(categoria)` dá o grupo dos Poderes.
export function montarArvore(ficha, cenario = null, rotuloCategoria = (c) => c) {
    const comOrigem = itensComOrigem(ficha);
    const filhosPorPai = new Map();
    comOrigem.forEach(x => { if (!filhosPorPai.has(x.pai)) filhosPorPai.set(x.pai, []); filhosPorPai.get(x.pai).push(x); });
    const existentes = new Set();
    lista(ficha && ficha.poderes).forEach(p => p && existentes.add(chavePoder(p.id)));
    lista(ficha && ficha.ataquesElementais).forEach(t => t && existentes.add(chaveTecnica(t.id)));

    const visitados = new Set();
    const noDoItem = (chave, tipo, item) => {
        visitados.add(chave);
        const av = avaliarRequisitos(ficha, item, cenario);
        const filhos = (filhosPorPai.get(chave) || []).filter(f => !visitados.has(f.chave)).map(f => noDoItem(f.chave, f.tipo, f.item));
        return {
            chave, tipo, nome: item.nome || 'Sem nome',
            grupo: tipo === 'tecnica' ? 'Técnica Elemental' : rotuloCategoria(item.categoria),
            ligado: tipo === 'tecnica' ? !!item.equipado : !!item.ativa,
            faltando: av.liberado ? [] : av.faltando, liberado: av.liberado,
            filhos,
        };
    };
    const raizes = [];
    // Âncoras que não são Habilidades (armas e pactos) só aparecem se tiverem filhas.
    const ancoras = [];
    lista(ficha && ficha.inventario).filter(ehArma).forEach(a => ancoras.push({ chave: chaveDe('arma', a.id), nome: a.nome || 'Arma', grupo: 'Arma' }));
    const ea = armaEspiritualDisponivel(ficha);
    if (ea) ancoras.push({ chave: chaveDe('armaEspiritual', ID_ARMA_ESPIRITUAL), nome: ea.nome, grupo: 'Arma Espiritual' });
    lista(ficha && ficha.seresSelados).forEach(s => s && ancoras.push({ chave: chaveDe('pacto', s.id), nome: `Pacto com ${s.nome || 'o ser'}`, grupo: 'Pacto' }));

    const semPai = (item, tipo) => {
        const o = normalizarOrigem(item.nasceDe);
        if (!o) return true;
        const k = chaveOrigem(o);
        if (o.tipo === 'poder' || o.tipo === 'tecnica') return !existentes.has(k);
        return !ancoras.some(a => a.chave === k);
    };
    lista(ficha && ficha.poderes).forEach(p => { if (p && p.id !== undefined && semPai(p, 'poder') && !visitados.has(chavePoder(p.id))) raizes.push(noDoItem(chavePoder(p.id), 'poder', p)); });
    lista(ficha && ficha.ataquesElementais).forEach(t => { if (t && t.id !== undefined && semPai(t, 'tecnica') && !visitados.has(chaveTecnica(t.id))) raizes.push(noDoItem(chaveTecnica(t.id), 'tecnica', t)); });
    ancoras.forEach(a => {
        const filhos = (filhosPorPai.get(a.chave) || []).filter(f => !visitados.has(f.chave)).map(f => noDoItem(f.chave, f.tipo, f.item));
        if (filhos.length) raizes.push({ chave: a.chave, tipo: 'ancora', nome: a.nome, grupo: a.grupo, ligado: null, faltando: [], filhos });
    });
    // Ciclo antigo (A nasce de B e B de A): ninguém é raiz; entram soltos para não sumirem.
    comOrigem.forEach(x => { if (!visitados.has(x.chave)) raizes.push(noDoItem(x.chave, x.tipo, x.item)); });
    return raizes;
}

// ---------- Cascata: desliga o que perdeu o requisito ----------
// Desliga (no rascunho Immer) cada Habilidade ligada / Técnica equipada cujo requisito deixou de valer, em cascata
// (desligar a Forma desliga a filha, que desliga a neta...). `desligarPoder(ficha, id)` é quem desliga um Poder pelo
// caminho certo (custoPorTurno > desligarSemCascata: mantém a % dos vitais e remove o escudo). Devolve os nomes desligados.
// A cascata é SILENCIOSA de propósito: não dispara gatilhos poderDesligou nem o "ao desligar" (não foi um desligar à mão,
// como já acontece ao desligar por edição/exclusão). Quem chama avisa no Feed quando quiser.
//
// Caminhos do Firebase que a cascata pode ter mudado (para quem grava só campos, como os gatilhos): o "ligado" de tudo
// que tem requisito.
export function caminhosDaCascata(ficha) {
    const caminhos = [];
    lista(ficha && ficha.poderes).forEach((p, i) => { if (p && p.requisitos) caminhos.push(`poderes/${i}/ativa`); });
    lista(ficha && ficha.ataquesElementais).forEach((t, i) => { if (t && t.requisitos) caminhos.push(`ataquesElementais/${i}/equipado`); });
    return caminhos;
}
export function desligarSemRequisito(ficha, desligarPoder) {
    const nomes = [];
    if (!ficha) return nomes;
    for (let volta = 0; volta < 20; volta++) {
        let mudou = false;
        lista(ficha.poderes).forEach(p => {
            if (!p || !p.ativa || !(p.requisitos && typeof p.requisitos === 'object')) return;
            if (avaliarRequisitos(ficha, p).ok) return;
            if (typeof desligarPoder === 'function') desligarPoder(ficha, p.id); else p.ativa = false;
            if (!p.ativa) { nomes.push(p.nome); mudou = true; }
        });
        lista(ficha.ataquesElementais).forEach(t => {
            if (!t || !t.equipado || !t.requisitos) return;
            if (avaliarRequisitos(ficha, t).ok) return;
            t.equipado = false;
            nomes.push(t.nome);
            mudou = true;
        });
        if (!mudou) break;
    }
    return nomes;
}
