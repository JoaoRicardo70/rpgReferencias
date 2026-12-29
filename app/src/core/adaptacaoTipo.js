// ==========================================
// 🧬 ADAPTAÇÃO POR TIPO DE ATAQUE — lógica pura (a Adaptação por diferença de Poder é outra coisa: core/adaptacao.js).
// Efeito `adaptacao_tipo` (propriedade BASE): cada golpe recebido na luta dá N% de resistência contra os PRÓXIMOS golpes do mesmo tipo, até o
// teto (`adaptacao_tipo_teto`; sem ele, 50%; 100 = chega à imunidade). Com vários efeitos, vale o maior de cada um.
// Tipo = o elemento e cada Tipo de Dano do golpe; sem nenhum dos dois, Físico. Se o golpe tem vários tipos, vale a maior resistência (não somam).
//   ficha.combate.adaptacaoTipos = { marco, golpes: { raio: 3, 'dano:cortante': 1 }, ultimo: { ts, tipos: [] } }
// `marco` = chave do Feed do último golpe contado (as chaves são ordenadas pelo tempo); `ultimo` = para a aba Defesa não contar o golpe que ela ainda
// está recebendo. Só conta na luta e zera quando ela acaba. Quem conta é hooks/useAdaptacaoPorTipo.js.
// ==========================================
import { listarEfeitosDeAtributo } from './percepcaoPoder.js';
import { chaveElemento } from './elementos.js';
import { PREFIXO_TIPO_DANO, normalizarTiposDano } from './tiposDano.js';
import { rotuloAlvoDano } from './alvoDano.js';
import { contarGolpesInfinitos, precisaContarGolpes, chaveDoGolpe } from './adaptacaoInfinita.js';

export const ATRIBUTO_ADAPTACAO_TIPO = 'adaptacao_tipo';
export const ATRIBUTO_ADAPTACAO_TIPO_TETO = 'adaptacao_tipo_teto';
export const TETO_PADRAO_ADAPTACAO_TIPO = 50;
export const CAMINHO_ADAPTACAO_TIPOS = 'combate/adaptacaoTipos';
const MAX_GOLPES = 9999;

const paraChave = (v) => String(v || '').replace(/[.#$[\]/]/g, '_');
const mesmoNome = (a, b) => { const n = (v) => paraChave(v).trim().toLowerCase(); return !!n(a) && n(a) === n(b); };
const rotuloDoTipo = (tipo) => (tipo === 'fisico' ? 'Físico' : rotuloAlvoDano(tipo));
const maior = (lista) => Math.min(100, Math.max(0, ...lista.map(e => e.valor)));

// Os tipos de um golpe, como ficam gravados.
export function tiposDoGolpe(elemento, tiposDano) {
    const el = chaveElemento(elemento);
    const tipos = [...(el && el !== 'fisico' ? [paraChave(el)] : []), ...normalizarTiposDano(tiposDano).map(t => `${PREFIXO_TIPO_DANO}${t}`)];
    return tipos.length > 0 ? tipos : ['fisico'];
}

// { nome, porGolpe, teto } da ficha, ou null se ela não se adapta.
export function adaptacaoTipoDaFicha(ficha) {
    const efeitos = listarEfeitosDeAtributo(ficha, ATRIBUTO_ADAPTACAO_TIPO).filter(e => e.valor > 0).sort((a, b) => b.valor - a.valor);
    if (efeitos.length === 0) return null;
    const tetos = listarEfeitosDeAtributo(ficha, ATRIBUTO_ADAPTACAO_TIPO_TETO).filter(e => e.valor > 0);
    return { nome: efeitos[0].nome || 'Adaptação', porGolpe: maior(efeitos), teto: tetos.length > 0 ? maior(tetos) : TETO_PADRAO_ADAPTACAO_TIPO };
}

const dadosDe = (ficha) => (ficha && ficha.combate && ficha.combate.adaptacaoTipos) || null;
const golpesDe = (dados, tipo) => Math.max(0, Math.floor(Number(dados && dados.golpes && dados.golpes[tipo]) || 0));

// O que a ficha já acumulou: [{ tipo, rotulo, golpes, percentual }], do mais resistente para o menos.
export function listarAdaptacoes(ficha) {
    const dados = dadosDe(ficha);
    const regra = adaptacaoTipoDaFicha(ficha);
    return Object.keys((dados && dados.golpes) || {}).filter(t => golpesDe(dados, t) > 0)
        .map(tipo => ({ tipo, rotulo: rotuloDoTipo(tipo), golpes: golpesDe(dados, tipo), percentual: regra ? Math.min(regra.teto, golpesDe(dados, tipo) * regra.porGolpe) : 0 }))
        .sort((a, b) => b.golpes - a.golpes || a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
}

// A resistência que vale contra um golpe: { nome, fonte, tipo, percentual } ou null (core/reducaoDano.js).
export function resistenciaAdaptada(ficha, elemento, tiposDano) {
    const dados = dadosDe(ficha);
    if (!dados || !dados.golpes) return null;
    const regra = adaptacaoTipoDaFicha(ficha);
    if (!regra) return null;
    const tipo = tiposDoGolpe(elemento, tiposDano).sort((a, b) => golpesDe(dados, b) - golpesDe(dados, a))[0];
    const percentual = Math.min(regra.teto, golpesDe(dados, tipo) * regra.porGolpe);
    return percentual > 0 ? { nome: `${regra.nome} (${rotuloDoTipo(tipo)})`, fonte: regra.nome, tipo, percentual } : null;
}

// Um Acerto só explica o Dano rolado logo depois dele (a entrada de dano guarda o ÚLTIMO Acerto do atacante, por mais velho que seja).
const VALIDADE_DO_ACERTO_MS = 10 * 60 * 1000;

// Quem uma entrada de dano do Feed atingiu: quem ela diz e quem o Acerto dela atingiu (esses recebem pela aba Defesa).
export function atingidosPeloGolpe(entrada, feed) {
    if (!entrada || entrada.tipo !== 'dano') return [];
    const diretos = [...Object.values(entrada.alvosAplicados || {}), entrada.alvoNome].filter(n => typeof n === 'string' && n);
    const lista = Array.isArray(feed) ? feed : [];
    // Fórmula livre: com alvo escolhido, ou se o último Acerto já teve o Dano dele, é outra coisa (armadilha, ambiente).
    if (entrada.atributosUsados === 'Manual' && (diretos.length > 0
        || lista.some(f => f && f !== entrada && f.tipo === 'dano' && f.nome === entrada.nome && f.golpeAcertoTs === entrada.golpeAcertoTs && f._chave < entrada._chave))) return diretos;
    const acerto = entrada.golpeAcertoTs && !(entrada.ts - entrada.golpeAcertoTs > VALIDADE_DO_ACERTO_MS) ? lista.find(f => f && f.tipo === 'acerto' && f.ts === entrada.golpeAcertoTs && f.nome === entrada.nome) : null;
    const doAcerto = Object.values((acerto && acerto.alvosArea) || {}).filter(a => a && a.acertou && a.nome).map(a => a.nome);
    return [...new Set([...diretos, ...doAcerto])];
}

// Os golpes do Feed que atingiram `nome` depois do marco: [{ chave, ts, tipos }], em ordem. O que a pessoa causa a si mesma não conta.
export function golpesRecebidos(feed, chaves, nome) {
    const novas = new Set(chaves);
    return (Array.isArray(feed) ? feed : [])
        .filter(e => e && novas.has(e._chave) && !mesmoNome(e.nome, nome) && atingidosPeloGolpe(e, feed).some(n => mesmoNome(n, nome)))
        .map(e => ({ chave: e._chave, ts: e.ts, tipos: tiposDoGolpe(e.elemento, e.tiposDano), elemento: e.elemento || '', armaRaridade: e.armaRaridade || '' }))
        .sort((a, b) => (a.chave < b.chave ? -1 : 1));
}

// Conta os golpes no RASCUNHO (e, com regras da Adaptação Infinita ligadas, os contadores dela). O que já passou do marco é ignorado (o mesmo golpe nunca conta duas vezes). Devolve true se mudou.
export function registrarGolpesRecebidos(ficha, golpes) {
    const dados = dadosDe(ficha);
    if (!dados || !dados.marco) return false;
    let mudou = false;
    (golpes || []).forEach((g) => {
        if (!g || !(g.chave > dados.marco)) return;
        if (!dados.golpes) dados.golpes = {};
        g.tipos.forEach((t) => { dados.golpes[t] = Math.min(MAX_GOLPES, golpesDe(dados, t) + 1); });
        // ♾️ Adaptação Infinita (core/adaptacaoInfinita.js): conta também por elemento e nível, com o total de golpes da luta.
        if (precisaContarGolpes(ficha)) contarGolpesInfinitos(ficha, [g]);
        dados.marco = g.chave;
        dados.ultimo = { ts: g.ts ?? null, tipos: [...g.tipos], ...(precisaContarGolpes(ficha) ? { nivel: chaveDoGolpe(g.elemento, g.armaRaridade) } : {}) };
        mudou = true;
    });
    return mudou;
}

// Começa (ou retoma) a contagem a partir de agora, sem perder o que já foi acumulado.
export function marcarInicioDaAdaptacao(ficha, chave) {
    if (!ficha.combate) ficha.combate = {};
    ficha.combate.adaptacaoTipos = { ...(ficha.combate.adaptacaoTipos || {}), marco: chave };
}

export function zerarAdaptacaoTipos(ficha) {
    if (!dadosDe(ficha)) return false;
    delete ficha.combate.adaptacaoTipos;
    return true;
}

// Aba Defesa: o golpe que está sendo recebido agora pode já ter sido contado, e ele não reduz o próprio dano.
export function fichaSemContarOGolpe(ficha, golpe) {
    const dados = dadosDe(ficha);
    if (!golpe || !golpe.ts || !dados || !dados.ultimo || dados.ultimo.ts !== golpe.ts) return ficha;
    const golpes = { ...(dados.golpes || {}) };
    Object.values(dados.ultimo.tipos || {}).forEach((t) => { golpes[t] = Math.max(0, golpesDe(dados, t) - 1); });
    // ♾️ Adaptação Infinita: o mesmo golpe também sai da contagem por nível.
    const nivel = typeof dados.ultimo.nivel === 'string' ? dados.ultimo.nivel : '';
    const niveis = nivel && dados.niveis ? { ...dados.niveis, [nivel]: Math.max(0, (Math.floor(Number(dados.niveis[nivel])) || 0) - 1) } : dados.niveis;
    return { ...ficha, combate: { ...ficha.combate, adaptacaoTipos: { ...dados, golpes, ...(niveis ? { niveis } : {}) } } };
}
