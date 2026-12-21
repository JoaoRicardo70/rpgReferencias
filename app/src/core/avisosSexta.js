// ==========================================
// 🔔 AVISOS DA SEXTA-FEIRA NO 3D — ela avisa antes de você perguntar: Vida baixa, "é a sua vez", "você é o próximo",
// "o combate começou". São regras simples (nada de IA, então não gasta a chave do Gemini nem a cota), comparando
// como a mesa estava com como ficou. Só leitura: nada é gravado.
// ==========================================
import { getTetoExibidoComFator } from './vitals.js';
import { tomDaSexta, fraseDoAviso } from './personalidadeSexta.js';

export const LIMIARES_VIDA = [50, 25, 10]; // % — avisa ao CRUZAR para baixo
export const DURACAO_AVISO = 6000; // ms na tela
export const MAX_AVISOS = 3;
export const CARENCIA_AVISOS = 3000; // ms depois de abrir o 3D sem avisar (a ficha ainda está chegando)
export const CHAVE_VOZ = 'rpgAvisosSexta_voz'; // '1' = a Sexta também fala os avisos (padrão: só mostra)

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

// Vida da ficha: { atual, pct (0–100) }, ou null se a ficha não tem Vida.
export function vidaDaFicha(ficha) {
    if (!ficha || !ficha.vida) return null;
    let teto = 0;
    try { teto = num(getTetoExibidoComFator('vida', ficha)); } catch (e) { teto = 0; }
    if (teto <= 0) return null;
    const atual = ficha.vida.atual === undefined ? teto : num(ficha.vida.atual);
    return { atual, pct: Math.max(0, Math.min(100, (atual / teto) * 100)) };
}
export function porcentagemDeVida(ficha) {
    const v = vidaDaFicha(ficha);
    return v ? v.pct : null;
}

// Como a mesa está agora, do ponto de vista de quem joga.
export function fotoParaAvisos({ minhaFicha, meuNome, resumoTurno } = {}) {
    const ordem = Array.isArray(resumoTurno && resumoTurno.ordem) ? resumoTurno.ordem.filter(Boolean) : [];
    const emCombate = ordem.length > 0 && !!(resumoTurno && resumoTurno.combateAtivo);
    let vezDe = null; let proximo = null;
    if (emCombate) {
        const idx = ((Math.floor(num(resumoTurno.turnoAtualIndex)) % ordem.length) + ordem.length) % ordem.length;
        vezDe = ordem[idx] && ordem[idx].nome;
        proximo = ordem.length > 1 ? (ordem[(idx + 1) % ordem.length] && ordem[(idx + 1) % ordem.length].nome) : null;
    }
    return {
        meuNome: meuNome || '',
        vida: vidaDaFicha(minhaFicha),
        emCombate,
        vezDe,
        proximo,
        turno: emCombate ? `${num(resumoTurno.rodadaAtual)}#${num(resumoTurno.turnoAtualIndex)}#${ordem.map(e => e.nome).join('|')}` : '',
    };
}

// Avisos que surgem da mudança `antes` → `agora`. Na primeira foto (antes = null) não avisa nada: quem abre o
// tabuleiro no meio do combate não leva uma enxurrada de avisos velhos.
// As falas seguem o tom da Sexta (core/personalidadeSexta.js): doce com o criador, parceira do Mestre, ácida com os
// outros, fria em perigo.
// `opcoes.sorteio()` → [0, 1) escolhe a variação de cada fala; `opcoes.momento` entra no id (os testes passam fixos).
export function avisosNovos(antes, agora, { momento = Date.now(), sorteio = Math.random, isMestre = false } = {}) {
    if (!antes || !agora || antes.meuNome !== agora.meuNome) return [];
    const avisos = [];
    const tom = tomDaSexta({ meuNome: agora.meuNome, vidaPct: agora.vida ? agora.vida.pct : null, isMestre });
    const aviso = (tipo, nivel = 'info', pct = null) => avisos.push({
        id: `${tipo}_${momento}_${avisos.length}`, tipo, nivel, tom, texto: fraseDoAviso(tipo, tom, { pct, sorteio: sorteio() }),
    });

    if (!antes.emCombate && agora.emCombate) aviso('combate');

    // Só quando a Vida de fato CAIU (um teto maior por Forma/buff baixa a % sem dano nenhum e não avisa).
    if (antes.vida && agora.vida && agora.vida.atual < antes.vida.atual) {
        const cruzados = LIMIARES_VIDA.filter(l => antes.vida.pct > l && agora.vida.pct <= l);
        if (cruzados.length) {
            const pior = Math.min(...cruzados);
            aviso('vida', pior <= 25 ? 'perigo' : 'atencao', agora.vida.pct);
        }
    }

    if (agora.emCombate && agora.meuNome && agora.turno !== antes.turno) {
        if (agora.vezDe === agora.meuNome) aviso('vez', 'destaque');
        else if (agora.proximo === agora.meuNome) aviso('proximo');
    }
    return avisos;
}

// Texto para a voz: sem emoji.
export function textoFaladoDoAviso(texto) {
    return String(texto || '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim();
}

export function avisosFalados() {
    try { return localStorage.getItem(CHAVE_VOZ) === '1'; } catch (e) { return false; }
}
export function definirAvisosFalados(ligado) {
    try { localStorage.setItem(CHAVE_VOZ, ligado ? '1' : '0'); } catch (e) { /* sem localStorage */ }
}
