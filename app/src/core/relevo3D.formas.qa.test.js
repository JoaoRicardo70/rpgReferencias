import { describe, it, expect } from 'vitest';
import {
    BoxGeometry, ConeGeometry, SphereGeometry, CylinderGeometry, OctahedronGeometry, DodecahedronGeometry, IcosahedronGeometry,
} from 'three';
import {
    FORMAS_RELEVO, MODELOS_PREDIO, formaDoObstaculo, agruparPorForma, encaixeDaParte, materialDaParte, relevoDaCena,
    COR_SEM_BRILHO, COR_PECA_PADRAO,
} from './relevo3D';
import { obstaculosDaCena, obstaculosAutomaticos, calcularArremesso } from './obstaculos';
import { descreverCenario } from './cenariosGerados';

const GEOMETRIAS = ['caixa', 'cone', 'piramide', 'esfera', 'cilindro', 'prisma', 'octaedro', 'dodecaedro', 'icosaedro'];
const FORMAS = Object.keys(FORMAS_RELEVO);
const ALTURAS = [0.15, 1, 8, 21.3];

describe('FORMAS_RELEVO - invariantes', () => {
    it.each(FORMAS)('%s: tem parte com topo 1 e partes válidas', (f) => {
        const partes = FORMAS_RELEVO[f];
        expect(partes.length).toBeGreaterThanOrEqual(1);
        expect(partes.some((p) => p.topo === 1)).toBe(true);
        partes.forEach((p) => {
            expect(GEOMETRIAS).toContain(p.geometria);
            expect(p.base).toBeGreaterThanOrEqual(0);
            expect(p.base).toBeLessThan(p.topo);
            expect(p.topo).toBeLessThanOrEqual(1);
            expect(p.largura).toBeGreaterThan(0);
            expect(p.largura).toBeLessThanOrEqual(1.02);
            if (p.largura > 1) expect(p.topo).toBeLessThan(1); // faixa de fachada nunca chega ao topo
            expect(typeof p.cor).toBe('string');
        });
    });
});

describe('encaixeDaParte - topo 3D == altura da regra 2D', () => {
    const cases = FORMAS.flatMap((f) => ALTURAS.map((h) => [f, h]));
    it.each(cases)('%s altura %s', (f, h) => {
        const bloco = { x: 3, y: 7, altura: h };
        let topo = -Infinity, fundo = Infinity;
        FORMAS_RELEVO[f].forEach((parte) => {
            const { posicao, escala, deitado } = encaixeDaParte(bloco, parte);
            expect(posicao[0]).toBe(3.5);
            expect(posicao[2]).toBe(7.5);
            const meia = deitado ? escala[0] / 2 : escala[1] / 2;
            topo = Math.max(topo, posicao[1] + meia);
            fundo = Math.min(fundo, posicao[1] - meia);
            expect(!!deitado).toBe(!!parte.deitado);
        });
        expect(topo).toBeCloseTo(h, 9);
        expect(fundo).toBeGreaterThanOrEqual(-1e-9);
    });
});

describe('geometrias unitárias do Relevo3D têm altura exata 1 (y de -0.5 a 0.5)', () => {
    const dodeca = (() => {
        const g = new DodecahedronGeometry(0.5);
        g.computeBoundingBox();
        g.scale(1, 1 / (g.boundingBox.max.y - g.boundingBox.min.y), 1);
        return g;
    })();
    const icosa = (() => {
        const g = new IcosahedronGeometry(0.5, 1);
        g.computeBoundingBox();
        g.scale(1, 1 / (g.boundingBox.max.y - g.boundingBox.min.y), 1);
        return g;
    })();
    const geos = {
        prisma: new CylinderGeometry(0.5, 0.5, 1, 6),
        icosaedro: icosa,
        caixa: new BoxGeometry(1, 1, 1),
        cone: new ConeGeometry(0.5, 1, 12),
        piramide: new ConeGeometry(Math.SQRT1_2, 1, 4),
        esfera: new SphereGeometry(0.5, 12, 10),
        cilindro: new CylinderGeometry(0.5, 0.5, 1, 12),
        octaedro: new OctahedronGeometry(0.5),
        dodecaedro: dodeca,
    };
    it.each(Object.keys(geos))('%s', (nome) => {
        const g = geos[nome];
        g.computeBoundingBox();
        expect(g.boundingBox.min.y).toBeCloseTo(-0.5, 6);
        expect(g.boundingBox.max.y).toBeCloseTo(0.5, 6);
    });
    it('dodecaedro cru NÃO tem altura 1 (motivo da normalização)', () => {
        const g = new DodecahedronGeometry(0.5);
        g.computeBoundingBox();
        expect(g.boundingBox.max.y).toBeLessThan(0.5);
    });
    it('todas as geometrias usadas pelas formas estão cobertas', () => {
        FORMAS.forEach((f) => FORMAS_RELEVO[f].forEach((p) => expect(geos[p.geometria]).toBeTruthy()));
    });
});

describe('formaDoObstaculo', () => {
    it.each(['casa', 'arvore', 'pinheiro', 'pedra', 'pico', 'cristal', 'estalagmite', 'cacto', 'tronco', 'poco', 'carro'])('objeto %s', (obj) => {
        expect(formaDoObstaculo({ objeto: obj, classe: 'duro' })).toBe(obj);
    });
    it('predio sem variante vira predio_0', () => {
        expect(formaDoObstaculo({ objeto: 'predio' })).toBe('predio_0');
    });
    it.each([[0, 'predio_0'], [1, 'predio_1'], [2, 'predio_2'], [3, 'predio_3'], [4, 'predio_0'], [7, 'predio_3']])('predio variante %s -> %s', (v, esperado) => {
        expect(formaDoObstaculo({ objeto: 'predio', classe: 'duro', variante: v })).toBe(esperado);
    });
    it.each([[-1], [1.5], ['x'], [undefined], [null], [NaN]])('predio variante inválida %s -> predio_0', (v) => {
        expect(formaDoObstaculo({ objeto: 'predio', variante: v })).toBe('predio_0');
    });
    it('predio com neve continua predio_N', () => {
        expect(formaDoObstaculo({ objeto: 'predio', neve: true, variante: 2 })).toBe('predio_2');
        expect(formaDoObstaculo({ objeto: 'predio', neve: true })).toBe('predio_0');
    });
    it('variantes de neve', () => {
        expect(formaDoObstaculo({ objeto: 'pico', neve: true, classe: 'duro' })).toBe('pico_neve');
        expect(formaDoObstaculo({ objeto: 'pinheiro', neve: true, classe: 'leve' })).toBe('pinheiro_neve');
        expect(formaDoObstaculo({ objeto: 'pedra', neve: true, classe: 'medio' })).toBe('pedra');
    });
    it('indestrutível sem objeto vira pico', () => {
        expect(formaDoObstaculo({ indestrutivel: true, classe: 'duro' })).toBe('pico');
        expect(formaDoObstaculo({ indestrutivel: true, classe: 'duro', neve: true })).toBe('pico_neve');
    });
    it('manuais por classe', () => {
        expect(formaDoObstaculo({ classe: 'leve' })).toBe('manual_leve');
        expect(formaDoObstaculo({ classe: 'medio' })).toBe('manual_medio');
        expect(formaDoObstaculo({ classe: 'duro' })).toBe('manual_duro');
    });
    it('desconhecidos', () => {
        expect(formaDoObstaculo({ classe: 'xyz' })).toBe('manual_medio');
        expect(formaDoObstaculo({})).toBe('manual_medio');
        expect(formaDoObstaculo(null)).toBe('manual_medio');
        expect(formaDoObstaculo(undefined)).toBe('manual_medio');
        expect(formaDoObstaculo({ objeto: 'zzz', classe: 'duro' })).toBe('manual_duro');
    });
});

describe('cenas geradas', () => {
    const BIOMAS = ['cidade', 'vila', 'floresta', 'montanhas_nevadas', 'caverna', 'deserto'];
    const mk = (bioma) => ({ fundo: { bioma, semente: 42, detalhe: 'elaborado' } });
    it.each(BIOMAS)('%s: formas válidas e altura == regra/escala', (bioma) => {
        const cena = mk(bioma);
        const blocos = relevoDaCena(cena, 30);
        const obs = obstaculosDaCena(cena);
        expect(blocos.length).toBeGreaterThan(0);
        blocos.forEach((b) => {
            expect(FORMAS_RELEVO[b.forma]).toBeTruthy();
            expect(b.altura).toBeCloseTo(obs.get(`${b.x}_${b.y}`).altura / 1.5, 9);
        });
    });
    it('cidade tem predios (predio_N) e usa mais de um modelo', () => {
        const formas = new Set(relevoDaCena(mk('cidade'), 30).map((b) => b.forma).filter((f) => /^predio_[0-3]$/.test(f)));
        expect(formas.size).toBeGreaterThan(1);
    });
    it.each([['vila', 'casa'], ['montanhas_nevadas', 'pico_neve']])('%s tem %s', (bioma, forma) => {
        expect(relevoDaCena(mk(bioma), 30).some((b) => b.forma === forma)).toBe(true);
    });
    it('topo 3D de cada bloco gerado == altura da regra', () => {
        BIOMAS.forEach((bioma) => relevoDaCena(mk(bioma), 30).forEach((b) => {
            const topo = Math.max(...FORMAS_RELEVO[b.forma].map((p) => {
                const e = encaixeDaParte(b, p);
                return e.posicao[1] + (e.deitado ? e.escala[0] : e.escala[1]) / 2;
            }));
            expect(topo).toBeCloseTo(b.altura, 9);
        }));
    });
});

describe('obstaculos: objeto/neve', () => {
    const cena = { fundo: { bioma: 'montanhas_nevadas', semente: 42, detalhe: 'elaborado' } };
    it('automáticos carregam objeto; neve só quando true', () => {
        const auto = obstaculosAutomaticos(cena);
        expect(auto.size).toBeGreaterThan(0);
        auto.forEach((o) => {
            expect(typeof o.objeto).toBe('string');
            if ('neve' in o) expect(o.neve).toBe(true);
        });
        expect([...auto.values()].some((o) => o.neve === true)).toBe(true);
    });
    it('marcas manuais não têm objeto', () => {
        const m = obstaculosDaCena({ obstaculos: { '1_1': { t: 'duro', h: 6 }, '2_2': { t: 'leve' } } });
        expect(m.size).toBe(2);
        m.forEach((o) => expect(o.objeto).toBeUndefined());
    });
    it('calcularArremesso idêntico com ou sem objeto/neve', () => {
        const com = obstaculosDaCena(cena);
        const sem = new Map([...com].map(([k, { objeto, neve, ...resto }]) => [k, resto]));
        const chaves = [...com.keys()].slice(0, 15).map((k) => k.split('_').map(Number));
        chaves.forEach(([x, y]) => {
            [false, true].forEach((quebrar) => {
                const args = { de: { x: Math.max(0, x - 3), y, z: 0 }, para: { x: x + 3, y, z: 0 }, escala: 1.5, quebrar };
                expect(calcularArremesso({ ...args, obstaculos: com })).toEqual(calcularArremesso({ ...args, obstaculos: sem }));
                const alto = { ...args, de: { ...args.de, z: 30 }, para: { ...args.para, z: 0 } };
                expect(calcularArremesso({ ...alto, obstaculos: com })).toEqual(calcularArremesso({ ...alto, obstaculos: sem }));
            });
        });
    });
});

describe('materialDaParte e agruparPorForma', () => {
    it('padrões', () => {
        expect(materialDaParte({})).toEqual({ cor: COR_PECA_PADRAO, brilho: COR_SEM_BRILHO, emissao: 0 });
        expect(materialDaParte(null)).toEqual({ cor: COR_PECA_PADRAO, brilho: COR_SEM_BRILHO, emissao: 0 });
        expect(materialDaParte({ cor: '#fff', brilho: '#0f0', emissao: 0.3 })).toEqual({ cor: '#fff', brilho: '#0f0', emissao: 0.3 });
        expect(materialDaParte({ cor: '#fff', emissao: -1 }).emissao).toBe(0);
        expect(materialDaParte({ cor: '#fff', emissao: 'x' }).emissao).toBe(0);
    });
    it('agruparPorForma ignora desconhecidos/null', () => {
        expect(agruparPorForma([null, { forma: 'nope' }, { forma: 'casa', x: 1 }])).toEqual({ casa: [{ forma: 'casa', x: 1 }] });
    });
});

describe('predio_N - modelos', () => {
    const NOMES = Array.from({ length: MODELOS_PREDIO }, (_, i) => `predio_${i}`);
    it('forma "predio" antiga removida', () => expect(FORMAS_RELEVO.predio).toBeUndefined());
    it.each(NOMES)('%s: coroa topo 1, todas as partes <= 1, coroa cabe na largura', (f) => {
        const partes = FORMAS_RELEVO[f];
        expect(partes.at(-1).topo).toBe(1);
        expect(partes.some((p) => p.topo === 1)).toBe(true);
        partes.forEach((p) => expect(p.topo).toBeLessThanOrEqual(1));
        partes.filter((p) => p.topo === 1).forEach((p) => expect(p.largura).toBeLessThanOrEqual(1));
    });
    const cases = NOMES.flatMap((f) => [0.5, 3, 12, 40].map((h) => [f, h]));
    it.each(cases)('%s altura %s: topo 3D == altura', (f, h) => {
        const bloco = { x: 1, y: 2, altura: h };
        const topo = Math.max(...FORMAS_RELEVO[f].map((p) => {
            const e = encaixeDaParte(bloco, p);
            return e.posicao[1] + (e.deitado ? e.escala[0] : e.escala[1]) / 2;
        }));
        expect(topo).toBeCloseTo(h, 9);
    });
});

describe('obstaculos: variante dos predios (cidade)', () => {
    const cena = { fundo: { bioma: 'cidade', semente: 42, detalhe: 'elaborado' } };
    const auto = obstaculosAutomaticos(cena);
    const predios = [...auto.entries()].filter(([, o]) => o.objeto === 'predio');
    it('há predios e variante só existe quando > 0', () => {
        expect(predios.length).toBeGreaterThan(0);
        predios.forEach(([, o]) => {
            if ('variante' in o) expect(o.variante).toBeGreaterThan(0);
            expect(o.variante).not.toBe(0);
        });
        expect(predios.some(([, o]) => o.variante > 0)).toBe(true);
    });
    it('variante dos registros vem de objetos predio da descrição', () => {
        const objs = descreverCenario(cena.fundo).objetos.filter((o) => o.tipo === 'predio');
        const variantes = new Set(objs.map((o) => o.variante || 0));
        predios.forEach(([, o]) => expect(variantes.has(o.variante || 0)).toBe(true));
        expect(variantes.size).toBeGreaterThan(1);
    });
    it('casa do centro de cada predio tem o registro (variante igual, salvo sobreposição por obstáculo mais alto)', () => {
        const objs = descreverCenario(cena.fundo).objetos.filter((o) => o.tipo === 'predio');
        let iguais = 0;
        objs.forEach((o) => {
            const r = auto.get(`${Math.floor(o.x)}_${Math.floor(o.y)}`);
            if (!r) return;
            if (r.objeto === 'predio' && (r.variante || 0) === (o.variante || 0)) iguais++;
        });
        expect(iguais).toBeGreaterThan(0);
    });
    it('consistência 2D/3D: forma == predio_(variante % 4)', () => {
        predios.forEach(([, o]) => expect(formaDoObstaculo(o)).toBe(`predio_${(o.variante || 0) % 4}`));
    });
});
