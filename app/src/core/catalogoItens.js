// ==========================================
// 🎒 CATÁLOGO DE ITENS (Compêndio, abaixo do Grimório Supremo) — lógica pura.
// O catálogo que a mesa vê = a lista que vem com o app (core/catalogoItensBase.js) + o que o Mestre criou ou mudou, guardado em
// mesas/<mesa>/itens: { catalogo: { <id>: entrada }, ocultos: { <id>: true }, pedidos, trocas, taxas }.
//   entrada = { id, nome, grupo, estilos: [ids], desc, peso, versoes: { <raridade>: item } }
// Cada versão já é um item de inventário (o mesmo formato do Arsenal e da Mochila), sem id nem quantidade. Editar um item que vem com o
// app grava uma entrada com o MESMO id, que vale no lugar dele; apagar esconde. Item que já está numa ficha não muda.
// ==========================================
import { ARMAS_BASE, EXPLOSIVOS_BASE, CONSUMIVEIS_BASE, MATERIAIS_BASE, TAXAS_SUGERIDAS } from './catalogoItensBase.js';
import { dadoPadrao, chaveDaRaridade, RARIDADES_PADRAO } from './danoRaridade.js';
import { normalizarSuporte, normalizarEscudoSuporte } from './suporte.js';
import { normalizarAplicaEstados } from './estadosGolpe.js';
import { nomeDoEstado } from './condicoes.js';
import { resumirEfeitoParaCartao } from './efeitoResumo.js';

export const GRUPOS_ITENS = [
    { id: 'armas', rotulo: '⚔️ Armas', tipo: 'arma' },
    { id: 'armaduras', rotulo: '🛡️ Armaduras', tipo: 'armadura' },
    { id: 'artefatos', rotulo: '💍 Artefatos', tipo: 'artefato' },
    { id: 'explosivos', rotulo: '💣 Explosivos', tipo: 'arma' },
    { id: 'pocoes', rotulo: '🧪 Poções e cura', tipo: 'consumivel' },
    { id: 'comida', rotulo: '🍙 Comida', tipo: 'consumivel' },
    { id: 'metais', rotulo: '⛏️ Metais', tipo: 'mundano' },
    { id: 'materiais', rotulo: '🪵 Materiais', tipo: 'mundano' },
    { id: 'municao', rotulo: '🏹 Munição', tipo: 'mundano' },
    { id: 'ferramentas', rotulo: '🧰 Ferramentas', tipo: 'mundano' },
    { id: 'misticos', rotulo: '📜 Selos e místicos', tipo: 'mundano' },
    { id: 'tecnologia', rotulo: '📱 Tecnologia', tipo: 'mundano' },
    { id: 'veiculos', rotulo: '🐎 Montarias e veículos', tipo: 'mundano' },
];
export const ESTILOS_ITENS = [
    { id: 'medieval', rotulo: '🏰 Medieval e fantasia', letra: 'm' },
    { id: 'oriental', rotulo: '🥷 Ninja e oriental', letra: 'o' },
    { id: 'moderno', rotulo: '🏙️ Moderno', letra: 'd' },
    { id: 'futurista', rotulo: '🚀 Futurista', letra: 'f' },
    { id: 'outros', rotulo: '🎩 Mais um pouco', letra: 'x' },
];
export const LIMITES_ITENS = { nome: 80, desc: 600, peso: 100000, entradas: 400, bytes: 40000, quantidade: 999 };

const IDS_GRUPOS = GRUPOS_ITENS.map(g => g.id);
const IDS_ESTILOS = ESTILOS_ITENS.map(e => e.id);
const grupoDe = (id) => GRUPOS_ITENS.find(g => g.id === id);
export const tipoDoGrupo = (grupo) => (grupoDe(grupo) || GRUPOS_ITENS[0]).tipo;
export const rotuloDoGrupo = (grupo) => (grupoDe(grupo) || { rotulo: grupo }).rotulo;
// Item que já existe numa ficha → em qual grupo ele entra.
export const grupoDoItem = (item) => ({ arma: 'armas', armadura: 'armaduras', artefato: 'artefatos', acessorio: 'artefatos', consumivel: 'pocoes' }[item && item.tipo] || 'materiais');

export const simplificarNome = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const cortar = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const numero = (v, min, max, padrao = 0) => { const n = Number(String(v ?? '').replace(',', '.')); return v === '' || v === null || v === undefined || !Number.isFinite(n) ? padrao : Math.max(min, Math.min(max, n)); };
const semIndefinidos = (o) => JSON.parse(JSON.stringify(o));

// ---------- a lista que vem com o app ----------
const RARIDADE_DA_LETRA = { C: 'comum', R: 'rara', A: 'avançada' };
const ORDEM_EFEITO = ['comum', 'rara', 'avançada'];
const estilosDe = (letras) => ESTILOS_ITENS.filter(e => String(letras).includes(e.letra)).map(e => e.id);
const idBase = (nome) => `base_${simplificarNome(nome).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;

const DURACAO_DO_ESTADO = { queimado: 2, sangrando: 2, envenenado: 2, dilacerante: 2 };
// Estados que tiram a vez ou a mira do alvo pedem teste resistido: Constituição dele contra a Destreza de quem acertou.
const COM_TESTE = new Set(['paralisado', 'dormindo', 'caido', 'impedido', 'cego', 'sufocado', 'emchoque']);
const estadosDaArma = (lista) => normalizarAplicaEstados((lista || []).map(([id, stacks]) => ({ id, stacks, duracao: DURACAO_DO_ESTADO[id] || 1, ...(COM_TESTE.has(id) ? { teste: { atributo: 'constituicao', contra: 'destreza' } } : {}) })));

function itemArma({ nome, raridade, armaTipo, alcance, desc, peso, estados }) {
    const d = dadoPadrao(raridade);
    return {
        nome, tipo: 'arma', elemento: 'Neutro', bonusTipo: 'dano_bruto', bonusValor: '0', armaTipo, raridade, dadosQtd: d.qtd, dadosFaces: d.faces, alcance,
        efeitos: [], efeitosPassivos: [], equipado: false, desc, peso, ...(estados && estados.length ? { aplicaEstados: estados } : {}),
    };
}
const itemDaMochila = ({ nome, tipo, raridade, desc, peso, suporte }) => ({ nome, tipo, raridade, desc, peso, dano: '', tipoDano: 'Físico', equipado: false, ...(suporte ? { suporte } : {}) });

function suporteDaLinha(e, i) {
    const s = { modo: 'uso', buffs: (e.buffs || []).map(([atributo, propriedade, valores, nome]) => ({ atributo, propriedade, valor: valores[i], nome })), duracaoModo: 'turnos', duracao: e.turnos || 3, acao: 'padrao', alvos: 'si' };
    if (e.cura) s.cura = { dadosQtd: 0, dadosFaces: 8, fixo: 0, percVida: e.cura[i] };
    if (e.energia) s.restaura = { dadosQtd: 0, dadosFaces: 8, fixo: 0, perc: e.energia.perc[i], energias: e.energia.quais };
    if (e.escudo) s.escudo = { valor: 0, percVida: e.escudo[i], tipo: 'escudo' };
    if (e.vidaTemp) s.escudo = { valor: 0, percVida: e.vidaTemp[i], tipo: 'vidaTemporaria' };
    // Um aliado (bandagem, kit) ou vários de uma vez, contando com quem usa (névoa).
    if (e.aliados) { s.alvos = e.aliados > 1 ? 'ambos' : 'aliados'; s.maxAlvos = e.aliados; }
    return normalizarSuporte(s);
}

function montarBase() {
    const lista = [];
    const por = (nome, grupo, letras, desc, peso, raridades, fazer) => lista.push({
        id: idBase(nome), nome, grupo, estilos: estilosDe(letras), desc, peso, doApp: true,
        versoes: Object.fromEntries([...raridades].map(l => [RARIDADE_DA_LETRA[l], fazer(RARIDADE_DA_LETRA[l])])),
    });
    const armas = (linhas, grupo) => linhas.forEach(([nome, armaTipo, alcance, peso, letras, raridades, desc, estados]) => {
        const aplica = estadosDaArma(estados);
        por(nome, grupo, letras, desc, peso, raridades, raridade => itemArma({ nome, raridade, armaTipo, alcance, desc, peso, estados: aplica }));
    });
    armas(ARMAS_BASE, 'armas');
    armas(EXPLOSIVOS_BASE, 'explosivos');
    CONSUMIVEIS_BASE.forEach(([nome, grupo, peso, letras, desc, efeito]) => por(nome, grupo, letras, desc, peso, efeito.raridades || 'CRA', (raridade) => itemDaMochila({
        nome, tipo: 'consumivel', raridade, desc, peso, suporte: suporteDaLinha(efeito, ORDEM_EFEITO.indexOf(raridade)),
    })));
    MATERIAIS_BASE.forEach(([nome, grupo, peso, letras, raridades, desc]) => por(nome, grupo, letras, desc, peso, raridades, raridade => itemDaMochila({ nome, tipo: 'mundano', raridade, desc, peso })));
    return lista;
}
let cacheBase = null;
export const catalogoBase = () => { if (!cacheBase) cacheBase = montarBase(); return cacheBase; };

// ---------- o que o Mestre cria ou muda ----------
// Item de inventário → só o que interessa a um modelo (sem id, quantidade, estado de uso e marcas de quem deu).
export function limparParaCatalogo(item) {
    const copia = semIndefinidos(item && typeof item === 'object' ? item : {});
    ['id', 'quantidade', 'concedidoEm', 'editadoEm', 'formaAtivaId', 'configAtivaId', 'usosRestantes', 'recargaRestante', 'armaVinculada', 'notasIA', 'geradaPorPoder', 'efeitosAtivos', 'pasta', 'doCatalogo'].forEach((k) => { delete copia[k]; });
    copia.equipado = false;
    return copia;
}

const positivo = (v, max, padrao) => (Number(String(v ?? '').replace(',', '.')) > 0 ? numero(v, 0, max, padrao) : padrao); // 0 ou vazio (ex.: era armadura) = o padrão
const comoLista = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).filter(Boolean);
function normalizarVersao(versao, { nome, tipo, raridade, desc, peso }) {
    const v = limparParaCatalogo(versao);
    const comuns = { nome, tipo, raridade, desc, peso, equipado: false };
    const suporte = normalizarSuporte(v.suporte);
    const extras = { ...(suporte ? { suporte } : {}) };
    delete v.suporte;
    if (tipo === 'consumivel' || tipo === 'mundano') return { ...comuns, dano: '', tipoDano: 'Físico', ...(tipo === 'consumivel' ? extras : {}) };
    const estados = normalizarAplicaEstados(v.aplicaEstados);
    delete v.aplicaEstados;
    const arma = tipo === 'arma';
    const padrao = dadoPadrao(raridade);
    return {
        ...v, ...comuns, elemento: v.elemento || 'Neutro', bonusTipo: v.bonusTipo || 'dano_bruto', bonusValor: String(v.bonusValor ?? '0'),
        armaTipo: arma ? cortar(v.armaTipo, 30).toLowerCase() || 'espada' : '',
        dadosQtd: arma ? Math.max(1, Math.round(positivo(v.dadosQtd, 1000, padrao.qtd))) : 0, dadosFaces: arma ? Math.max(1, Math.round(positivo(v.dadosFaces, 1000, padrao.faces))) : 0,
        alcance: arma ? positivo(v.alcance, 1000, 1) : 0,
        efeitos: comoLista(v.efeitos), efeitosPassivos: comoLista(v.efeitosPassivos),
        ...extras, ...(estados.length ? { aplicaEstados: estados } : {}),
    };
}

// A peça avulsa que o Mestre monta na Forja → item de inventário pronto (sem id), ou null sem nome.
export function normalizarVersaoAvulsa(versao, { nome, tipo, raridade, desc, peso = 0 }) {
    const limpoNome = cortar(nome, LIMITES_ITENS.nome);
    if (!limpoNome) return null;
    return { ...normalizarVersao(versao, { nome: limpoNome, tipo, raridade: chaveDaRaridade(raridade) || 'comum', desc: String(desc ?? '').trim().slice(0, LIMITES_ITENS.desc), peso: numero(peso, 0, LIMITES_ITENS.peso, 0) }), quantidade: 1 };
}

const idValido = (id) => /^(?:base|item)_[a-z0-9_]{1,80}$/.test(String(id ?? ''));
export const novoIdItem = (agora = Date.now(), sorteio = Math.random) => `item_${agora}_${Math.floor(sorteio() * 1e6)}`;

// Formulário (ou o que está no banco) → entrada válida, ou null quando falta nome ou versão.
export function normalizarEntrada(bruta) {
    const e = bruta && typeof bruta === 'object' ? bruta : {};
    const nome = cortar(e.nome, LIMITES_ITENS.nome);
    if (!nome || !idValido(e.id)) return null;
    const grupo = IDS_GRUPOS.includes(e.grupo) ? e.grupo : 'materiais';
    const tipo = tipoDoGrupo(grupo);
    const desc = String(e.desc ?? '').trim().slice(0, LIMITES_ITENS.desc);
    const peso = numero(e.peso, 0, LIMITES_ITENS.peso, 0);
    const versoes = {};
    Object.entries(e.versoes && typeof e.versoes === 'object' ? e.versoes : {}).forEach(([r, v]) => {
        const raridade = chaveDaRaridade(r);
        if (raridade && v && typeof v === 'object') versoes[raridade] = normalizarVersao(v, { nome, tipo, raridade, desc, peso });
    });
    if (!Object.keys(versoes).length) return null;
    const estilos = (Array.isArray(e.estilos) ? e.estilos : Object.values(e.estilos || {})).filter(x => IDS_ESTILOS.includes(x));
    return { id: String(e.id), nome, grupo, estilos: [...new Set(estilos)], desc, peso, versoes };
}

// O catálogo que aparece: a base + o do Mestre (mesmo id = o dele vale), sem os escondidos (o Mestre pode pedir para ver).
export function montarCatalogo(remoto, { comOcultos = false } = {}) {
    const r = remoto || {};
    const doMestre = new Map(Object.values(r.catalogo || {}).map(normalizarEntrada).filter(Boolean).map(e => [e.id, e]));
    const ocultos = r.ocultos || {};
    const lista = catalogoBase().map(b => (doMestre.has(b.id) ? { ...doMestre.get(b.id), doApp: true, editado: true } : b));
    const daBase = new Set(lista.map(e => e.id));
    doMestre.forEach((e) => { if (!daBase.has(e.id)) lista.push(e); });
    return lista.map(e => (ocultos[e.id] ? { ...e, oculto: true } : e)).filter(e => comOcultos || !e.oculto)
        .sort((a, b) => IDS_GRUPOS.indexOf(a.grupo) - IDS_GRUPOS.indexOf(b.grupo) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export const raridadesDaEntrada = (e) => RARIDADES_PADRAO.filter(r => e && e.versoes && e.versoes[r]);
export function filtrarItens(lista, { busca = '', grupo = '', estilo = '', raridade = '' } = {}) {
    const palavras = simplificarNome(busca).split(' ').filter(Boolean);
    return (lista || []).filter((e) => {
        if (grupo && e.grupo !== grupo) return false;
        if (estilo && !e.estilos.includes(estilo)) return false;
        if (raridade && !e.versoes[raridade]) return false;
        if (!palavras.length) return true;
        const primeira = e.versoes[raridadesDaEntrada(e)[0]] || {};
        const texto = simplificarNome(`${e.nome} ${e.desc} ${primeira.armaTipo || ''} ${rotuloDoGrupo(e.grupo)}`);
        return palavras.every(p => texto.includes(p));
    });
}
export const contarPorGrupo = (lista) => GRUPOS_ITENS.map(g => ({ ...g, total: (lista || []).filter(e => e.grupo === g.id).length }));
export const acharPorNome = (lista, nome) => { const alvo = simplificarNome(nome); return (alvo && (lista || []).find(e => simplificarNome(e.nome) === alvo)) || null; };

// Entrada + raridade + quantidade → o item pronto para entrar na ficha (sem id: core/mochilaItens.js > juntarItem dá um).
export function itemDoCatalogo(entrada, raridade, quantidade = 1) {
    const versao = entrada && entrada.versoes && entrada.versoes[chaveDaRaridade(raridade)];
    if (!versao) return null;
    return { ...semIndefinidos(versao), quantidade: quantidadeValida(quantidade) };
}
export const quantidadeValida = (q) => Math.max(1, Math.min(LIMITES_ITENS.quantidade, Math.floor(Number(q)) || 1));

// Os números do item em poucas palavras: "50d4 · alcance 2", "cura 25% da Vida · 30% de Mana".
const NOME_ENERGIA = { mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };
export function resumoDoItem(item) {
    if (!item) return [];
    const r = [];
    if (item.tipo === 'arma') { r.push(`${item.dadosQtd}d${item.dadosFaces}`); if (Number(item.alcance) > 1) r.push(`alcance ${item.alcance}`); }
    (item.aplicaEstados || []).forEach(e => r.push(`${nomeDoEstado(e.id)}${e.duracao ? ` (${e.duracao} t)` : ''}`));
    const s = item.suporte;
    if (s) {
        if (s.cura && s.cura.percVida) r.push(`cura ${s.cura.percVida}% da Vida`);
        if (s.cura && (s.cura.dadosQtd || s.cura.fixo)) r.push(`cura ${[s.cura.dadosQtd ? `${s.cura.dadosQtd}d${s.cura.dadosFaces}` : '', s.cura.fixo || ''].filter(Boolean).join(' + ')}`);
        if (s.restaura) {
            const quais = s.restaura.energias.length === 4 ? 'todas as energias' : s.restaura.energias.map(k => NOME_ENERGIA[k]).join(' e ');
            r.push(`${[s.restaura.perc ? `${s.restaura.perc}%` : '', s.restaura.dadosQtd ? `${s.restaura.dadosQtd}d${s.restaura.dadosFaces}` : '', s.restaura.fixo || ''].filter(Boolean).join(' + ')} de ${quais}`);
        }
        const esc = normalizarEscudoSuporte(s.escudo);
        if (esc) r.push(`${esc.tipo === 'vidaTemporaria' ? 'Vida temporária' : 'escudo'} ${[esc.percVida ? `${esc.percVida}% da Vida` : '', esc.valor || ''].filter(Boolean).join(' + ')}`);
        (s.buffs || []).forEach(b => r.push(resumirEfeitoParaCartao(b)));
        if (s.alvos === 'aliados') r.push('em aliado'); else if (s.alvos === 'ambos') r.push('em você e aliados');
    }
    [...(item.efeitosPassivos || []), ...(item.efeitos || [])].forEach(e => r.push(resumirEfeitoParaCartao(e)));
    return r.filter(Boolean);
}

// ---------- taxas de troca entre materiais ----------
export const LIMITE_TAXAS = 60;
export function normalizarTaxa(t) {
    const de = cortar(t && t.de, LIMITES_ITENS.nome);
    const para = cortar(t && t.para, LIMITES_ITENS.nome);
    if (!de || !para || simplificarNome(de) === simplificarNome(para) || !/^[A-Za-z0-9_-]{1,40}$/.test(String(t.id ?? ''))) return null;
    return { id: String(t.id), de, deQtd: quantidadeValida(t.deQtd), para, paraQtd: quantidadeValida(t.paraQtd) };
}
export const listarTaxas = (mapa) => Object.values(mapa || {}).map(normalizarTaxa).filter(Boolean).sort((a, b) => a.de.localeCompare(b.de, 'pt-BR') || a.para.localeCompare(b.para, 'pt-BR'));
export const taxasSugeridas = () => TAXAS_SUGERIDAS.map(([de, deQtd, para, paraQtd], i) => ({ id: `sug_${i + 1}`, de, deQtd, para, paraQtd }));
