// ==========================================
// 🌊 DEFESA COM ELEMENTO — lógica pura. Ao escolher Esquiva ou Bloqueio, o alvo pode gastar a Reação para se cercar de um elemento que tem.
// Só naquele golpe, ele conta como elemento "em si" (core/vantagemElemental.js > relacaoNaDefesa). A Energia, usada assim, vence os outros
// até os Avançados Verdadeiros, menos o Vácuo (sempre neutros entre si); o Vácuo erguido na Reação é neutro (nem é oferecido).
// Caminho: escolha no Feed { elemento } → item do alvo no Acerto { defesaElemental } → dano (alvoCombate e aba Defesa).
// ==========================================
import { ELEMENTOS_DO_GOLPE, chaveElemento, idElementoDoGolpe } from './elementos.js';
import { getAcoesExibicao } from './acoes.js';
import { modificadoresDeEstados } from './condicoes.js';
import { fontesDoGolpe } from './fontesDoGolpe.js';
import { habilidadeEhSecreta } from './habilidadesPoder.js';
import { poderBloqueado } from './racas.js';
import { detectarElementoDoGolpe } from './elementoDoGolpe.js';
import { concentracoesDe, nivelNaInteracao, relacaoNaDefesa } from './vantagemElemental.js';

// Só os que mudam algum golpe: Vida, Morte, Vazio, Vácuo e os Kekkei não protegem de nada.
const QUE_DEFENDEM = new Set(ELEMENTOS_DO_GOLPE.filter(e => ELEMENTOS_DO_GOLPE.some(o => (relacaoNaDefesa(o.id, e.id) || '').startsWith('fraco'))).map(e => e.id));
export const podeDefenderCom = (elemento) => QUE_DEFENDEM.has(elemento);

// Ids dos elementos com que esta ficha pode se defender: Técnicas equipadas, o que está concentrado nela e os Domínios treinados.
export function elementosDeDefesa(ficha, nome = '', cenario = null) {
    if (!ficha) return [];
    const { poderes, tecnicas } = fontesDoGolpe(ficha);
    const achados = new Set([
        ...tecnicas.map(t => t.elemento),
        ...poderes.filter(p => String(p.vertente || '').toLowerCase().includes('elemental') && !poderBloqueado(cenario, ficha, p).bloqueado).map(p => p.elemento),
        ...concentracoesDe(ficha, nome, cenario).filter(c => c.onde === 'si').map(c => c.elemento),
    ].map(idElementoDoGolpe));
    return ELEMENTOS_DO_GOLPE.filter(e => podeDefenderCom(e.id) && (achados.has(e.id) || temDominio(ficha, e))).map(e => e.id);
}

// Domínio no próprio elemento: o da versão normal não dá a Verdadeira.
function temDominio(ficha, e) {
    if (e.id === chaveElemento(e.id)) return nivelNaInteracao(ficha, e.id) > 0;
    return nivelNaInteracao(ficha, e.id) > 0 && nivelTreinadoNaVersao(ficha, e);
}
const nivelTreinadoNaVersao = (ficha, e) => Object.keys((ficha && ficha.dominios) || {}).some(k => idElementoDoGolpe(k) === e.id && Number(ficha.dominios[k] && ficha.dominios[k].nivel) > 0);

// Há Reação e ele consegue reagir: imobilizado ainda ergue o elemento; incapacitado ou sem turno (Dormindo, Paralisado...), não.
export function temReacaoParaDefender(ficha) {
    if (!ficha || !(getAcoesExibicao(ficha).reacao.atual > 0)) return false;
    const m = modificadoresDeEstados(ficha);
    return !m.incapacitado && !m.perdeTurno;
}

// O elemento que se VÊ no golpe que esta ficha faz agora ('fisico' = nenhum). '' = não dá para saber (vem de uma Habilidade secreta).
export function elementoAparente(ficha) {
    if (!ficha) return '';
    const { poderes, tecnicas } = fontesDoGolpe(ficha);
    const publico = (l) => l.filter(i => !habilidadeEhSecreta(i));
    const real = detectarElementoDoGolpe({ poderes, tecnicas, ficha, comArma: true });
    return real === detectarElementoDoGolpe({ poderes: publico(poderes), tecnicas: publico(tecnicas), ficha, comArma: true }) ? real : '';
}

// O que se espera desta defesa contra o elemento do golpe: 'protege' | 'piora' | 'neutro' | '' (golpe desconhecido ou sem elemento).
export function previsaoDaDefesa(golpe, elemento) {
    if (!golpe || golpe === 'fisico') return '';
    const r = relacaoNaDefesa(golpe, elemento);
    return !r ? 'neutro' : r.startsWith('fraco') ? 'protege' : 'piora';
}
