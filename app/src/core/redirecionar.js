// ==========================================
// 🔀 REDIRECIONAR O GOLPE (Desorientação) — lógica pura. Reação com o efeito `redirecionar` (core/reacoes.js): quem é atacado, na hora
// de escolher a defesa, joga o golpe em outra criatura ao lado (o valor da Reação é o alcance em quadrados; vazio = 1).
// Só golpe de alvo único. O Acerto já rolado continua valendo; as condições sobre o alvo e a defesa são refeitas no novo. O novo alvo escolhe a própria defesa e não pode passar o golpe adiante (services/escolhaDefesa.js).
// ==========================================
import { getReacoesDosEfeitos, getReacaoDaTecnica } from './reacoes.js';
import { getAcoesExibicao } from './acoes.js';
import { itemAnulado } from './anulacao.js';
import { semComoEsquivar } from './evasao.js';
import { getPosicaoEntidade, distanciaQuadrados } from './alcance.js';

const GATILHOS_VALIDOS = ['sempre', 'acertou', 'errou'];

// A Reação de redirecionar com o maior alcance, ou null: { nome, alcance }.
export function reacaoDeRedirecionar(ficha) {
    const opcoes = [];
    const juntar = (t, r) => {
        if (r && r.efeito === 'redirecionar' && GATILHOS_VALIDOS.includes(r.gatilho)) opcoes.push({ nome: t.nome || 'Redirecionar', alcance: Math.max(1, Math.floor(r.valor)) });
    };
    (Array.isArray(ficha?.poderes) ? ficha.poderes : []).forEach(t => { if (t && !itemAnulado(ficha, 'poderes', t.id)) getReacoesDosEfeitos(t).forEach(r => juntar(t, r)); });
    (Array.isArray(ficha?.ataquesElementais) ? ficha.ataquesElementais : []).forEach(t => { if (t && t.equipado && !itemAnulado(ficha, 'ataquesElementais', t.id)) juntar(t, getReacaoDaTecnica(t)); });
    return opcoes.sort((a, b) => b.alcance - a.alcance)[0] || null;
}

// A Reação que dá para usar AGORA: ainda há Reação no turno e o personagem consegue se mexer.
export function redirecionarDisponivel(ficha) {
    const r = reacaoDeRedirecionar(ficha);
    return r && getAcoesExibicao(ficha).reacao.atual > 0 && !semComoEsquivar(ficha) ? r : null;
}

// Nomes de quem está perto o bastante do alvo, na mesma cena e de pé. `permitido(nome, ficha)` = o resto das regras da mesa.
export function candidatosAoLado({ alvoNome, fichas, cenaId = 'default', escala = 1.5, alcance = 1, permitido = () => true }) {
    const daCena = (f) => { const p = getPosicaoEntidade(f, cenaId); return p && (p.cenaId || 'default') === cenaId ? p : null; };
    const centro = daCena((fichas || {})[alvoNome]);
    if (!centro) return [];
    return Object.keys(fichas).filter((nome) => {
        const f = fichas[nome];
        if (nome === alvoNome || !f || !(Number(f.vida && f.vida.atual) > 0)) return false;
        const p = daCena(f);
        return !!p && distanciaQuadrados(centro, p, escala) <= alcance && permitido(nome, f);
    }).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
