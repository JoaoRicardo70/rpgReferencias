// ==========================================
// 🎯 USO DIRETO EM ALVOS — lógica pura. Uma Habilidade do Grimório (ficha.poderes) com `uso: 'direto'` não liga:
// o botão Usar escolhe os alvos e aplica os efeitos na hora (services/habilidadesEfeitos.js), como as antigas
// Habilidades de dentro do Poder (core/habilidadesPoder.js), que foram migradas para cá (core/migrarHabilidadesDoPoder.js).
//
//   poder.direto = { passiva?, dados?, efeitoMesa?, secreta?, alvo, maxAlvos?, suporteEmMim?, dano?, estados?, suporte?,
//                    empurrao?, arremesso?, anula?, invoca? }
// O resto vem do próprio item, com o mesmo significado de sempre:
//   tipoAcao (a Ação gasta ao usar; vazio = Ação), custoPorTurno (cobrado AO USAR, nunca por turno),
//   usosMax/usosPor (core/usosPoder.js), recargaTurnos/recargaRestante (core/recargaPoder.js), genjutsu,
//   requisitos (core/requisitosHabilidade.js) e o bloqueio de Raça (core/racas.js).
// ==========================================
import { normalizarHabilidade, LIMITE_EFEITO_MESA } from './habilidadesPoder.js';
import { normalizarTipoAcao } from './acoesTecnica.js';
import { podeUsar, gastarUso, descreverUsos, limiteDeUsos } from './usosPoder.js';
import { emRecarga, mensagemRecarga, iniciarRecarga } from './recargaPoder.js';
import { cobrarCustoDeAtivacao, normalizarCustosPorTurno, ENERGIAS_CUSTO } from './custoPorTurno.js';
import { motivoCustosBloqueados } from './bloqueioDepois.js';
import { avaliarRequisitos, textoFaltaRequisitos } from './requisitosHabilidade.js';
import { poderBloqueado } from './racas.js';
import { motivoItemAnulado } from './anulacao.js';

export const ehUsoDireto = (p) => !!p && p.uso === 'direto';

// Os campos de efeito que `poder.direto` guarda (o resto é do item).
const CAMPOS_DIRETO = ['dados', 'efeitoMesa', 'secreta', 'alvo', 'maxAlvos', 'suporteEmMim', 'dano', 'estados', 'suporte', 'empurrao', 'arremesso', 'anula', 'invoca'];

// Limpa o bloco de uso direto (sem campos undefined, que o servidor recusa). Sempre devolve um objeto.
// Usa a mesma limpeza das Habilidades antigas (normalizarHabilidade), para valer exatamente o mesmo.
export function normalizarDireto(bruto) {
    const b = bruto && typeof bruto === 'object' ? bruto : {};
    if (b.passiva === true) {
        const efeitoMesa = String(b.efeitoMesa ?? '').trim().slice(0, LIMITE_EFEITO_MESA).trim();
        return { passiva: true, ...(efeitoMesa ? { efeitoMesa } : {}) };
    }
    const h = normalizarHabilidade({ ...b, id: '_', nome: '_', tipo: 'acao' });
    const saida = {};
    CAMPOS_DIRETO.forEach((k) => { if (h[k] !== undefined) saida[k] = h[k]; });
    return saida;
}

// A Habilidade "no formato antigo" que os efeitos (services/habilidadesEfeitos.js) e os selos sabem ler.
export function habilidadeDoItem(p) {
    if (!p) return null;
    const d = normalizarDireto(p.direto);
    return {
        id: String(p.id), nome: String(p.nome || 'Habilidade'), descricao: p.descricao || '',
        tipo: d.passiva ? 'passiva' : (normalizarTipoAcao(p.tipoAcao) || 'acao'),
        ...(p.genjutsu ? { genjutsu: p.genjutsu } : {}),
        ...d,
    };
}

// Cópia das energias para simular a cobrança sem mexer na ficha.
const copiaParaCobrar = (ficha) => {
    const copia = { ...ficha };
    ENERGIAS_CUSTO.forEach((k) => { if (ficha[k]) copia[k] = { ...ficha[k] }; });
    return copia;
};
const cobranca = (ficha, p) => cobrarCustoDeAtivacao(ficha, { id: p.id, nome: p.nome, cobrarAoAtivar: true, custoPorTurno: p.custoPorTurno });

// Por que o item não pode ser usado agora ('' = pode).
export function motivoNaoPodeUsarDireto(ficha, p, { cenaId = 'default', cenario = null } = {}) {
    if (!ficha || !p) return 'Habilidade não encontrada.';
    if (!ehUsoDireto(p)) return `"${p.nome}" não é de uso direto.`;
    if (normalizarDireto(p.direto).passiva) return 'Habilidade passiva: vale sozinha.';
    if (poderBloqueado(cenario, ficha, p).bloqueado) return `"${p.nome}" está bloqueada.`;
    // 🚫 Anulada por alguém (core/anulacao.js) até o próximo turno.
    const anulada = motivoItemAnulado(ficha, 'poderes', p);
    if (anulada) return anulada;
    const req = avaliarRequisitos(ficha, p, cenario);
    if (!req.ok) return textoFaltaRequisitos(p, req);
    if (emRecarga(p)) return mensagemRecarga(p);
    if (!podeUsar(ficha, p, cenaId)) return `Sem usos: voltam ao ${limiteDeUsos(p).por === 'cena' ? 'trocar de cena ou descansar' : 'descansar'}.`;
    // ⛔ Energia bloqueada depois de outra Habilidade.
    const bloqueio = motivoCustosBloqueados(ficha, normalizarCustosPorTurno(p.custoPorTurno));
    if (bloqueio) return bloqueio;
    const c = cobranca(copiaParaCobrar(ficha), p);
    if (!c.ok) return `Sem ${c.faltou} para o custo.`;
    return '';
}

// Usa o item NO RASCUNHO da ficha: paga o custo, gasta o uso e começa a recarga.
// { ok, motivo, textoCusto, gastos }. Com ok=false nada muda.
export function usarDireto(ficha, poderId, opcoes = {}) {
    const p = (ficha?.poderes || []).find(x => x && String(x.id) === String(poderId));
    const motivo = motivoNaoPodeUsarDireto(ficha, p, opcoes);
    if (motivo) return { ok: false, motivo, textoCusto: '', gastos: [] };
    const c = cobranca(ficha, p);
    gastarUso(ficha, p, opcoes.cenaId || 'default');
    iniciarRecarga(p);
    return { ok: true, motivo: '', textoCusto: c.texto.replace(/ ao ativar$/, ' ao usar'), gastos: c.gastos };
}

// Selos do cartão: ["🎯 Um alvo", "💥 4d10+20", "🩸 estado", ...].
export function descreverDireto(ficha, p, cenaId = 'default') {
    const h = habilidadeDoItem(p);
    if (!h) return [];
    if (h.tipo === 'passiva') return ['🌙 Passiva: vale sozinha'];
    const selos = [];
    const temAlvo = !!(h.dano || (h.estados && h.estados.length) || h.suporte || h.empurrao || h.anula || h.invoca);
    if (temAlvo) selos.push(h.alvo === 'si' ? '🎯 Só em mim' : h.alvo === 'varios' ? `🎯 Até ${h.maxAlvos || 3} alvos` : '🎯 Um alvo');
    if (h.dados) selos.push(`🎲 ${h.dados}`);
    if (h.dano) selos.push(`💥 ${h.dano.valor}`);
    if (h.estados && h.estados.length) selos.push('🩸 estado');
    if (h.suporte) selos.push('✨ cura/escudo/bônus');
    if (h.suporte && h.suporte.restaura) selos.push('🔋 energia');
    if (h.empurrao) selos.push(`👊 ${h.arremesso?.puxa ? 'puxa' : 'empurra'} ${h.empurrao}`);
    if (h.anula) selos.push(`🚫 anula ${[h.anula.habilidade ? 'habilidade' : '', h.anula.atributo ? 'atributo' : ''].filter(Boolean).join(' e ')}`);
    if (h.invoca) selos.push(`👥 ${h.invoca.quantidade} ${h.invoca.nome}${h.invoca.imunidade === 'exceto_selo' ? ' (só Selo fere)' : (h.invoca.imunidade === 'total' ? ' (imunes)' : '')}`);
    const usos = descreverUsos(ficha, p, cenaId);
    if (usos) selos.push(`🔁 ${usos}`);
    if (!temAlvo && !h.dados && !h.efeitoMesa) selos.push('⚠️ sem efeitos: configure no cartão');
    return selos;
}
