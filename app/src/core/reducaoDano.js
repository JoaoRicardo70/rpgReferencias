// ==========================================
// 🛡️ REDUÇÃO DE DANO SEQUENCIAL — cada Redução/Resistência é aplicada UMA DE CADA VEZ sobre o
// dano que sobrou da anterior (e não somadas), então várias reduções altas nunca chegam a zerar o
// dano por acúmulo: 100 de dano, Redução 20% (→ 80) e Resistência a Fogo 30% (→ 56).
//
// Fontes de cada passo (percentual > 0 reduz, 100 = imune, negativo = vulnerável, −100 = dano x2):
//   1. ficha.reducoesDano — lista editada na Ficha: { id, nome, percentual, elemento }, onde
//      elemento = 'todos' (qualquer dano), 'fisico', 'pol:yin' | 'pol:yang' | 'pol:neutro' (qualquer
//      elemento daquela polaridade — ver core/polaridade.js) ou o id de um elemento (só vale contra ele).
//      ou 'tipo:projetil' / 'tipo:golpe' (só vale contra golpe À DISTÂNCIA / CORPO A CORPO; core/tipoGolpe.js). Sem o tipo do golpe informado, a
//      redução por tipo NÃO vale (falha fechada).
//      Cada uma é uma "Habilidade de Redução de Dano" (nome, descrição). O alvo pode ser VÁRIOS
//      tipos de uma vez: r.elementos = ['fogo', 'agua'] (vale se bater com qualquer um; r.elemento
//      sozinho é o formato antigo). r.tipo = 'passiva' vale sempre; 'ativa' (padrão) só vale ligada
//      (ativa: false = desligada);
//   2. efeitos ativos (Poderes/Itens/Passivas/Classe...) com o atributo REDUCAO_DANO — qualquer dano;
//      e a Adaptação por tipo de ataque (core/adaptacaoTipo.js), que cresce com os golpes do mesmo tipo recebidos na luta;
//      e a Adaptação Infinita (core/adaptacaoInfinita.js): Resistente/Imune pelo número de golpes do mesmo elemento;
//   3. Afinidades da Ficha contra o elemento do golpe: Resistente 50%, Imune 100%, Vulnerável −100%.
// Redução em VALOR FIXO ("nega 10 de todo dano"): campo `fixo` da Habilidade de Redução e o efeito reducao_dano_fixa. Entra no FIM, depois de todas
// as porcentagens (inclusive Cenário e Domínio), uma por golpe, e nunca deixa o dano abaixo de 0.
// Os efeitos de redução podem ter `escopo` = contra qual dano valem (core/alvoDano.js; vazio = todo dano). 100% contra 'cat:...' = imune à categoria.
// O Domínio elemental (core/dominios.js) entra por fora, como mais um passo (ver Mapa).
// ==========================================
import { listarEfeitosDeAtributo } from './percepcaoPoder.js';
import { getPolaridadeElemento } from './polaridade.js';
import { chaveElemento } from './elementos.js';
import { resistenciaAdaptada } from './adaptacaoTipo.js';
import { resistenciaInfinita } from './adaptacaoInfinita.js';
import { normalizarTipoGolpe } from './tipoGolpe.js';
import { PREFIXO_CATEGORIA, elementoNaCategoria, normalizarAlvoDano, rotuloAlvoDano } from './alvoDano.js';
import { elementoConvertido } from './converterElemento.js';
import {
    PREFIXO_TIPO_DANO, NATUREZA_ENERGETICA, NATUREZA_FISICA, NATUREZA_OUTRA, normalizarTiposDano, naturezasAtravessadas, naturezaDaReducao, naturezaDoEfeito, ehGolpeSemFisico, rotuloTipoDano
} from './tiposDano.js';
import { PASSO_LOGIA, ehFisicoSemEnergia } from './modoLogia.js';

export const ATRIBUTO_REDUCAO_DANO = 'reducao_dano';
export const ATRIBUTO_REDUCAO_DANO_FIXA = 'reducao_dano_fixa';
export const MAX_REDUCAO_FIXA = 1e15;
export const ELEMENTO_TODOS = 'todos';
export const TEXTO_DANO_VERDADEIRO = 'Dano Verdadeiro: ignora reduções, resistências, imunidades e Domínio';

// Dano Verdadeiro (SÓ o boolean true) ignora QUAISQUER resistências e imunidades.
export function ehDanoVerdadeiro(v) {
    return v === true;
}
// Poder/Técnica marcado com `danoVerdadeiro: true` torna Verdadeiro o golpe que o usa. Devolve o nome do primeiro
// que marca (ou null); `manual` é o interruptor do painel de Ataque. Verdadeiro se QUALQUER um for verdadeiro.
export function resolverDanoVerdadeiroDoGolpe(fontes, manual) {
    const origem = (Array.isArray(fontes) ? fontes : []).find(f => f && ehDanoVerdadeiro(f.danoVerdadeiro));
    return { verdadeiro: ehDanoVerdadeiro(manual) || !!origem, nomePoder: origem ? (origem.nome || 'sem nome') : null };
}
export function textoDanoVerdadeiroDoPoder(nomePoder) {
    return `Dano Verdadeiro (do poder ${nomePoder}): ignora reduções, resistências, imunidades e Domínio`;
}
export const PREFIXO_POLARIDADE = 'pol:';
export const PREFIXO_TIPO_GOLPE = 'tipo:';
export const PERCENTUAL_MAX_REDUCAO = 100;
export const PERCENTUAL_MIN_REDUCAO = -1000;

export function limitarPercentualReducao(v) {
    const n = parseFloat(v);
    if (!Number.isFinite(n)) return 0;
    return Math.min(PERCENTUAL_MAX_REDUCAO, Math.max(PERCENTUAL_MIN_REDUCAO, n));
}

// Valor fixo negado por golpe: número positivo (o resto vira 0).
export function limitarReducaoFixa(v) {
    const n = parseFloat(v);
    return Number.isFinite(n) && n > 0 ? Math.min(MAX_REDUCAO_FIXA, n) : 0;
}

// Efeitos de redução ligados (percentual e fixo), com o alvo canônico; escopo que não existe no sistema não vale (falha fechada).
export function listarReducoesDeEfeitos(ficha) {
    const ler = (atributo, campo, limitar) => listarEfeitosDeAtributo(ficha, atributo)
        .map(e => ({ nome: e.nome || 'Redução (efeito)', alvo: normalizarAlvoDano(e.escopo), [campo]: limitar(e.valor) }))
        .filter(e => e.alvo !== null && e[campo] !== 0);
    return [...ler(ATRIBUTO_REDUCAO_DANO, 'percentual', limitarPercentualReducao), ...ler(ATRIBUTO_REDUCAO_DANO_FIXA, 'fixo', limitarReducaoFixa)];
}

// Natureza da redução de um efeito: a escolhida na ficha; senão, com alvo específico, deduzida dele (contra elementos = Energética).
export function naturezaDaReducaoDeEfeito(ficha, efeito) {
    const escolhida = naturezaDoEfeito(ficha, efeito.nome);
    return escolhida !== NATUREZA_OUTRA || !efeito.alvo ? escolhida : naturezaDaReducao({}, [efeito.alvo]);
}

function normalizarElemento(elemento) {
    return String(elemento || '').trim().toLowerCase();
}

export const TIPO_HABILIDADE_ATIVA = 'ativa';
export const TIPO_HABILIDADE_PASSIVA = 'passiva';

// Lista de alvos da habilidade: r.elementos (vários) ou, no formato antigo, r.elemento; vazio = todo dano.
export function getAlvosReducao(r) {
    const lista = r && Array.isArray(r.elementos) && r.elementos.length > 0 ? r.elementos : [r && r.elemento];
    const alvos = lista.map(normalizarElemento).filter(Boolean);
    return alvos.length > 0 ? alvos : [ELEMENTO_TODOS];
}

// Adiciona/remove um alvo da lista. 'todos' sozinho; um alvo específico tira o 'todos'; lista vazia volta pra 'todos'.
export function alternarAlvoReducao(alvos, alvo, adicionar) {
    const a = normalizarElemento(alvo);
    let lista = (Array.isArray(alvos) ? alvos : []).map(normalizarElemento).filter(Boolean);
    if (!a) return lista.length ? lista : [ELEMENTO_TODOS];
    if (adicionar) {
        if (a === ELEMENTO_TODOS) return [ELEMENTO_TODOS];
        lista = lista.filter(x => x !== ELEMENTO_TODOS);
        const ehElemento = (v) => !v.startsWith(PREFIXO_POLARIDADE) && !v.startsWith(PREFIXO_TIPO_GOLPE) && !v.startsWith(PREFIXO_TIPO_DANO) && !v.startsWith(PREFIXO_CATEGORIA);
        if (!lista.some(x => x === a || (ehElemento(x) && ehElemento(a) && chaveElemento(x) === chaveElemento(a)))) lista.push(a);
        return lista.slice(0, 30);
    }
    lista = lista.filter(x => x !== a);
    return lista.length ? lista : [ELEMENTO_TODOS];
}

// Passiva vale sempre; Ativa só quando não está desligada.
export function habilidadeEstaLigada(r) {
    if (!r) return false;
    if (r.tipo === TIPO_HABILIDADE_PASSIVA) return true;
    return r.ativa !== false;
}

function alvoCombina(alvo, elemento, el, tipoGolpe = '', tipos = []) {
    if (alvo === ELEMENTO_TODOS) return true;
    // 🔗 Alvo combinado (core/alvoDano.js): todas as partes precisam valer.
    if (typeof alvo === 'string' && alvo.includes('&')) return alvo.split('&').every(a => a && alvoCombina(a, elemento, el, tipoGolpe, tipos));
    if (alvo.startsWith(PREFIXO_TIPO_DANO)) return tipos.includes(alvo.slice(PREFIXO_TIPO_DANO.length));
    // Golpe só Mágico/Energético sem elemento não é "físico" (core/tiposDano.js).
    if (chaveElemento(alvo) === 'fisico' && ehGolpeSemFisico(tipos)) return false;
    if (alvo.startsWith(PREFIXO_CATEGORIA)) return !(el === 'fisico' && ehGolpeSemFisico(tipos)) && elementoNaCategoria(el, alvo);
    if (alvo.startsWith(PREFIXO_TIPO_GOLPE)) return !!tipoGolpe && normalizarTipoGolpe(alvo.slice(PREFIXO_TIPO_GOLPE.length)) === tipoGolpe;
    if (alvo.startsWith(PREFIXO_POLARIDADE)) {
        return (getPolaridadeElemento(elemento) || null) === alvo.slice(PREFIXO_POLARIDADE.length);
    }
    return chaveElemento(alvo) === el;
}

// Um golpe já resolvido é deste alvo (elemento, categoria, Tipo de Dano, tipo de golpe, polaridade)? golpe = { elemento, tiposDano, tipoGolpe }.
export function golpeEhDoAlvo(alvo, golpe) {
    if (!golpe) return false;
    return alvoCombina(alvo, golpe.elemento || '', chaveElemento(golpe.elemento) || 'fisico', normalizarTipoGolpe(golpe.tipoGolpe), normalizarTiposDano(golpe.tiposDano));
}

// Piso com tolerância: 1000 x 0,1 x 0,1 x 0,1 dá 0,99999… em ponto flutuante e não pode virar 0.
function inteiroSeguro(v) {
    return Math.floor(v + Math.max(1e-9, Math.abs(v) * 1e-12));
}

// Não enumerável: a lista de passos continua igual a um array comum.
function comListaDeAtravessadas(passos) {
    return Object.defineProperty(passos, 'atravessadas', { value: [], enumerable: false, writable: true });
}

// Lista ORDENADA de passos que valem contra um golpe do `elemento` (vazio/'fisico' = sem elemento).
// `tipoGolpe` (opcional): 'projetil' | 'golpe' (core/tipoGolpe.js), para as reduções com alvo `tipo:...`.
// `tiposDano` (opcional, core/tiposDano.js): reduções com alvo `dano:...` e os tipos que ATRAVESSAM defesas (Lacerante/Necrótico).
// A lista devolvida tem a propriedade `atravessadas` (nomes das defesas que o golpe ignorou) e, se o portador converte o elemento
// (core/converterElemento.js), `convertido` = o elemento em que o golpe virou.
// `opcoes.armaRaridade`: raridade da arma do golpe (o Feed leva), para a Adaptação Infinita contar "armas avançadas".
// `opcoes.logia` + `opcoes.energias`: portador em Modo Logia (core/modoLogia.js) e as energias gastas no golpe (sem elas, não se sabe).
export function getPassosReducaoDano(ficha, elementoDoGolpe, nomeDoGolpe, tipoGolpe = '', tiposDano = [], { armaRaridade = '', logia = false, energias } = {}) {
    const passos = comListaDeAtravessadas([]);
    if (!ficha || ehDanoVerdadeiro(elementoDoGolpe)) return passos;
    const convertido = elementoConvertido(ficha, elementoDoGolpe);
    if (convertido) Object.defineProperty(passos, 'convertido', { value: convertido, enumerable: false });
    const elemento = convertido || elementoDoGolpe;
    const nomeElemento = convertido ? undefined : nomeDoGolpe;
    // Golpe sem elemento (o Mapa manda null) é dano Físico.
    const el = chaveElemento(elemento) || 'fisico';
    const tipo = normalizarTipoGolpe(tipoGolpe);
    const tipos = normalizarTiposDano(tiposDano);
    const atravessa = naturezasAtravessadas(tipos);
    const elementoComPolaridade = getPolaridadeElemento(elemento) ? elemento : (nomeElemento || elemento);
    // Só uma DEFESA (percentual positivo) é atravessada; fraqueza continua valendo.
    const empurrar = (passo, natureza) => {
        if ((passo.percentual > 0 || passo.fixo > 0) && atravessa.has(natureza)) {
            // O valor fixo da mesma habilidade não repete o nome dela.
            if (!(passo.fixo > 0 && passos.atravessadas.includes(passo.nome))) passos.atravessadas.push(passo.nome);
        }
        else passos.push(passo);
    };

    // 🌀 Golpe Psíquico sem elemento: só vale Redução de Todo dano ou de um Tipo de Dano (nunca por tipo de golpe, Físico etc.).
    const soPorTipo = tipos.includes('psiquico') && el === 'fisico';
    const valeContraOGolpe = (a) => alvoCombina(a, elementoComPolaridade, el, tipo, tipos) && (!soPorTipo || a === ELEMENTO_TODOS || a.startsWith(PREFIXO_TIPO_DANO));

    (Array.isArray(ficha.reducoesDano) ? ficha.reducoesDano : []).forEach((r) => {
        if (!habilidadeEstaLigada(r)) return;
        const alvos = getAlvosReducao(r);
        if (!alvos.some(valeContraOGolpe)) return;
        const alvo = alvos.length === 1 ? alvos[0] : 'varios';
        const p = limitarPercentualReducao(r.percentual);
        const fixo = limitarReducaoFixa(r.fixo);
        const nome = String(r.nome || '').trim() || (alvo === ELEMENTO_TODOS ? 'Redução de Dano' : 'Resistência');
        if (p !== 0) empurrar({ nome, percentual: p, origem: 'ficha' }, naturezaDaReducao(r, alvos));
        if (fixo > 0) empurrar({ nome, fixo, origem: 'ficha' }, naturezaDaReducao(r, alvos));
    });

    listarReducoesDeEfeitos(ficha).forEach((e) => {
        if (!valeContraOGolpe(e.alvo || ELEMENTO_TODOS)) return;
        const { nome, percentual, fixo } = e;
        empurrar({ nome, ...(fixo ? { fixo } : { percentual }), origem: 'efeito' }, naturezaDaReducaoDeEfeito(ficha, e));
    });

    if (logia && ehFisicoSemEnergia({ elemento, energias, tiposDano: tipos })) passos.push({ ...PASSO_LOGIA }); // nenhum Tipo de Dano atravessa

    const adaptada = resistenciaAdaptada(ficha, elementoDoGolpe, tipos);
    if (adaptada) empurrar({ nome: adaptada.nome, percentual: adaptada.percentual, origem: 'adaptacao' }, naturezaDaReducaoDeEfeito(ficha, { nome: adaptada.fonte, alvo: adaptada.tipo }));
    // ♾️ Adaptação Infinita (core/adaptacaoInfinita.js): Resistente/Imune pelo número de golpes do mesmo elemento, ou imune a tudo depois de cair a 0.
    // Pelo elemento ORIGINAL do golpe (o mesmo que o Feed contou), como a Adaptação por tipo logo acima.
    const infinita = resistenciaInfinita(ficha, elementoDoGolpe, armaRaridade);
    if (infinita) empurrar({ nome: infinita.nome, percentual: infinita.percentual, origem: 'adaptacao' }, NATUREZA_OUTRA);

    const af = ficha.afinidades;
    if (af && el && el !== 'fisico') {
        const tem = (lista) => (lista || []).some(id => chaveElemento(id) === el);
        if (tem(af.imunidades)) empurrar({ nome: 'IMUNE', percentual: 100, origem: 'afinidade' }, NATUREZA_ENERGETICA);
        else if (tem(af.vulnerabilidades)) empurrar({ nome: 'VULNERÁVEL', percentual: -100, origem: 'afinidade' }, NATUREZA_ENERGETICA);
        else if (tem(af.resistencias)) empurrar({ nome: 'RESISTENTE', percentual: 50, origem: 'afinidade' }, NATUREZA_ENERGETICA);
    }
    return passos;
}

// O Domínio elemental é uma defesa energética: entra nos passos ou na lista das atravessadas.
export function acrescentarPassoDominio(passos, nome, percentual, tiposDano) {
    if (!(percentual > 0)) return passos;
    if (naturezasAtravessadas(tiposDano).has(NATUREZA_ENERGETICA)) (passos.atravessadas || comListaDeAtravessadas(passos).atravessadas).push(nome);
    else passos.push({ nome, percentual, origem: 'dominio' });
    return passos;
}

// 🌦️ Cenário e circunstâncias: modificadores da Cena ativa (cenario.lista[cena].modificadoresDano = [{ id, nome, alvo, bonus }], bonus
// positivo = o golpe causa MAIS) e o ajuste manual do golpe (`ajuste`, em %). Não são defesas: nenhum tipo os atravessa.
export function passosDoCenario(cenario, { elemento, nomeElemento, tipoGolpe = '', tiposDano = [], ajuste = 0 } = {}) {
    const passos = [];
    const el = chaveElemento(elemento) || 'fisico';
    const tipos = normalizarTiposDano(tiposDano);
    const elementoComPolaridade = getPolaridadeElemento(elemento) ? elemento : (nomeElemento || elemento);
    const cena = cenario && cenario.lista && cenario.lista[cenario.ativa || 'default'];
    const lista = cena && Array.isArray(cena.modificadoresDano) ? cena.modificadoresDano : [];
    lista.forEach((m) => {
        if (!m || m.ligado === false) return;
        const alvo = normalizarElemento(m.alvo) || ELEMENTO_TODOS;
        if (!alvoCombina(alvo, elementoComPolaridade, el, normalizarTipoGolpe(tipoGolpe), tipos)) return;
        const p = limitarPercentualReducao(-(parseFloat(m.bonus) || 0));
        if (p !== 0) passos.push({ nome: String(m.nome || '').trim() || 'Cenário', percentual: p, origem: 'cenario' });
    });
    const manual = limitarPercentualReducao(-(parseFloat(ajuste) || 0));
    if (manual !== 0) passos.push({ nome: 'Circunstância', percentual: manual, origem: 'circunstancia' });
    return passos;
}

// Frase das defesas atravessadas ('' quando nada foi ignorado).
export function textoAtravessadas(passos, tiposDano) {
    const nomes = (passos && passos.atravessadas) || [];
    const conversao = passos && passos.convertido ? `convertido em ${rotuloAlvoDano(passos.convertido)}` : '';
    if (nomes.length === 0) return conversao;
    const quem = normalizarTiposDano(tiposDano).filter(id => naturezasAtravessadas([id]).size > 0).map(rotuloTipoDano).join(' e ');
    return [conversao, `${quem} atravessou: ${nomes.join(', ')}`].filter(Boolean).join(' · ');
}

// Aplica os passos em sequência. Guarda o valor fracionado entre os passos e só arredonda
// (pra baixo) no fim, pra a ordem e o arredondamento não gerarem diferenças. Os passos de valor `fixo` ficam sempre por último.
export function aplicarReducoesSequenciais(dano, passos) {
    const inicial = Math.max(0, Number(dano) || 0);
    let atual = inicial;
    const detalhe = [];
    const lista = (Array.isArray(passos) ? passos : []).filter(Boolean);
    lista.forEach((p) => {
        const pct = limitarPercentualReducao(p.percentual);
        if (pct === 0) return;
        const antes = atual;
        atual = Math.max(0, atual * (1 - pct / 100));
        detalhe.push({ nome: p.nome, percentual: pct, antes: inteiroSeguro(antes), depois: inteiroSeguro(atual) });
    });
    lista.forEach((p) => {
        const fixo = limitarReducaoFixa(p.fixo);
        if (fixo === 0 || atual <= 0) return;
        const antes = atual;
        atual = Math.max(0, atual - fixo);
        detalhe.push({ nome: p.nome, percentual: 0, fixo, antes: inteiroSeguro(antes), depois: inteiroSeguro(atual) });
    });
    return { inicial, final: inteiroSeguro(atual), detalhe };
}

// "−20%", "+50%" (fraqueza) ou "−10" (valor fixo) de um passo do detalhe.
export function rotuloValorReducao(d) {
    if (d.fixo > 0) return `−${d.fixo.toLocaleString('pt-BR')}`;
    return d.percentual >= 0 ? `−${d.percentual}%` : `+${Math.abs(d.percentual)}%`;
}

// Texto curto pro feed: "100 → −20% Armadura → 80 → −30% Resistência a Fogo → 56".
export function descreverReducoes(resultado) {
    if (!resultado || !resultado.detalhe || resultado.detalhe.length === 0) return '';
    const partes = [String(resultado.inicial)];
    resultado.detalhe.forEach((d) => {
        partes.push(`${rotuloValorReducao(d)} ${d.nome}`, String(d.depois));
    });
    return partes.join(' → ');
}
