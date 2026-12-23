// ==========================================
// 🧩 EDIÇÃO DAS HABILIDADES DE DENTRO DE UM PODER — lógica pura.
//
// As habilidades de um Poder (o Genjutsu do Sharingan, as técnicas de uma Forma…) são itens próprios de ficha.poderes
// que "nascem" dele (nasceDe = o Poder; core/migrarHabilidadesDoPoder.js > itemDaHabilidade). Quando a Sexta-Feira edita
// o Poder que já está na ficha, ela pode também criar, ajustar e tirar essas habilidades: aqui sai o plano
// ({ criar, atualizar, remover }), as linhas do cartão e a aplicação (e o ↩️ Desfazer) numa lista da ficha.
// Nada aqui fala com o Firebase nem com a tela.
// ==========================================
import { itemDaHabilidade, idMigrado } from './migrarHabilidadesDoPoder.js';
import { normalizarDireto } from './usoDireto.js';
import { normalizarTipoAcao } from './acoesTecnica.js';
import { semAcento } from './requisitosHabilidade.js';

export const MAX_FILHAS_POR_EDICAO = 30;
// Os campos de uma habilidade que a Sexta-Feira cuida; o resto do item (imagem, efeitos que o dono pôs, estado em jogo…) fica.
export const CHAVES_DA_FILHA = ['nome', 'descricao', 'tipoAcao', 'direto', 'custoPorTurno', 'usosMax', 'usosPor', 'recargaTurnos', 'genjutsu', 'requisitos'];

const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
// Custo por turno: o app grava um custo só como objeto ({ modo, valor, energia }) e vários como lista.
const custosDe = (v) => (v && typeof v === 'object' && !Array.isArray(v) && 'energia' in v ? [v] : lista(v));
// Igualdade de um campo da habilidade (custo como lista, para um objeto e uma lista de um item serem iguais).
const igualCampo = (k, a, b) => (k === 'custoPorTurno' ? igual(custosDe(a), custosDe(b)) : igual(a, b));
// Item de uso direto (core/usoDireto.js): só nele a Sexta-Feira cuida de efeitos, ação, custo…; nos outros, nome e descrição.
const ehDireta = (item) => !!item && item.uso === 'direto';
const CHAVES_DA_FILHA_SOLTA = ['nome', 'descricao'];
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const limpo = (v) => JSON.parse(JSON.stringify(v ?? null));

// O requisito "este Poder ligado" de uma filha.
const ehRequisitoDaMae = (r, maeId) => !!(r && r.tipo === 'ligado' && r.ref && r.ref.tipo === 'poder' && String(r.ref.id) === String(maeId));

// As habilidades que nascem deste Poder (itens de ficha.poderes com nasceDe = ele).
export function filhasDoPoder(ficha, poderId) {
    if (poderId === undefined || poderId === null) return [];
    return lista(ficha && ficha.poderes).filter(p => p.nasceDe && p.nasceDe.tipo === 'poder' && String(p.nasceDe.id) === String(poderId) && String(p.id) !== String(poderId));
}

// O item de volta no formato de entrada das habilidades (core/habilidadesPoder.js > normalizarHabilidade), para a edição
// partir do que já existe: o que a Sexta-Feira não mandar fica como estava.
export function habilidadeDaFilha(item, maeId) {
    if (!item) return null;
    const d = normalizarDireto(item.direto);
    const saida = {
        nome: String(item.nome || ''),
        descricao: item.descricao || '',
        tipo: d.passiva ? 'passiva' : (normalizarTipoAcao(item.tipoAcao) || 'acao'),
    };
    Object.keys(d).forEach((k) => { if (k !== 'passiva') saida[k] = d[k]; });
    if (item.genjutsu) saida.genjutsu = item.genjutsu;
    const custos = custosDe(item.custoPorTurno);
    if (custos.length) saida.custo = custos.length === 1 ? custos[0] : custos;
    if (item.usosMax) { saida.usosMax = item.usosMax; saida.usosPor = item.usosPor || 'descanso'; }
    if (item.recargaTurnos) saida.recargaTurnos = item.recargaTurnos;
    if (!lista(item.requisitos).some(r => ehRequisitoDaMae(r, maeId))) saida.semPoderLigado = true;
    return saida;
}

// Junta o que a Sexta-Feira mandou com a habilidade que já existe (achada pelo nome, ou por `nomeAtual` para renomear).
// Devolve [{ filhaId|null, bruto }] para normalizar, e os avisos do que não deu para casar.
export function casarHabilidadesDaEdicao(ficha, poder, brutas, avisos = []) {
    const filhas = filhasDoPoder(ficha, poder && poder.id);
    const porNome = (n) => filhas.find(f => semAcento(f.nome) === semAcento(n));
    const usadas = new Set();
    const saida = [];
    lista(brutas).slice(0, MAX_FILHAS_POR_EDICAO).forEach((b) => {
        const nome = String(b.nome ?? '').trim();
        if (!nome) return;
        const nomeAtual = String(b.nomeAtual ?? '').trim();
        let filha = nomeAtual ? porNome(nomeAtual) : porNome(nome);
        if (nomeAtual && !filha) avisos.push(`Não achei a habilidade "${nomeAtual}" dentro de "${poder.nome}" para renomear: "${nome}" entra como nova.`);
        if (filha && usadas.has(String(filha.id))) filha = null;
        if (filha) usadas.add(String(filha.id));
        const { nomeAtual: _ignorado, ...resto } = b;
        saida.push({ filhaId: filha ? filha.id : null, bruto: filha ? { ...habilidadeDaFilha(filha, poder.id), ...resto } : resto, enviados: Object.keys(resto) });
    });
    return saida;
}

// O item de uma habilidade (já normalizada) deste Poder, com o id que ela terá na ficha.
function itemDaFilha(hab, poder, filhaExistente) {
    const novo = itemDaHabilidade(hab, poder);
    if (!filhaExistente) return novo;
    // Requisitos que o dono pôs (além do "Poder ligado") ficam.
    const outros = lista(filhaExistente.requisitos).filter(r => !ehRequisitoDaMae(r, poder.id));
    // O requisito "Poder ligado" que já existe fica como está (só some se ela marcar semPoderLigado).
    const maeAntes = lista(filhaExistente.requisitos).filter(r => ehRequisitoDaMae(r, poder.id));
    const precisaDaMae = lista(novo.requisitos).length > 0;
    const requisitos = precisaDaMae && maeAntes.length ? lista(filhaExistente.requisitos)
        : precisaDaMae ? [...lista(novo.requisitos), ...outros] : outros;
    return { ...novo, id: filhaExistente.id, ...(requisitos.length ? { requisitos } : { requisitos: undefined }) };
}

// 🧩 O plano da edição: pares [{ filhaId, hab }] (hab já normalizada) + nomes a tirar.
// { criar: [item], atualizar: [{ id, nome, chaves, antes, depois }], remover: [{ id, nome, item }] }.
export function planejarFilhas(ficha, poder, pares, removerNomes = [], avisos = []) {
    const plano = { criar: [], atualizar: [], remover: [] };
    if (!poder) return plano;
    const filhas = filhasDoPoder(ficha, poder.id);
    const existentes = new Set(lista(ficha && ficha.poderes).map(p => String(p.id)));
    const tocadas = new Set();
    lista(pares).forEach(({ filhaId, hab, enviados }) => {
        if (!hab || !hab.nome) return;
        const filha = filhaId !== null && filhaId !== undefined ? filhas.find(f => String(f.id) === String(filhaId)) : null;
        if (filha) {
            tocadas.add(String(filha.id));
            const novo = itemDaFilha(hab, poder, filha);
            // Item que nasce do Poder mas não é de uso direto (uma Forma, uma Habilidade de ligar…): por aqui só nome e descrição.
            const direta = ehDireta(filha);
            if (!direta && Array.isArray(enviados) && enviados.some(k => !['nome', 'descricao'].includes(k))) {
                avisos.push(`"${filha.nome}" não é de uso direto: por aqui só nome e descrição mudam. Para o resto, edite-a direto (editar = "${filha.nome}").`);
            }
            const chaves = (direta ? CHAVES_DA_FILHA : CHAVES_DA_FILHA_SOLTA).filter(k => !igualCampo(k, filha[k], novo[k]));
            if (!chaves.length) return;
            const antes = {};
            const depois = {};
            chaves.forEach((k) => { if (filha[k] !== undefined) antes[k] = limpo(filha[k]); if (novo[k] !== undefined) depois[k] = limpo(novo[k]); });
            plano.atualizar.push({ id: filha.id, nome: String(novo.nome || filha.nome || ''), chaves, antes, depois });
            return;
        }
        const item = limpo(itemDaFilha(hab, poder, null));
        if (existentes.has(String(item.id))) item.id = idMigrado(poder.id, `${hab.id}_${plano.criar.length}`);
        existentes.add(String(item.id));
        plano.criar.push(item);
    });
    (Array.isArray(removerNomes) ? removerNomes : []).forEach((n) => {
        const alvo = String(n ?? '').trim();
        if (!alvo) return;
        const filha = filhas.find(f => String(f.id) === alvo || semAcento(f.nome) === semAcento(alvo));
        if (!filha) { avisos.push(`Não achei a habilidade "${alvo}" dentro de "${poder.nome}" para tirar.`); return; }
        if (tocadas.has(String(filha.id))) { avisos.push(`"${filha.nome}" foi ajustada e também pedida para sair: ficou (só o ajuste vale).`); return; }
        if (plano.remover.some(r => String(r.id) === String(filha.id))) return;
        plano.remover.push({ id: filha.id, nome: String(filha.nome || ''), item: limpo(filha) });
    });
    return plano;
}

export const temMudancaNasFilhas = (filhas) => !!(filhas && ((filhas.criar || []).length || (filhas.atualizar || []).length || (filhas.remover || []).length));

const ROTULO_CHAVE_FILHA = {
    nome: 'nome', descricao: 'descrição', tipoAcao: 'ação', direto: 'efeitos', custoPorTurno: 'custo', usosMax: 'usos', usosPor: 'usos',
    recargaTurnos: 'recarga', genjutsu: 'Genjutsu', requisitos: 'requisito',
};

// Linhas do cartão: "🧩 + Genjutsu", "🧩 ~ Ver Fraquezas (descrição, efeitos)", "🧩 − Visão de Fluxo".
export function linhasDasFilhas(filhas) {
    if (!temMudancaNasFilhas(filhas)) return [];
    const linhas = [];
    (filhas.criar || []).forEach(i => linhas.push(`🧩 Habilidade nova: + ${i.nome || 'Sem nome'}`));
    (filhas.atualizar || []).forEach((u) => {
        const partes = [...new Set((u.chaves || []).map(k => ROTULO_CHAVE_FILHA[k] || k))];
        const renomeada = (u.chaves || []).includes('nome') && u.antes && u.antes.nome ? ` (era "${u.antes.nome}")` : '';
        linhas.push(`🧩 Habilidade ajustada: ~ ${u.nome || 'Sem nome'}${renomeada}${partes.length ? ` · ${partes.join(', ')}` : ''}`);
    });
    (filhas.remover || []).forEach(r => linhas.push(`🧩 Habilidade tirada: − ${r.nome || 'Sem nome'}`));
    return linhas;
}

// Grava `valores[k]` por cima de `item` em cada chave (ausente = apaga). Sem chaves de estado/identidade (quem chama garante).
function comChaves(item, valores, chaves) {
    const saida = { ...item };
    (Array.isArray(chaves) ? chaves : []).forEach((k) => {
        if (typeof k !== 'string' || k === 'id') return;
        if (!valores || valores[k] === undefined) delete saida[k];
        else saida[k] = valores[k];
    });
    return saida;
}

// ✏️ Aplica (ou desfaz) a edição de um item e das habilidades que nascem dele numa lista da ficha.
// `aplicarItem(item, valores, chaves)` grava os campos do item principal (core/edicaoSexta.js > aplicarMudancas).
// { lista, achou }: achou = o item principal está na lista (sem ele, nada muda).
export function aplicarEdicaoNaLista(atual, { id, valores, chaves, filhas = null, desfazer = false, agora = Date.now(), aplicarItem }) {
    const base = lista(atual);
    const achou = base.some(i => String(i.id) === String(id));
    if (!achou) return { lista: base, achou: false };
    let saida = base.map(i => (String(i.id) === String(id) ? { ...aplicarItem(i, valores, chaves), editadoEm: agora } : i));
    if (!temMudancaNasFilhas(filhas)) return { lista: saida, achou: true };
    const criar = lista(filhas.criar);
    const atualizar = lista(filhas.atualizar);
    const remover = lista(filhas.remover);
    if (!desfazer) {
        const ids = new Set(remover.map(r => String(r.id)));
        saida = saida.filter(i => !ids.has(String(i.id)));
        atualizar.forEach((u) => { saida = saida.map(i => (String(i.id) === String(u.id) ? { ...comChaves(i, u.depois, u.chaves), editadoEm: agora } : i)); });
        const presentes = new Set(saida.map(i => String(i.id)));
        criar.forEach((c) => { if (!presentes.has(String(c.id))) { saida.push({ ...limpo(c), concedidoEm: agora }); presentes.add(String(c.id)); } });
    } else {
        const ids = new Set(criar.map(c => String(c.id)));
        saida = saida.filter(i => !ids.has(String(i.id)));
        atualizar.forEach((u) => { saida = saida.map(i => (String(i.id) === String(u.id) ? { ...comChaves(i, u.antes, u.chaves), editadoEm: agora } : i)); });
        const presentes = new Set(saida.map(i => String(i.id)));
        remover.forEach((r) => { if (r.item && !presentes.has(String(r.id))) { saida.push({ ...limpo(r.item), concedidoEm: agora }); presentes.add(String(r.id)); } });
    }
    return { lista: saida, achou: true };
}
