// ==========================================
// ✊ AGARRÃO — criar, soltar e pedir o arremesso do agarrado. Regras puras em core/agarrao.js.
// ==========================================
import useStore from '../stores/useStore';
import { salvarCamposPersonagem, salvarFichaSilencioso, enviarParaFeed } from './firebase-sync';
import { gravarNoCenario } from './empurrao';
import { agarrePor, casasDoAgarrao } from '../core/agarrao';
import { aplicarEstadoComDuracao, removerEstadoComDuracao } from '../core/duracaoEstados';
import { vantagemDePoder } from '../core/arremessoAutomatico';
import { getPoderDeEntidade } from '../core/disputaPoder';
import { alternarAcao, getAcoesExibicao, getCreditoAcaoSegurada, CAMPO_CREDITO_SEGURADA } from '../core/acoes';
import { temImunidadeTotal } from '../core/gatilhosAplicar';
import { posicaoDaFicha } from '../core/empurrao';
import { montarAlvoPersonagem, motivoBloqueioAlvo } from '../core/alvoCombate';
import { stacksDe, estadosEfetivos } from '../core/condicoes';

const copiar = (v) => JSON.parse(JSON.stringify(v || {}));
const NAO_AGE = ['paralisado', 'inconsciente', 'dormindo', 'atordoado'];

// Quem segura precisa estar ao lado (1 casa, contando a altura).
function aoAlcance(a, b, escala) {
    const metros = Number(escala) > 0 ? Number(escala) : 1.5;
    return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1 && Math.abs((a.z || 0) - (b.z || 0)) <= metros;
}
const fichaDe = (nome) => {
    const st = useStore.getState();
    return nome === st.meuNome ? st.minhaFicha : st.personagens?.[nome];
};

// Muda os estados de qualquer personagem gravando só os campos dos estados.
function mudarEstados(nome, mutar) {
    const st = useStore.getState();
    if (nome === st.meuNome) {
        st.updateFicha(mutar);
        salvarFichaSilencioso();
        return;
    }
    const clone = copiar(st.personagens?.[nome]);
    mutar(clone);
    salvarCamposPersonagem(nome, { condicoes: clone.condicoes || null, duracaoEstados: clone.duracaoEstados || null });
}

export function agarrar(agarrador, alvo) {
    const ficha = fichaDe(alvo);
    if (!agarrador || !ficha || agarrador === alvo || temImunidadeTotal(ficha)) return false;
    if (agarrePor(ficha, agarrador)) return true; // já segura: não afrouxa um agarre firme
    mudarEstados(alvo, (f) => { removerEstadoComDuracao(f, 'agarrado'); aplicarEstadoComDuracao(f, 'agarrado', 1, agarrador); });
    return true;
}

// Solta o alvo. Devolve o que havia ({ stacks, duracao, forca }) para o Reverter, ou null se não estava agarrado.
export function soltar(alvo) {
    const ficha = fichaDe(alvo);
    const estado = (ficha?.condicoes || []).find(c => c?.id === 'agarrado');
    if (!estado) return null;
    const antes = { agarrador: estado.fonte || '', stacks: estado.stacks, duracao: ficha.duracaoEstados?.agarrado ?? null, ...(estado.forca ? { forca: estado.forca } : {}) };
    mudarEstados(alvo, (f) => { removerEstadoComDuracao(f, 'agarrado'); });
    return antes;
}

export function reagarrar(alvo, antes) {
    const agarrador = antes?.agarrador;
    const ficha = fichaDe(alvo);
    if (!antes || !ficha || (ficha.condicoes || []).some(c => c?.id === 'agarrado')) return;
    mudarEstados(alvo, (f) => { aplicarEstadoComDuracao(f, 'agarrado', antes.stacks, agarrador, antes.duracao, antes.forca); });
}

function gastarAcao(nome) {
    const st = useStore.getState();
    if (nome === st.meuNome) {
        st.updateFicha((f) => { alternarAcao(f, 'padrao', true); });
        salvarFichaSilencioso();
        return;
    }
    const clone = copiar(st.personagens?.[nome]);
    alternarAcao(clone, 'padrao', true);
    salvarCamposPersonagem(nome, { acoes: clone.acoes, ...(clone.combate ? { [`combate/${CAMPO_CREDITO_SEGURADA}`]: getCreditoAcaoSegurada(clone) } : {}) });
}

// Quem segura arremessa o agarrado: gasta 1 Ação e vira um pedido de arremesso. Devolve '' ou o motivo de não ter saído.
export function pedirArremessoDoAgarrado({ atacante, alvo, direcao = 'longe' }) {
    const st = useStore.getState();
    const fichaAtacante = fichaDe(atacante);
    const fichaAlvo = fichaDe(alvo);
    const cenaId = st.cenario?.ativa || 'default';
    if (!fichaAtacante || !agarrePor(fichaAlvo, atacante)) return `${alvo} não está mais agarrado.`;
    const posAlvo = posicaoDaFicha(fichaAlvo, cenaId);
    const posAtacante = posicaoDaFicha(fichaAtacante, cenaId);
    if (!posAlvo || !posAtacante) return 'Os dois precisam estar no Mapa da cena atual.';
    if (!aoAlcance(posAtacante, posAlvo, st.cenario?.lista?.[cenaId]?.escala)) return `${alvo} está longe demais: é preciso estar ao lado para arremessar.`;
    // `incapacitado` também vem de outros estados (Exaustão, Petrificado).
    if (estadosEfetivos(fichaAtacante).incapacitado || NAO_AGE.some(e => stacksDe(fichaAtacante, e) > 0)) return `${atacante} não consegue agir agora.`;
    // 🛡️ Mesma regra de PvP dos outros ataques: jogador não arremessa jogador fora de combate.
    const bloqueio = motivoBloqueioAlvo({ fichaAtor: fichaAtacante, atorEhMestre: !!st.isMestre, alvo: montarAlvoPersonagem(alvo, fichaAlvo, st.divisorPoderMesa) });
    if (bloqueio) return bloqueio;
    if (temImunidadeTotal(fichaAlvo)) return `${alvo} está com Imunidade total.`;
    if (getAcoesExibicao(fichaAtacante).padrao.atual + getCreditoAcaoSegurada(fichaAtacante) <= 0) return `${atacante} não tem Ação sobrando neste turno.`;
    if (Object.values(st.cenario?.empurroes || {}).some(p => p?.agarrao && p.alvo === alvo && p.cenaId === cenaId)) return 'Já há um arremesso deste agarrão esperando.';

    const vantagem = vantagemDePoder(getPoderDeEntidade(fichaAtacante, st.divisorPoderMesa), getPoderDeEntidade(fichaAlvo, st.divisorPoderMesa));
    const agora = Date.now();
    const id = `agr_${agora.toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
    gastarAcao(atacante);
    gravarNoCenario({
        [`empurroes/${id}`]: {
            id, atacante, alvo, fonte: 'Agarrão', cenaId, criadoEm: agora, auto: true, agarrao: true, direcao, vantagem,
            casas: casasDoAgarrao({ fichaAtacante, fichaAlvo, vantagem }),
        },
    });
    return '';
}

// Com alguém escondido, ou numa cena que o Mestre ainda está preparando, os jogadores não são avisados.
export function avisarAgarrao(texto, nomes = [], cenaId = null) {
    const cenario = useStore.getState().cenario || {};
    const oculto = nomes.some(n => cenario.tokensOcultos?.includes(n)) || (!!cenaId && cenaId !== (cenario.ativa || 'default'));
    enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto, ts: Date.now(), ...(oculto ? { privado: true } : {}) });
}
