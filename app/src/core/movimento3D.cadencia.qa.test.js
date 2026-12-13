import { describe, it, expect } from 'vitest';
import {
    FOLGA_DO_ENCADEAMENTO, CAMINHO_CURTO_PARA_ENCADEAR, RITMO_MINIMO, RITMO_MAXIMO, DURACAO_MINIMA_ENCADEADA, DURACAO_MAXIMA,
    montarTrajeto, posicaoNoTrajeto, ritmoDoEncadeamento
} from './movimento3D';

// Simula um personagem que recebe um passo a cada `intervalo` s (teclado segurado / NPC) e é desenhado a 60 fps.
function simular({ intervalo, passos, proximoAlvo, inicial, precisao = 1e-9 }) {
    const dt = 1 / 60; const alturas = new Map();
    let pos = [...inicial]; let traj = null; let inicioTraj = 0; let fim = -Infinity; let inicioAnt = -Infinity; let relogio = 0;
    let n = 0; let proximo = 0; let alvo = { ...inicial_para_alvo(inicial) }; const ult = { ...alvo };
    const velocidades = []; const atrasos = []; let ultimoAlvoXZ = null; let trajetosLongos = 0;
    function inicial_para_alvo(i) { return { x: Math.floor(i[0]), y: Math.floor(i[2]) }; }
    while ((n < passos || traj) && relogio < 60) {
        if (n < passos && relogio >= proximo) {
            n++; proximo = relogio + intervalo; alvo = proximoAlvo(alvo, n); ultimoAlvoXZ = alvo;
            const ritmo = n > 1 ? ritmoDoEncadeamento({ emMovimento: !!traj, desdeQueParou: relogio - fim, desdeOInicioAnterior: relogio - inicioAnt }) : null;
            const novo = montarTrajeto({ x: pos[0] - 0.5, y: pos[2] - 0.5, alt: 0 }, { x: alvo.x, y: alvo.y, alt: 0 }, { alturas, mapSize: 200, ritmo });
            if (novo) { if (novo.comprimento > CAMINHO_CURTO_PARA_ENCADEAR) trajetosLongos++; traj = novo; inicioTraj = relogio; inicioAnt = relogio; }
        }
        relogio += dt; const antes = pos;
        if (traj) { const t = (relogio - inicioTraj) / traj.duracao; pos = posicaoNoTrajeto(traj, t); if (t >= 1) { traj = null; fim = relogio; } }
        if (n > 1 && n < passos && relogio > intervalo * 2) {
            velocidades.push(Math.hypot(pos[0] - antes[0], pos[2] - antes[2]) / dt);
            atrasos.push(Math.hypot(ultimoAlvoXZ.x + 0.5 - pos[0], ultimoAlvoXZ.y + 0.5 - pos[2]));
        }
    }
    return { pos, alvo, velocidades, atrasos, trajetosLongos, relogio, terminou: !traj };
}

describe('cadência do encadeamento (simulação)', () => {
    it('andando na diagonal a cada 0,3 s: nunca para, atraso limitado, termina exato', () => {
        const r = simular({ intervalo: 0.3, passos: 20, inicial: [10.5, 0, 10.5], proximoAlvo: (a) => ({ x: a.x + 1, y: a.y + 1 }) });
        expect(Math.min(...r.velocidades)).toBeGreaterThan(0);
        expect(Math.max(...r.atrasos)).toBeLessThan(2); // nunca passa de ~1 passo diagonal de atraso
        expect(r.trajetosLongos).toBe(0);
        expect(r.terminou).toBe(true);
        expect(r.pos[0]).toBeCloseTo(r.alvo.x + 0.5, 9);
        expect(r.pos[2]).toBeCloseTo(r.alvo.y + 0.5, 9);
    });
    it('NPC a cada 0,5 s (ritmo 0,5): nunca para, termina exato e o atraso não cresce', () => {
        const r = simular({ intervalo: 0.5, passos: 30, inicial: [5.5, 0, 5.5], proximoAlvo: (a) => ({ x: a.x + 1, y: a.y }) });
        expect(Math.min(...r.velocidades)).toBeGreaterThan(0);
        const metade = Math.floor(r.atrasos.length / 2);
        expect(Math.max(...r.atrasos.slice(metade))).toBeLessThanOrEqual(Math.max(...r.atrasos.slice(0, metade)) + 0.1);
        expect(Math.max(...r.atrasos)).toBeLessThan(CAMINHO_CURTO_PARA_ENCADEAR);
        expect(r.terminou).toBe(true);
        expect(r.pos[0]).toBeCloseTo(r.alvo.x + 0.5, 9);
    });
    it('NPC no ritmo máximo: o passo encadeado dura ritmo x folga, dentro dos limites', () => {
        const t = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 4, y: 3, alt: 0 }, { ritmo: RITMO_MAXIMO });
        expect(t.duracao).toBeCloseTo(RITMO_MAXIMO * FOLGA_DO_ENCADEAMENTO, 10);
        expect(t.duracao).toBeLessThanOrEqual(DURACAO_MAXIMA);
    });
    it('ritmo mínimo respeita o piso encadeado', () => {
        const t = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 4, y: 3, alt: 0 }, { ritmo: RITMO_MINIMO });
        expect(t.duracao).toBeGreaterThanOrEqual(DURACAO_MINIMA_ENCADEADA);
    });
    it('sem ritmo (clique/arremesso): duração inalterada pela folga', () => {
        const a = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 4, y: 3, alt: 0 });
        const b = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 4, y: 3, alt: 0 }, { ritmo: null });
        expect(a.encadeado).toBeFalsy();
        expect(b.duracao).toBe(a.duracao);
    });
    it('passo isolado encadeado termina exatamente em t=1 no destino', () => {
        const t = montarTrajeto({ x: 3.13, y: 3, alt: 0 }, { x: 4, y: 4, alt: 0 }, { ritmo: 0.3 });
        const p = posicaoNoTrajeto(t, 1);
        expect(p[0]).toBeCloseTo(4.5, 10); expect(p[2]).toBeCloseTo(4.5, 10);
    });
});
