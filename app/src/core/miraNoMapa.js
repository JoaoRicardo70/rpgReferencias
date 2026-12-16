// ==========================================
// 🎯 MIRA PELO CLIQUE NO 3D: clicar num personagem no tabuleiro 3D mira nele (clicar de novo solta), com as MESMAS
// regras do botão "🎯 Mirar" da moldura do Mapa (MapaCombate.jsx > MapaHologramaAcao): não mira em si mesmo, a regra
// de PvP (core/alvoCombate.js > motivoBloqueioAlvo) e a figura falsa de uma ilusão se comporta como quem ela imita
// (a decisão vem com a mesma cara; só quem executa avisa o Mestre). Lógica pura: quem executa é useMirarNoMapa.
// ==========================================
import { idAlvoPersonagem, motivoBloqueioAlvo } from './alvoCombate';
import { getTipoPersonagem } from './tipoPersonagem';

export const MIRA_NADA = 'nada';
export const MIRA_MIRAR = 'mirar';
export const MIRA_SOLTAR = 'soltar';
export const MIRA_MIRAR_FANTASMA = 'mirarFantasma';
export const MIRA_SOLTAR_FANTASMA = 'soltarFantasma';
export const MIRA_BLOQUEADA = 'bloqueado';

// `nome`: quem foi clicado. `proprios`: nomes que nunca viram alvo (eu, o NPC que o Mestre está atuando).
// `alvoAtual`: alvoSelecionado ('pj:<nome>'); `miradoFantasma`: a figura falsa mirada. `fichaAlvo`: a ficha de quem
// foi clicado (na figura falsa, a de quem ela imita). → { acao, id?, motivo? }
export function decidirMira({ nome, proprios = [], alvoAtual = null, miradoFantasma = null, fantasma = false, fichaAlvo = null, fichaAtor = null, atorEhMestre = false } = {}) {
    if (!nome || (Array.isArray(proprios) && proprios.includes(nome))) return { acao: MIRA_NADA };
    const id = idAlvoPersonagem(nome);
    const mirado = fantasma ? miradoFantasma === nome : alvoAtual === id;
    if (mirado) return { acao: fantasma ? MIRA_SOLTAR_FANTASMA : MIRA_SOLTAR };
    const motivo = motivoBloqueioAlvo({
        fichaAtor, atorEhMestre,
        alvo: { isPersonagem: true, tipoPersonagem: getTipoPersonagem(fichaAlvo), ficha: fichaAlvo },
    });
    if (motivo) return { acao: MIRA_BLOQUEADA, motivo };
    return fantasma ? { acao: MIRA_MIRAR_FANTASMA, id: nome } : { acao: MIRA_MIRAR, id };
}

// Quem está mirado agora, como nome de token (o que o 3D desenha): o personagem do alvoSelecionado ('pj:<nome>')
// ou a figura falsa mirada. Sem alvo: null.
export function nomeDoAlvoMirado(alvoSelecionado, miradoFantasma) {
    if (typeof alvoSelecionado === 'string' && alvoSelecionado.startsWith('pj:') && alvoSelecionado.length > 3) return alvoSelecionado.slice(3);
    if (typeof miradoFantasma === 'string' && miradoFantasma) return miradoFantasma;
    return null;
}
