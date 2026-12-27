// ==========================================
// 📚 SEXTA-FEIRA NO GRIMÓRIO SUPREMO — lógica pura.
//
// O Grimório Supremo (modelos genéricos em mesas/<mesa>/registro/modelos, core/modelosCapacidade.js) vira um "alvo" das
// ferramentas de criação e edição da Sexta: alvo = "Supremo" cria um modelo novo ou edita um que já existe, sempre por
// cartão (Aplicar / ↩️ Desfazer), e só o Mestre (Co-Mestre) mexe nele — como no próprio Grimório Supremo.
//
// Para reaproveitar todo o caminho das propor_* (validação, edição campo a campo, ajuste do cartão), os modelos são
// mostrados como uma "ficha" de mentira: Habilidades/Poderes em `poderes` e Técnicas em `ataquesElementais`, cada item
// com o id do modelo. Gravar de verdade é aqui: planejarCriacaoNoSupremo / planejarEdicaoNoSupremo devolvem o modelo
// pronto para services/registro-sync.js (salvarModelo).
// ==========================================
import { listarModelos, montarModelo, capacidadeDoModelo } from './modelosCapacidade.js';
import { TIPO_PODER, TIPO_TECNICA } from './ensinar.js';
import { aplicarMudancas } from './edicaoSexta.js';
import { jogadorVeCapacidade } from './registroCapacidades.js';

export const ALVO_SUPREMO = 'Grimório Supremo';
// Tipo da proposta da Sexta → tipo do modelo (o Supremo guarda Habilidades/Formas/Poderes e Técnicas Elementais).
export const TIPO_MODELO_POR_PROPOSTA = { poder: TIPO_PODER, magia: TIPO_TECNICA };
export const CAMPO_POR_TIPO_MODELO = { [TIPO_PODER]: 'poderes', [TIPO_TECNICA]: 'ataquesElementais' };
export const ERRO_TIPO_SUPREMO = 'O Grimório Supremo guarda só Habilidades/Formas/Poderes (propor_habilidade) e Técnicas Elementais (propor_magia).';
export const ERRO_SO_MESTRE_SUPREMO = 'Só o Mestre (ou Co-Mestre) mexe no Grimório Supremo. Para a sua ficha, use o seu nome como alvo; para pedir algo do Supremo, use o botão Solicitar na aba Lore › Grimório Supremo.';

const normalizar = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// "Supremo", "Grimório Supremo", "o grimório supremo", "Registro", "modelos"…
export function ehAlvoSupremo(nome) {
    const n = normalizar(nome).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!n) return false;
    return ['supremo', 'grimorio supremo', 'o grimorio supremo', 'registro', 'registro de capacidades', 'modelos', 'modelos genericos'].includes(n);
}

// A "ficha" de mentira com os modelos (o id de cada item é o id do modelo).
export function fichaDoSupremo(modelos) {
    const lista = listarModelos(modelos);
    const comoItem = (m) => ({ ...m.item, id: m.id });
    return {
        bio: { nome: ALVO_SUPREMO },
        poderes: lista.filter(m => m.tipo === TIPO_PODER).map(comoItem),
        ataquesElementais: lista.filter(m => m.tipo === TIPO_TECNICA).map(comoItem),
        inventario: [], combos: [], followUps: [], contadores: [],
        ehSupremo: true,
    };
}

// O item do modelo de volta ao formato guardado (sem o id de mentira, com o id original do item se ele tinha um).
function itemSemIdDeMentira(itemEditado, original) {
    const item = { ...itemEditado };
    if (original && original.id !== undefined) item.id = original.id;
    else delete item.id;
    return item;
}

// Cartão de criação → { ok, modelo } | { ok: false, erro }. Nome repetido não cria outro (edite o que existe).
export function planejarCriacaoNoSupremo({ tipo, objeto, modelos, agora = Date.now(), sorteio = Math.random }) {
    const tipoModelo = TIPO_MODELO_POR_PROPOSTA[tipo];
    if (!tipoModelo) return { ok: false, erro: ERRO_TIPO_SUPREMO };
    if (!objeto || typeof objeto !== 'object') return { ok: false, erro: 'O cartão está vazio.' };
    const item = { ...objeto };
    delete item.id;
    return montarModelo({ item, tipo: tipoModelo, modelos, agora, sorteio });
}

// Cartão de edição ({ campo, id, valores, chaves }) → { ok, modelo, anterior } | { ok: false, erro } | null (o modelo sumiu).
export function planejarEdicaoNoSupremo({ campo, id, valores, chaves, modelos, agora = Date.now() }) {
    const anterior = listarModelos(modelos).find(m => m.id === String(id));
    if (!anterior || CAMPO_POR_TIPO_MODELO[anterior.tipo] !== campo) return null;
    const editado = aplicarMudancas({ ...anterior.item, id: anterior.id }, valores, chaves);
    const r = montarModelo({ item: itemSemIdDeMentira(editado, anterior.item), tipo: anterior.tipo, modelos, anterior, agora });
    return r.ok ? { ...r, anterior } : r;
}

// ↩️ Desfazer uma criação: só apaga se o modelo ainda for o que este cartão gravou (mesmo carimbo de criação).
export function podeApagarModeloCriado(modelos, gravado) {
    if (!gravado || !gravado.modeloId) return false;
    const atual = modelos && modelos[gravado.modeloId];
    return !!(atual && Number(atual.criadoEm) === Number(gravado.criadoEm));
}

// Modelos que quem pergunta enxerga: o Mestre vê todos; o jogador, só os liberados para ele (como na aba).
export function modelosVisiveis(registro, { isMestre, meuNome } = {}) {
    const lista = listarModelos(registro && registro.modelos);
    if (isMestre) return lista;
    const liberacoes = (registro && registro.liberacoes) || {};
    return lista.filter(m => jogadorVeCapacidade(liberacoes, capacidadeDoModelo(m).chave, meuNome));
}
