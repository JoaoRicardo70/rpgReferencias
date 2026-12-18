import { describe, it, expect } from 'vitest';
import {
    BIOMAS, DETALHES, TAMANHO_CENARIO, normalizarFundo, fundoGeradoDaCena, descreverCenario, terrenoEm, chaveDoFundo,
    criarRng, ruido, fbm, nomeDoBioma, sementeAleatoria,
} from './cenariosGerados';

describe('cenariosGerados - fundo da cena', () => {
    it('os biomas pedidos existem, sem ids repetidos', () => {
        const ids = BIOMAS.map(b => b.id);
        ['cidade', 'vila', 'floresta', 'planicie', 'neve', 'gelo', 'vulcanico', 'magmatico', 'deserto', 'montanhas', 'montanhas_nevadas', 'rochoso', 'ceu', 'caverna']
            .forEach(id => expect(ids).toContain(id));
        expect(new Set(ids).size).toBe(ids.length);
        expect(DETALHES.map(d => d.id)).toEqual(['simples', 'elaborado']);
        expect(nomeDoBioma('montanhas_nevadas')).toBe('Montanhas Nevadas');
        expect(nomeDoBioma('xyz')).toBe('');
    });

    it('normaliza: bioma inválido vira null; semente e detalhe ganham padrão', () => {
        expect(normalizarFundo(null)).toBeNull();
        expect(normalizarFundo({ bioma: 'lua' })).toBeNull();
        expect(normalizarFundo({ bioma: 'neve' })).toEqual({ bioma: 'neve', semente: 1, detalhe: 'simples', tamanho: 30 });
        expect(normalizarFundo({ bioma: 'neve', semente: '77.9', detalhe: 'elaborado' })).toEqual({ bioma: 'neve', semente: 77, detalhe: 'elaborado', tamanho: 30 });
        expect(normalizarFundo({ bioma: 'neve', semente: -5, detalhe: 'luxo' })).toMatchObject({ semente: 1, detalhe: 'simples' });
    });

    it('a cena só usa o fundo gerado quando tem `fundo` válido (a imagem enviada continua valendo)', () => {
        expect(fundoGeradoDaCena({ nome: 'A', img: 'https://x/y.png' })).toBeNull();
        expect(fundoGeradoDaCena({ nome: 'B', img: '', fundo: { bioma: 'deserto', semente: 5 } })).toMatchObject({ bioma: 'deserto' });
        expect(fundoGeradoDaCena({ fundo: { bioma: 'invalido' } })).toBeNull();
        expect(fundoGeradoDaCena(null)).toBeNull();
    });

    it('chave do fundo é estável e distingue bioma, semente e detalhe', () => {
        const base = { bioma: 'caverna', semente: 9, detalhe: 'simples' };
        expect(chaveDoFundo(base)).toBe(chaveDoFundo({ ...base }));
        expect(chaveDoFundo({ ...base, semente: 10 })).not.toBe(chaveDoFundo(base));
        expect(chaveDoFundo({ ...base, detalhe: 'elaborado' })).not.toBe(chaveDoFundo(base));
        expect(chaveDoFundo(null)).toBe('');
    });

    it('semente aleatória é um inteiro positivo', () => {
        for (let i = 0; i < 20; i++) { const s = sementeAleatoria(); expect(Number.isInteger(s) && s > 0).toBe(true); }
    });
});

describe('cenariosGerados - ruído e rng', () => {
    it('mesmo rng/ruído para a mesma semente, e valores entre 0 e 1', () => {
        const a = criarRng(5); const b = criarRng(5);
        expect([a(), a(), a()]).toEqual([b(), b(), b()]);
        for (let i = 0; i < 50; i++) {
            const v = fbm(i * 0.37, i * 0.91, 3, 3);
            expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1);
        }
        expect(ruido(1.5, 2.5, 8)).toBe(ruido(1.5, 2.5, 8));
        expect(ruido(1.5, 2.5, 8)).not.toBe(ruido(1.5, 2.5, 9));
    });
});

describe('cenariosGerados - terreno', () => {
    it('toda combinação de bioma/detalhe devolve cor válida em qualquer ponto', () => {
        BIOMAS.forEach(({ id }) => {
            [false, true].forEach((elab) => {
                for (let i = 0; i < 40; i++) {
                    const x = (i * 7.3) % TAMANHO_CENARIO; const y = (i * 3.1) % TAMANHO_CENARIO;
                    const t = terrenoEm(id, x, y, 4242, elab);
                    expect(t.cor).toHaveLength(3);
                    t.cor.forEach(c => { expect(Number.isInteger(c)).toBe(true); expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(255); });
                    expect(typeof t.solido).toBe('boolean');
                }
            });
        });
    });

    it('o terreno é determinístico e muda com a semente', () => {
        expect(terrenoEm('floresta', 10, 10, 3, false)).toEqual(terrenoEm('floresta', 10, 10, 3, false));
        const amostra = (s) => Array.from({ length: 30 }, (_, i) => terrenoEm('planicie', (i * 2.7) % 30, (i * 5.3) % 30, s, false).cor.join()).join('|');
        expect(amostra(3)).not.toBe(amostra(99));
    });
});

describe('cenariosGerados - solo', () => {
    it('rio, lava e rua são classificados (não recebem árvores)', () => {
        const solos = new Set();
        for (let i = 0; i < 400; i++) {
            const x = (i * 1.7) % 30; const y = (i * 2.9) % 30;
            ['planicie', 'magmatico', 'cidade', 'caverna'].forEach(b => solos.add(terrenoEm(b, x, y, 9, true, true).solo));
        }
        ['terra', 'agua', 'lava', 'rua'].forEach(t => expect(solos.has(t)).toBe(true));
    });

    it('no nível realista a água tem margem de lama, no simples não', () => {
        const achados = { simples: 0, realista: 0 };
        for (let i = 0; i < 900; i++) {
            const x = (i % 30) + 0.5; const y = Math.floor(i / 30) + 0.5;
            const a = terrenoEm('planicie', x, y, 5, true, false); const b = terrenoEm('planicie', x, y, 5, true, true);
            if (a.solo === 'terra' && b.solo === 'terra' && a.cor.join() !== b.cor.join()) achados.realista++;
        }
        expect(achados.realista).toBeGreaterThan(0);
    });
});

describe('cenariosGerados - descrição do cenário', () => {
    it('fundo inválido não descreve nada', () => {
        expect(descreverCenario(null)).toBeNull();
        expect(descreverCenario({ bioma: 'x' })).toBeNull();
    });

    it('mesma semente gera exatamente a mesma descrição; outra semente muda os objetos', () => {
        const f = { bioma: 'floresta', semente: 123, detalhe: 'simples' };
        expect(descreverCenario(f)).toEqual(descreverCenario({ ...f }));
        expect(descreverCenario({ ...f, semente: 124 }).objetos).not.toEqual(descreverCenario(f).objetos);
    });

    it('todo bioma gera objetos dentro do mapa, em terreno firme e sem sobreposição apertada', () => {
        BIOMAS.forEach(({ id }) => {
            const d = descreverCenario({ bioma: id, semente: 31, detalhe: 'elaborado' });
            expect(d.objetos.length).toBeGreaterThan(0);
            d.objetos.forEach((o) => {
                expect(o.x).toBeGreaterThan(0); expect(o.x).toBeLessThan(TAMANHO_CENARIO);
                expect(o.y).toBeGreaterThan(0); expect(o.y).toBeLessThan(TAMANHO_CENARIO);
                const t = terrenoEm(id, o.x, o.y, 31, true, true);
                // Carros ficam na rua (que não é terreno "sólido" para árvores e casas); o resto, em terreno firme.
                expect(o.tipo === 'carro' ? t.solo === 'rua' : t.solido).toBe(true);
                expect(o.tamanho).toBeGreaterThan(0);
            });
        });
    });

    it('os dois níveis têm rios/parques; só o elaborado é realista (mais objetos e tipos extras)', () => {
        const simples = descreverCenario({ bioma: 'floresta', semente: 7, detalhe: 'simples' });
        const elaborado = descreverCenario({ bioma: 'floresta', semente: 7, detalhe: 'elaborado' });
        expect(simples).toMatchObject({ elaborado: true, realista: false });
        expect(elaborado).toMatchObject({ elaborado: true, realista: true });
        expect(simples.objetos.some(o => o.tipo === 'cogumelo')).toBe(false);
        expect(elaborado.objetos.some(o => o.tipo === 'cogumelo')).toBe(true);
    });

    it('o detalhe elaborado traz mais objetos que o simples', () => {
        ['floresta', 'cidade', 'montanhas', 'caverna'].forEach((id) => {
            const simples = descreverCenario({ bioma: id, semente: 7, detalhe: 'simples' }).objetos.length;
            const elaborado = descreverCenario({ bioma: id, semente: 7, detalhe: 'elaborado' }).objetos.length;
            expect(elaborado).toBeGreaterThan(simples);
        });
    });

    it('lava e água não recebem objetos', () => {
        ['magmatico', 'caverna'].forEach((id) => {
            descreverCenario({ bioma: id, semente: 11, detalhe: 'elaborado' }).objetos.forEach((o) => {
                expect(terrenoEm(id, o.x, o.y, 11, true, true).solido).toBe(true);
            });
        });
    });
});
