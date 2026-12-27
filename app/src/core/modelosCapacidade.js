// ==========================================
// 📐 MODELOS GENÉRICOS (Grimório Supremo) — lógica pura. Um modelo é a versão comum de uma capacidade, SEM dono: o Mestre dá ou
// ensina uma cópia e cada personagem aprimora a sua (mudar a cópia nunca mexe no modelo, e vice-versa).
// Fica em mesas/<mesa>/registro/modelos/<id> = { id, tipo, item, criadoEm, atualizadoEm }.
// Fora daqui: Singularidade (nunca se copia) e Habilidade de Raça (tem a biblioteca própria, core/bibliotecaRacial.js).
// ==========================================
import { prepararItemEnsinado, TIPO_PODER, TIPO_TECNICA } from './ensinar';
import { temChaveInvalida } from './backupFicha';
import { categoriaDoPoderFicha, infoCategoriaPoder, poderEhCopiavel, idCategoriaPoder, MENSAGEM_SINGULARIDADE_NAO_COPIA } from './categoriasPoder';
import { ehHabilidadeDeRaca } from './racas';

export const DONO_MODELO = '📐 Modelo';
export const LIMITE_MODELOS = 400; // cabe os pacotes prontos de técnicas (core/pacotesTecnicas.js)
export const LIMITE_BYTES_MODELO_GENERICO = 60000;
export const LIMITE_NOME_MODELO = 60;
export const LIMITE_DESCRICAO_MODELO = 2000;
export const CATEGORIAS_DE_MODELO = ['habilidade', 'forma', 'poder', 'ocular', 'infinity'];

const idValido = (v) => /^mod_[A-Za-z0-9_-]{1,50}$/.test(String(v ?? ''));
// Compara já no tamanho em que o nome é gravado no modelo.
const nomeCurto = (v) => String(v || '').trim().slice(0, LIMITE_NOME_MODELO).trim().toLowerCase();
const nomeIgual = (a, b) => nomeCurto(a) === nomeCurto(b);

// Motivo de a capacidade não poder virar modelo ('' = pode).
export function motivoNaoViraModelo(item, tipo) {
    if (tipo !== TIPO_PODER && tipo !== TIPO_TECNICA) return 'Tipo inválido.';
    if (!item || !String(item.nome || '').trim()) return 'Precisa de um nome.';
    if (tipo === TIPO_PODER && !poderEhCopiavel(item)) return MENSAGEM_SINGULARIDADE_NAO_COPIA;
    if (tipo === TIPO_PODER && ehHabilidadeDeRaca(item)) return 'Habilidade de Raça usa a biblioteca de Raças.';
    return '';
}

// Tira tudo o que é do dono: estado de uso, Maestria, origem, notas e marcas do Mestre.
export function limparParaModelo(item, tipo) {
    const copia = prepararItemEnsinado(item);
    ['armaVinculada', 'pasta', 'ensinadoPor', 'notasIA', 'maestria', 'origemBiblioteca', 'racasAcesso', 'percentualMinimo'].forEach((k) => { delete copia[k]; });
    delete copia.ativa;
    delete copia.equipado;
    if (copia.genjutsu) { const { maestria, ...semMaestria } = copia.genjutsu; copia.genjutsu = semMaestria; }
    if (tipo === TIPO_PODER) copia.categoria = categoriaDoPoderFicha(copia);
    copia.nome = String(copia.nome || '').trim().slice(0, LIMITE_NOME_MODELO).trim();
    return copia;
}

export function listarModelos(mapa) {
    return Object.values(mapa && typeof mapa === 'object' ? mapa : {})
        .filter(m => m && idValido(m.id) && m.item && typeof m.item.nome === 'string' && !motivoNaoViraModelo(m.item, m.tipo))
        .sort((a, b) => a.item.nome.localeCompare(b.item.nome, 'pt-BR'));
}

export const modeloComNome = (modelos, tipo, nome) => listarModelos(modelos).find(m => m.tipo === tipo && nomeIgual(m.item.nome, nome)) || null;

// Cria (ou atualiza, com `anterior`) um modelo: { ok, modelo } ou { ok: false, erro }.
export function montarModelo({ item, tipo, modelos, anterior = null, agora = Date.now(), sorteio = Math.random }) {
    const motivo = motivoNaoViraModelo(item, tipo);
    if (motivo) return { ok: false, erro: motivo };
    const limpo = limparParaModelo(item, tipo);
    if (temChaveInvalida(limpo)) return { ok: false, erro: 'Isso tem campos com nomes que o servidor não aceita (. # $ [ ] /).' };
    if (JSON.stringify(limpo).length > LIMITE_BYTES_MODELO_GENERICO) return { ok: false, erro: 'Grande demais para um modelo (reduza textos ou imagens).' };
    const repetido = modeloComNome(modelos, tipo, limpo.nome);
    if (repetido && (!anterior || repetido.id !== anterior.id)) return { ok: false, erro: `Já existe o modelo "${repetido.item.nome}".` };
    if (!anterior && listarModelos(modelos).length >= LIMITE_MODELOS) return { ok: false, erro: `Limite de ${LIMITE_MODELOS} modelos.` };
    const id = anterior ? anterior.id : `mod_${agora}_${Math.floor(sorteio() * 1e6)}`;
    return { ok: true, modelo: { id, tipo, item: limpo, criadoEm: anterior ? anterior.criadoEm || agora : agora, atualizadoEm: agora } };
}

// Poder em branco criado direto no Grimório Supremo (os efeitos são montados depois, numa ficha, e voltam com "Atualizar modelo").
export function itemEmBranco({ nome, categoria, descricao }) {
    const cat = CATEGORIAS_DE_MODELO.includes(idCategoriaPoder(categoria)) ? idCategoriaPoder(categoria) : 'habilidade';
    return {
        nome: String(nome || '').trim().slice(0, LIMITE_NOME_MODELO),
        descricao: String(descricao || '').trim().slice(0, LIMITE_DESCRICAO_MODELO),
        categoria: cat, vertente: '', elemento: '', elementosAfetados: '', efeitos: [], efeitosPassivos: [], formas: [],
        imagemUrl: '', dadosQtd: 0, dadosFaces: 20, custoPercentual: 0, alcance: 1, area: 0, armaVinculada: '',
    };
}

// O modelo no formato do catálogo (core/registroCapacidades.js > indexarCapacidades).
export function capacidadeDoModelo(modelo) {
    const categoria = modelo.tipo === TIPO_PODER ? categoriaDoPoderFicha(modelo.item) : 'tecnica';
    return {
        chave: `modelo__${modelo.id}`, dono: DONO_MODELO, ehModelo: true, ehNpc: false, tipo: modelo.tipo, categoria,
        rotuloCategoria: modelo.tipo === TIPO_PODER ? (infoCategoriaPoder(categoria).nome || categoria) : 'Técnica elemental',
        nome: modelo.item.nome, descricao: String(modelo.item.descricao || modelo.item.desc || '').slice(0, 600),
        copiavel: true, item: modelo.item, modelo,
    };
}
