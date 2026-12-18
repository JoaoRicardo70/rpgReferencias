import { describe, it, expect } from 'vitest';
import { FORMAS_RELEVO } from './relevo3D';

const GEOMETRIAS = ['caixa', 'cone', 'piramide', 'esfera', 'cilindro', 'prisma', 'octaedro', 'dodecaedro', 'icosaedro'];
const FORMAS = Object.keys(FORMAS_RELEVO);

describe('FORMAS_RELEVO - invariantes de todas as formas', () => {
    it.each(FORMAS)('%s: bases/topos em [0,1], topo máximo = 1, largura válida, geometria válida', (f) => {
        const partes = FORMAS_RELEVO[f];
        expect(partes.length).toBeGreaterThan(0);
        partes.forEach((p) => {
            expect(p.base).toBeGreaterThanOrEqual(0);
            expect(p.base).toBeLessThan(p.topo);
            expect(p.topo).toBeLessThanOrEqual(1);
            expect(p.largura).toBeGreaterThan(0);
            expect(p.largura).toBeLessThanOrEqual(1.02);
            expect(GEOMETRIAS).toContain(p.geometria);
        });
        expect(Math.max(...partes.map((p) => p.topo))).toBe(1);
    });
});

describe('vegetação em camadas', () => {
    it('arvore: tronco + 2 copas, a de cima mais estreita e mais alta', () => {
        const [tronco, baixo, cima] = FORMAS_RELEVO.arvore;
        expect(FORMAS_RELEVO.arvore).toHaveLength(3);
        expect(tronco.geometria).toBe('cilindro');
        expect(baixo.geometria).toBe('icosaedro');
        expect(cima.geometria).toBe('icosaedro');
        expect(cima.largura).toBeLessThan(baixo.largura);
        expect(cima.topo).toBeGreaterThan(baixo.topo);
        expect(cima.base).toBeGreaterThan(baixo.base);
    });
    it.each(['pinheiro', 'pinheiro_neve'])('%s: tronco + 3 cones que estreitam e sobem', (f) => {
        const partes = FORMAS_RELEVO[f];
        expect(partes).toHaveLength(4);
        expect(partes[0].geometria).toBe('cilindro');
        const cones = partes.slice(1);
        cones.forEach((c) => expect(c.geometria).toBe('cone'));
        for (let i = 1; i < cones.length; i++) {
            expect(cones[i].largura).toBeLessThan(cones[i - 1].largura);
            expect(cones[i].topo).toBeGreaterThan(cones[i - 1].topo);
            expect(cones[i].base).toBeGreaterThan(cones[i - 1].base);
        }
        expect(cones[2].topo).toBe(1);
    });
    it('cacto: cilindro + esfera no topo', () => {
        const [corpo, topo] = FORMAS_RELEVO.cacto;
        expect(FORMAS_RELEVO.cacto).toHaveLength(2);
        expect(corpo.geometria).toBe('cilindro');
        expect(topo.geometria).toBe('esfera');
        expect(topo.topo).toBe(1);
        expect(topo.base).toBeGreaterThan(corpo.base);
    });
});
