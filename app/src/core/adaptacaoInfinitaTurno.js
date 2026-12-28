// ==========================================
// ♾️ ADAPTAÇÃO INFINITA — o que muda no COMEÇO DO TURNO do portador (regras em core/adaptacaoInfinita.js). Lógica pura, no RASCUNHO.
//   acerto    +1 turno contado (cada turno vale +8 de Acerto)
//   ca        +1 turno atingido se o contador de golpes do dono subiu desde o turno anterior (cada um vale +8 de Resistência)
//   continuo  cada estado de dano por turno conta 1 turno; no 2º ele sai (depois do dano deste turno) e o portador fica imune a ele
// Chamado por components/mapa/MapaFormContext.jsx > aplicarInicioDeTurno, DEPOIS do dano dos estados.
// ==========================================
import { DANO_POR_TURNO, condicoesDaFicha, tirarEstado, nomeDoEstado, iconeDoEstado } from './condicoes.js';
import { definicaoEstadoNovo } from './estadosNovos.js';
import { algumaRegraLigada, regraLigada, estadoDaLuta, TURNOS_DANO_CONTINUO } from './adaptacaoInfinita.js';

export const CAMINHO_ADAPTACAO_INFINITA = 'combate/adaptacaoInfinita';

const inteiro = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };
export const causaDanoPorTurno = (id) => !!(DANO_POR_TURNO[id] || (definicaoEstadoNovo(id) || {}).dano);

// Devolve { textos, caminhos } (vazios se nenhuma regra de turno está ligada). Nunca lança.
export function passarTurnoDaAdaptacaoInfinita(ficha) {
    const vazio = { textos: [], caminhos: [] };
    try {
        if (!ficha || !algumaRegraLigada(ficha)) return vazio;
        if (!['acerto', 'ca', 'continuo'].some(id => regraLigada(ficha, id))) return vazio;
        if (!ficha.combate) ficha.combate = {};
        const luta = { ...estadoDaLuta(ficha) };
        const textos = [];
        const caminhos = [CAMINHO_ADAPTACAO_INFINITA];
        if (regraLigada(ficha, 'acerto')) luta.turnos = inteiro(luta.turnos) + 1;
        if (regraLigada(ficha, 'ca')) {
            const total = inteiro(ficha.combate.adaptacaoTipos && ficha.combate.adaptacaoTipos.total);
            if (total > inteiro(luta.vistos)) luta.atingido = inteiro(luta.atingido) + 1;
            luta.vistos = total;
        }
        if (regraLigada(ficha, 'continuo')) {
            const dot = {};
            const imuneDot = { ...(luta.imuneDot || {}) };
            const sairam = [];
            condicoesDaFicha(ficha).forEach((c) => {
                if (!causaDanoPorTurno(c.id)) return;
                const n = inteiro((luta.dot || {})[c.id]) + 1;
                if (n >= TURNOS_DANO_CONTINUO) { sairam.push(c.id); imuneDot[c.id] = true; } else dot[c.id] = n;
            });
            if (sairam.length > 0) {
                let lista = ficha.condicoes;
                sairam.forEach((id) => { lista = tirarEstado(lista, id); });
                ficha.condicoes = lista;
                caminhos.push('condicoes');
                textos.push(`♾️ Adaptação Infinita: ${sairam.map(id => `${iconeDoEstado(id)} ${nomeDoEstado(id)}`).join(', ')} saiu depois de ${TURNOS_DANO_CONTINUO} turnos, e agora é imune`);
            }
            luta.dot = dot;
            luta.imuneDot = imuneDot;
        }
        ficha.combate.adaptacaoInfinita = luta;
        return { textos, caminhos };
    } catch (e) { console.error('Adaptação Infinita: o começo do turno falhou', e); return vazio; }
}
