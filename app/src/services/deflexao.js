// ==========================================
// 🔁 DEFLEXÃO (aplicação) — o cliente do DEFENSOR grava o dano devolvido no atacante, como o Reflexo (core/reflexo.js) faz.
//   Ver as regras em core/deflexao.js. O dano passa pelas Reduções/Resistências do atacante (core/alvoCombate.js > reduzirDanoNoAlvo).
// ==========================================
import { resolverAtacanteParaDeflexao } from '../core/deflexao';
import { reduzirDanoNoAlvo } from '../core/alvoCombate';
import { danoExibidoParaBruto } from '../core/vitals';
import { gravarVidaDoAlvo } from './danoAlvo';
import { nivelNaInteracao } from '../core/vantagemElemental';
import useStore from '../stores/useStore';
import { paraBarra } from '../core/vidaCombate';
import { fatorDaFicha } from './vidaCombate';

// → { ok, final?, textos?, motivo? }. `dano` = dano ORIGINAL do golpe (escala exibida, o do feed); falha fechada sem atacante/CA válidos.
export function aplicarDanoDeflexao({ atacante, dano, elemento = '', tiposDano = [], ajuste = 0, energias, personagens, divisorPoderMesa }) {
    const r = resolverAtacanteParaDeflexao(atacante, { personagens, divisorPoderMesa });
    if (!r) return { ok: false, motivo: 'O atacante não está na mesa (ou não tem CA válida): o dano da Deflexão não foi aplicado.' };
    const st = useStore.getState?.() || {};
    const final = reduzirDanoNoAlvo(r.alvo, Math.max(0, Number(dano) || 0), elemento || '', { nivelInteracao: nivelNaInteracao(st.minhaFicha, elemento), energias, tiposDano, ajuste, cenario: st.cenario }).final;
    if (!(final > 0)) return { ok: true, final: 0, textos: [] };
    const fatorVida = fatorDaFicha(r.alvo.ficha);
    const gv = gravarVidaDoAlvo(r.id, r.alvo, Math.max(0, (Number(r.alvo.hpAtual) || 0) - danoExibidoParaBruto(paraBarra(final, fatorVida))), { elemento: elemento || null, ...(fatorVida !== 1 && { pontos: final }) });
    return { ok: true, final, textos: (gv && gv.textos) || [] };
}
