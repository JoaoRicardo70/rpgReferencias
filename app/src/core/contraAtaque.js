// ==========================================
// ⚔️ CONTRA-ATAQUE QUE CANCELA O GOLPE — lógica pura. Reação com o efeito `contra_cancelar` (gasta a Reação) ou `contra_cancelar_livre`
// (não gasta): na hora de escolher a defesa, quem foi atacado contra-ataca ANTES do golpe. Ele rola um Acerto normal contra o atacante:
//   acertou → o golpe inteiro é cancelado (para todos os alvos); errou → ele se defende com Esquiva ou Bloqueio, como sempre.
// O Acerto do contra-ataque leva `contraDe` = id do pedido que ele tenta cancelar (services/escolhaDefesa.js). Um contra-ataque não pode
// ser cancelado por outro.
// ==========================================
import { getReacoesDosEfeitos, getReacaoDaTecnica } from './reacoes.js';
import { getAcoesExibicao } from './acoes.js';
import { itemAnulado } from './anulacao.js';
import { modificadoresDeEstados } from './condicoes.js';
import { CONTRA_ATACAR, mesmoNome, lerPedidos } from './escolhaDefesa.js';

const EFEITO_LIVRE = 'contra_cancelar_livre';
const EFEITOS_DO_CONTRA = ['contra_cancelar', EFEITO_LIVRE];

// O contra-ataque da ficha: { nome, livre } ou null. Com mais de um, vale o que não gasta a Reação.
export function contraAtaqueDaFicha(ficha) {
    const opcoes = [];
    const juntar = (t, r) => { if (r && r.gatilho !== 'aliado' && EFEITOS_DO_CONTRA.includes(r.efeito)) opcoes.push({ nome: t.nome || 'Contra-ataque', livre: r.efeito === EFEITO_LIVRE }); };
    (Array.isArray(ficha?.poderes) ? ficha.poderes : []).forEach(t => { if (t && !itemAnulado(ficha, 'poderes', t.id)) getReacoesDosEfeitos(t).forEach(r => juntar(t, r)); });
    (Array.isArray(ficha?.ataquesElementais) ? ficha.ataquesElementais : []).forEach(t => { if (t && t.equipado && !itemAnulado(ficha, 'ataquesElementais', t.id)) juntar(t, getReacaoDaTecnica(t)); });
    return opcoes.find(o => o.livre) || opcoes[0] || null;
}

// Só imobilizado ainda golpeia; incapacitado ou sem turno (Paralisado, Dormindo...), não.
function semComoAtacar(ficha) {
    const m = modificadoresDeEstados(ficha);
    return !!(m.incapacitado || m.perdeTurno);
}

// O que dá para usar AGORA: há Reação (ou ele não gasta) e o personagem consegue atacar.
export function contraAtaqueDisponivel(ficha) {
    const c = contraAtaqueDaFicha(ficha);
    return c && (c.livre || getAcoesExibicao(ficha).reacao.atual > 0) && !semComoAtacar(ficha) ? c : null;
}

export function escolhaDoAlvo(pedido, alvo) {
    const chave = Object.keys((pedido && pedido.escolhas) || {}).find(n => mesmoNome(n, alvo));
    return chave ? pedido.escolhas[chave] : null;
}

export const escolheuContra = (escolha) => !!escolha && escolha.escolha === CONTRA_ATACAR;

// O Acerto do contra-ataque de `alvo` contra o golpe `pedido`: true (acertou o atacante), false (não acertou) ou null (ainda não saiu).
export function resultadoDoContra(feed, pedido, alvo) {
    const acerto = (Array.isArray(feed) ? feed : []).find(f => f && f.tipo === 'acerto' && f.contraDe && f.contraDe === pedido.id && mesmoNome(f.nome, alvo));
    if (!acerto) return null;
    return Object.values(acerto.alvosArea || {}).some(a => a && a.acertou && mesmoNome(a.nome, pedido.atacante));
}

// Em que ponto está o contra-ataque de `alvo`: null (não escolheu contra-atacar), 'esperando' (falta rolar o Acerto),
// 'rolado' (falta o atacante escolher a defesa dele), 'acertou' ou 'errou' (falta escolher a própria defesa).
export function situacaoDoContra(feed, pedido, alvo) {
    if (!pedido || !escolheuContra(escolhaDoAlvo(pedido, alvo))) return null;
    const resultado = resultadoDoContra(feed, pedido, alvo);
    if (resultado !== null) return resultado ? 'acertou' : 'errou';
    return lerPedidos(feed).some(p => p.contraDe === pedido.id && mesmoNome(p.atacante, alvo)) ? 'rolado' : 'esperando';
}
