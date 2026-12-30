// ==========================================
// 🌊 VANTAGENS ENTRE ELEMENTOS — lógica pura. Um golpe de um elemento causa mais (ou menos) dano em quem está com OUTRO elemento concentrado
// em si (Forma/Poder ligado, Modo Logia, arma imbuída, efeito `elemento_no_corpo`, marca do Mestre) ou à sua volta (Zonas, auras, Expansões e Cena: core/elementosEmVolta.js). Regras do Mestre:
//   Básicos:   Água > Fogo > Vento > Terra > Raio > Água.          Avançados: Solar > Gelo > Natureza > Solar.
//   Verdadeiros: mesmo ciclo, mas só um Verdadeiro leva vantagem sobre outro Verdadeiro (Fogo Verdadeiro não sofre nada de Água).
//   Vácuo: usado ANTES (no golpe, ou já ativo no alvo) leva vantagem sobre os Avançados. Energia: neutra (só vence na Reação).
//   Luz x Trevas, Celestial x Infernal e Criação x Destruição: vantagem dos dois lados; Éter, Caos e Cosmos: leve vantagem sobre o par
//   do seu nível. Entre eles não há desvantagem. Vida/Morte/Vazio, Kekkei Genkai e Kekkei Touta: sem interação.
// Domínio: cada nível a mais de quem está em fraqueza tira 1/4 da interação; com 4 níveis ela some.
// Não é defesa: nenhum Tipo de Dano a atravessa. Dano Verdadeiro a ignora (quem chama nem monta os passos).
// Configuração e marcas do Mestre: cenario.vantagensElementais = { ligado, emSi, emVolta, energia, marcas: [{ id, nome, elemento, onde }] }.
// ==========================================
import { ELEMENTOS_SISTEMA, chaveElemento, ehElementoVerdadeiro } from './elementos.js';
import { getNivelDominio } from './dominios.js';
import { listarEfeitosDeAtributo } from './percepcaoPoder.js';
import { ATRIBUTO_ELEMENTO_NO_CORPO, normalizarAlvoDoEfeito } from './alvoDano.js';
import { fontesDoGolpe } from './fontesDoGolpe.js';
import { habilidadeEhSecreta } from './habilidadesPoder.js';
import { buffsTemporariosDaFicha } from './suporte.js';
import { ID_ARMA_IMBUIDA } from './imbuirArma.js';
import { poderBloqueado } from './racas.js';
import { NOME_PASSO_LOGIA, chaveDoNome, logiaLigada } from './modoLogia.js';

const VENCE = {
    agua: 'fogo', fogo: 'vento', vento: 'terra', terra: 'raio', raio: 'agua',
    solar: 'gelo', gelo: 'natureza', natureza: 'solar',
};
const VENCIDOS_PELO_VACUO = ['solar', 'gelo', 'natureza']; // a Energia fica neutra fora da Reação, também contra o Vácuo
const MUTUA = { luz: 'trevas', trevas: 'luz', celestial: 'infernal', infernal: 'celestial', criacao: 'destruicao', destruicao: 'criacao' };
const LEVE = { ether: ['luz', 'trevas'], caos: ['celestial', 'infernal'], cosmos: ['criacao', 'destruicao'] };

export const PADRAO_VANTAGENS = { ligado: true, emSi: 50, emVolta: 25, energia: 25, energiaEfeito: 50, energiaTurnos: 1 }; // energia: core/vantagemEnergia.js; energiaEfeito e energiaTurnos: core/efeitoEnergia.js
export const MAX_TURNOS_DA_ENERGIA = 5;
export const LIMITE_MARCAS = 60;
export const FONTE_MESTRE = 'Mestre'; // fonte das marcas postas à mão
export const NIVEIS_QUE_ANULAM = 4;

const nomeDaChave = new Map(ELEMENTOS_SISTEMA.map(e => [e.id, e.nome]));
const lista = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
const percentual = (v, padrao) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : padrao;
};

function ler(elemento) {
    const chave = chaveElemento(elemento);
    return nomeDaChave.has(chave) && chave !== 'fisico' ? { chave, verdadeiro: ehElementoVerdadeiro(elemento) } : null;
}

// "Fogo", "Água Verdadeira"... (null = não é um elemento do sistema).
export function rotuloElemento(elemento) {
    const e = ler(elemento);
    if (!e) return null;
    const feminino = ['agua', 'terra', 'energia', 'natureza'].includes(e.chave);
    return `${nomeDaChave.get(e.chave)}${e.verdadeiro ? (feminino ? ' Verdadeira' : ' Verdadeiro') : ''}`;
}

// A vence B, contando as versões Verdadeiras?
const vence = (a, b) => {
    if (b.verdadeiro && !a.verdadeiro) return false;
    if (a.chave === 'vacuo') return VENCIDOS_PELO_VACUO.includes(b.chave);
    return VENCE[a.chave] === b.chave;
};

// O golpe de `golpe` contra quem tem `alvo` concentrado: 'forte' | 'leve' | 'fraco' | null (neutro).
export function relacaoElemental(golpe, alvo) {
    const a = ler(golpe);
    const b = ler(alvo);
    if (!a || !b || a.chave === b.chave) return null;
    if (MUTUA[a.chave] === b.chave) return 'forte';
    if ((LEVE[a.chave] || []).includes(b.chave)) return 'leve';
    if (vence(a, b)) return 'forte';
    return vence(b, a) ? 'fraco' : null;
}

const ATE_AVANCADOS = Object.keys(VENCE); // o que a Energia vence na Reação (contra o Vácuo ela é sempre neutra)

// O golpe contra quem se DEFENDE com `defesa` na Reação (core/defesaElemental.js): 'forte' | 'leve' | 'fraco' | 'fraco_leve' | null. Quem defende usa
// o elemento contra o golpe, então as vantagens dos dois lados (Luz x Trevas...) protegem.
export function relacaoNaDefesa(golpe, defesa) {
    const a = ler(golpe);
    const b = ler(defesa);
    if (!a || !b || b.chave === 'vacuo') return null;
    if (b.chave === 'energia') return ATE_AVANCADOS.includes(a.chave) && (b.verdadeiro || !a.verdadeiro) ? 'fraco' : null;
    if (MUTUA[b.chave] === a.chave) return 'fraco';
    if ((LEVE[b.chave] || []).includes(a.chave)) return 'fraco_leve';
    return relacaoElemental(golpe, defesa);
}

// Domínio que vale na interação. Quem usa a versão Verdadeira sem tê-la treinado usa o da versão normal.
export function nivelNaInteracao(ficha, elemento) {
    if (!ficha || !elemento) return 0;
    if (!ler(elemento)) return getNivelDominio(ficha, elemento);
    const nivel = Math.max(getNivelDominio(ficha, elemento), getNivelDominio(ficha, rotuloElemento(elemento)));
    return nivel > 0 || !ehElementoVerdadeiro(elemento) ? nivel : getNivelDominio(ficha, nomeDaChave.get(chaveElemento(elemento)));
}

// Quanto da interação sobra (1 = inteira, 0 = anulada). `emFraqueza` = Domínio de quem sai perdendo nela.
export function fatorDominioNaInteracao(emFraqueza, outro) {
    const aMais = (Number(emFraqueza) || 0) - (Number(outro) || 0);
    return Math.min(1, Math.max(0, 1 - aMais / NIVEIS_QUE_ANULAM));
}

export function lerConfigVantagens(cenario) {
    const c = (cenario && cenario.vantagensElementais) || {};
    return {
        ligado: c.ligado !== false,
        emSi: percentual(c.emSi, PADRAO_VANTAGENS.emSi),
        emVolta: percentual(c.emVolta, PADRAO_VANTAGENS.emVolta),
        energia: percentual(c.energia, PADRAO_VANTAGENS.energia),
        energiaEfeito: percentual(c.energiaEfeito, PADRAO_VANTAGENS.energiaEfeito),
        energiaTurnos: Math.min(MAX_TURNOS_DA_ENERGIA, Math.floor(percentual(c.energiaTurnos, PADRAO_VANTAGENS.energiaTurnos))),
        marcas: lista(c.marcas).filter(m => m && m.nome && ler(m.elemento)).slice(0, LIMITE_MARCAS),
    };
}

const ehElemental = (vertente) => String(vertente || '').toLowerCase().includes('elemental');
const soNoGolpe = (p) => p.uso === 'ataque' || p.uso === 'infusao';

// Efeitos `elemento_no_corpo` que valem agora: valor 1 = o elemento normal; 2 ou mais = a versão Verdadeira.
const elementosDosEfeitos = (ficha) => listarEfeitosDeAtributo(ficha, ATRIBUTO_ELEMENTO_NO_CORPO).map((e) => {
    const id = e.valor >= 1 ? normalizarAlvoDoEfeito(ATRIBUTO_ELEMENTO_NO_CORPO, e.escopo) : null;
    return id ? { elemento: e.valor >= 2 ? `${id} verdadeiro` : id, nome: e.nome } : null;
}).filter(Boolean);

// Elementos concentrados num personagem: [{ elemento, onde: 'si' | 'volta', fonte, oculto? }]. Saber usar um elemento não conta: tem de estar ligado.
// `emVolta` = o que o Mapa e a Cena põem à volta dele (core/elementosEmVolta.js).
export function concentracoesDe(ficha, nome = '', cenario = null, emVolta = []) {
    const achados = [];
    const por = (elemento, onde, fonte, oculto = false, dono = '') => { if (ler(elemento)) achados.push({ elemento, onde, fonte, ...(oculto ? { oculto: true } : {}), ...(dono ? { dono } : {}) }); };
    if (ficha) {
        fontesDoGolpe(ficha).poderes.forEach((p) => { if (!soNoGolpe(p) && ehElemental(p.vertente) && !poderBloqueado(cenario, ficha, p).bloqueado) por(p.elemento, 'si', p.nome || 'Habilidade', habilidadeEhSecreta(p)); });
        // O que só vem de uma Habilidade secreta não é citado no Feed.
        const doCorpo = elementosDosEfeitos(ficha);
        const temSegredo = doCorpo.length > 0 && lista(ficha.poderes).some(habilidadeEhSecreta);
        const publicos = temSegredo ? elementosDosEfeitos({ ...ficha, poderes: lista(ficha.poderes).filter(p => !habilidadeEhSecreta(p)) }).map(e => e.elemento) : null;
        doCorpo.forEach(e => por(e.elemento, 'si', e.nome || 'Elemento no corpo', !!publicos && !publicos.includes(e.elemento)));
        buffsTemporariosDaFicha(ficha).filter(b => b.id === ID_ARMA_IMBUIDA)
            .forEach(b => por(elementoDaArmaImbuida(b), 'si', b.nome));
    }
    // 🌫️ Modo Logia: o corpo é o elemento.
    const logia = logiaLigada(ficha, nome, cenario);
    if (logia) por(logia, 'si', NOME_PASSO_LOGIA);
    const eu = chaveDoNome(nome);
    if (eu) lerConfigVantagens(cenario).marcas.filter(m => chaveDoNome(m.nome) === eu).forEach(m => por(m.elemento, m.onde === 'volta' ? 'volta' : 'si', FONTE_MESTRE));
    lista(emVolta).forEach(e => { if (e) por(e.elemento, 'volta', e.fonte, e.oculto === true, e.dono); });
    return achados;
}

// O elemento fica no nome dos efeitos do buff: "Arma imbuída (Fogo)".
export function elementoDaArmaImbuida(buff) {
    const nome = String((buff && lista(buff.efeitos)[0] && lista(buff.efeitos)[0].nome) || '');
    const m = /\(([^()]+)\)\s*$/.exec(nome);
    return m ? m[1] : '';
}

// Passos de dano (formato de core/reducaoDano.js: percentual negativo = causa mais) deste golpe contra o alvo. No máximo UM passo:
// de cada elemento vale só a fonte mais forte; elementos diferentes somam e se cancelam, até o maior dos dois limites.
// `nivelAtacante` = Domínio de quem golpeia no elemento do golpe. `defesa` = o elemento com que o alvo se defendeu na Reação: vale no lugar do
// mesmo elemento que já estivesse nele.
export function passosDaVantagemElemental({ elemento, nivelAtacante = 0, fichaAlvo, nomeAlvo = '', cenario = null, emVolta = [], defesa = '' } = {}) {
    if (!ler(elemento)) return [];
    const cfg = lerConfigVantagens(cenario);
    if (!cfg.ligado) return [];
    const porElemento = new Map();
    const naDefesa = ler(defesa);
    const concentrados = concentracoesDe(fichaAlvo, nomeAlvo, cenario, emVolta).filter(c => !naDefesa || chaveElemento(c.elemento) !== naDefesa.chave);
    [...concentrados, ...(naDefesa ? [{ elemento: defesa, onde: 'si', naReacao: true }] : [])].forEach((c) => {
        const relacao = c.naReacao ? relacaoNaDefesa(elemento, c.elemento) : relacaoElemental(elemento, c.elemento);
        if (!relacao) return;
        const nivelAlvo = nivelNaInteracao(fichaAlvo, c.elemento);
        const golpePerde = relacao.startsWith('fraco');
        const fator = golpePerde ? fatorDominioNaInteracao(nivelAtacante, nivelAlvo) : fatorDominioNaInteracao(nivelAlvo, nivelAtacante);
        const base = (c.onde === 'volta' ? cfg.emVolta : cfg.emSi) * (relacao.endsWith('leve') ? 0.5 : 1) * fator;
        if (!(base > 0)) return;
        const chave = chaveElemento(c.elemento);
        const atual = porElemento.get(chave);
        if (!atual || base > Math.abs(atual.bonus) || (base === Math.abs(atual.bonus) && atual.oculto && !c.oculto)) {
            porElemento.set(chave, { bonus: golpePerde ? -base : base, elemento: c.elemento, oculto: !!c.oculto });
        }
    });
    const teto = Math.max(cfg.emSi, cfg.emVolta);
    const bruto = [...porElemento.values()].reduce((t, c) => t + c.bonus, 0);
    const bonus = Math.round(Math.min(teto, Math.max(-teto, bruto)) * 100) / 100;
    if (bonus === 0) return [];
    // Só cita os elementos que puxam para o lado do resultado; o de uma fonte escondida não aparece.
    const citados = [...porElemento.values()].filter(c => Math.sign(c.bonus) === Math.sign(bonus));
    const nome = citados.some(c => c.oculto)
        ? (bonus > 0 ? 'Vantagem elemental' : 'Desvantagem elemental')
        : `${bonus > 0 ? 'Vantagem' : 'Desvantagem'}: ${rotuloElemento(elemento)} contra ${citados.map(c => rotuloElemento(c.elemento)).join(' e ')}`;
    return [{ nome, percentual: -bonus, origem: 'elemental' }];
}
