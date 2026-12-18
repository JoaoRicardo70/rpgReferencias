import { describe, it, expect } from 'vitest';
import { ehGrama, tufosDeGrama, ALTURA_DO_TUFO, MAXIMO_DE_TUFOS } from './grama3D';
import { opcoesDaQualidade, QUALIDADE_ALTA, QUALIDADE_MEDIA, QUALIDADE_BAIXA, QUALIDADES } from './qualidade3D';

const planicie = (extra = {}) => ({ bioma: 'planicie', semente: 1234, detalhe: 'simples', ...extra });

describe('ehGrama', () => {
    it('verde domina: true', () => {
        expect(ehGrama([60, 140, 50])).toBe(true);
        expect(ehGrama([60, 140, 50], 'terra')).toBe(true);
    });
    it('não verde: false', () => {
        expect(ehGrama([200, 180, 120])).toBe(false); // areia
        expect(ehGrama([240, 245, 250])).toBe(false); // neve
        expect(ehGrama([40, 80, 200])).toBe(false); // água
        expect(ehGrama([20, 30, 20])).toBe(false); // verde muito escuro (g < 40)
    });
    it('solo não terra (água, rua, lava): false mesmo verde', () => {
        expect(ehGrama([60, 140, 50], 'agua')).toBe(false);
        expect(ehGrama([60, 140, 50], 'rua')).toBe(false);
    });
    it('cor inválida: false', () => {
        expect(ehGrama(null)).toBe(false);
        expect(ehGrama(undefined)).toBe(false);
        expect(ehGrama('verde')).toBe(false);
    });
});

describe('tufosDeGrama', () => {
    it('determinístico para a mesma semente; semente diferente muda', () => {
        const a = tufosDeGrama(planicie(), { lado: 30, porCasa: 3 });
        const b = tufosDeGrama(planicie(), { lado: 30, porCasa: 3 });
        expect(a.length).toBeGreaterThan(0);
        expect(b).toEqual(a);
        const c = tufosDeGrama(planicie({ semente: 999 }), { lado: 30, porCasa: 3 });
        expect(c).not.toEqual(a);
    });
    it('[] sem fundo, sem bioma ou porCasa 0/negativo/inválido', () => {
        expect(tufosDeGrama(null, { porCasa: 6 })).toEqual([]);
        expect(tufosDeGrama(undefined, { porCasa: 6 })).toEqual([]);
        expect(tufosDeGrama({ semente: 1 }, { porCasa: 6 })).toEqual([]);
        expect(tufosDeGrama(planicie(), { porCasa: 0 })).toEqual([]);
        expect(tufosDeGrama(planicie(), { porCasa: -2 })).toEqual([]);
        expect(tufosDeGrama(planicie(), { porCasa: NaN })).toEqual([]);
        expect(tufosDeGrama(planicie())).toEqual([]);
    });
    it('deserto e neve: sem grama', () => {
        expect(tufosDeGrama({ bioma: 'deserto', semente: 5 }, { lado: 30, porCasa: 6 })).toEqual([]);
        expect(tufosDeGrama({ bioma: 'neve', semente: 5 }, { lado: 30, porCasa: 6 })).toEqual([]);
    });
    it('planície: tufos dentro de [0, lado), com altura, giro e cor válidos', () => {
        const lado = 30;
        const t = tufosDeGrama(planicie(), { lado, porCasa: 3 });
        expect(t.length).toBeGreaterThan(100);
        for (const p of t) {
            expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThan(lado);
            expect(p.z).toBeGreaterThanOrEqual(0); expect(p.z).toBeLessThan(lado);
            expect(p.altura).toBeGreaterThanOrEqual(ALTURA_DO_TUFO[0]);
            expect(p.altura).toBeLessThanOrEqual(ALTURA_DO_TUFO[1]);
            expect(p.giro).toBeGreaterThanOrEqual(0); expect(p.giro).toBeLessThan(Math.PI * 2 + 1e-9);
            expect(p.cor).toHaveLength(3);
            expect(ehGrama(p.cor)).toBe(true);
        }
    });
    it('nunca passa de porCasa * lado^2 nem do máximo', () => {
        const t = tufosDeGrama(planicie(), { lado: 30, porCasa: 3 });
        expect(t.length).toBeLessThanOrEqual(30 * 30 * 3);
        const grande = tufosDeGrama(planicie(), { lado: 60, porCasa: 100 });
        expect(grande.length).toBeLessThanOrEqual(MAXIMO_DE_TUFOS);
    });
    it('casas ocupadas (alturas) ficam sem tufos', () => {
        const livre = tufosDeGrama(planicie(), { lado: 30, porCasa: 6 });
        const alturas = new Map();
        for (let x = 0; x < 15; x++) for (let y = 0; y < 30; y++) alturas.set(`${x}_${y}`, 2);
        const t = tufosDeGrama(planicie(), { lado: 30, porCasa: 6, alturas });
        expect(t.length).toBeGreaterThan(0);
        expect(t.length).toBeLessThan(livre.length);
        for (const p of t) expect(alturas.has(`${Math.floor(p.x)}_${Math.floor(p.z)}`)).toBe(false);
        // os que sobraram são exatamente os livres sem ocupação (posição não depende dos anteriores)
        const esperados = livre.filter(p => !alturas.has(`${Math.floor(p.x)}_${Math.floor(p.z)}`));
        expect(t).toEqual(esperados);
    });
    it('alturas inválidas são ignoradas', () => {
        const livre = tufosDeGrama(planicie(), { lado: 30, porCasa: 2 });
        expect(tufosDeGrama(planicie(), { lado: 30, porCasa: 2, alturas: {} })).toEqual(livre);
        expect(tufosDeGrama(planicie(), { lado: 30, porCasa: 2, alturas: null })).toEqual(livre);
    });
    it('lado 60 gera cerca de 4x o de lado 30', () => {
        const a = tufosDeGrama(planicie(), { lado: 30, porCasa: 3 }).length;
        const b = tufosDeGrama(planicie(), { lado: 60, porCasa: 3 }).length;
        expect(a).toBeGreaterThan(0);
        expect(b / a).toBeGreaterThan(3);
        expect(b / a).toBeLessThan(5);
    });
    it('mais porCasa gera mais tufos', () => {
        const a = tufosDeGrama(planicie(), { lado: 30, porCasa: 1 }).length;
        const b = tufosDeGrama(planicie(), { lado: 30, porCasa: 6 }).length;
        expect(b).toBeGreaterThan(a * 3);
    });
    it('floresta e vila também têm grama (algum verde)', () => {
        expect(tufosDeGrama({ bioma: 'floresta', semente: 7 }, { lado: 30, porCasa: 3 }).length).toBeGreaterThan(0);
        expect(tufosDeGrama({ bioma: 'vila', semente: 7 }, { lado: 30, porCasa: 3 }).length).toBeGreaterThan(0);
    });
    it('lado inválido cai no padrão sem quebrar', () => {
        expect(() => tufosDeGrama(planicie(), { lado: NaN, porCasa: 1 })).not.toThrow();
        expect(tufosDeGrama(planicie(), { lado: 'x', porCasa: 1 }).length).toBeGreaterThan(0);
    });
    it('detalhe elaborado também é determinístico', () => {
        const f = planicie({ detalhe: 'elaborado' });
        expect(tufosDeGrama(f, { lado: 30, porCasa: 2 })).toEqual(tufosDeGrama(f, { lado: 30, porCasa: 2 }));
    });
});

describe('qualidade3D - grama', () => {
    it('alta 6, média 3, baixa 0', () => {
        expect(opcoesDaQualidade(QUALIDADE_ALTA).grama).toBe(6);
        expect(opcoesDaQualidade(QUALIDADE_MEDIA).grama).toBe(3);
        expect(opcoesDaQualidade(QUALIDADE_BAIXA).grama).toBe(0);
    });
    it('decrescente e inválida cai na padrão (alta)', () => {
        const [a, m, b] = QUALIDADES.map(q => opcoesDaQualidade(q).grama);
        expect(a).toBeGreaterThan(m); expect(m).toBeGreaterThan(b);
        expect(opcoesDaQualidade('xyz').grama).toBe(6);
    });
    it('baixa não gera tufos', () => {
        expect(tufosDeGrama(planicie(), { lado: 30, porCasa: opcoesDaQualidade(QUALIDADE_BAIXA).grama })).toEqual([]);
    });
});
