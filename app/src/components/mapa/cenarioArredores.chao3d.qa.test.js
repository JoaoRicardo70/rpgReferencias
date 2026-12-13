import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const desenhar = vi.fn(() => true);
vi.mock('./cenarioCanvas', () => ({ desenharCenarioDescrito: (...a) => desenhar(...a) }));

import { canvasDoChao3D, canvasDeGranulado, LADO_DO_GRANULADO } from './cenarioArredores';
import { casasDoObjeto } from '../../core/obstaculos';
import { descreverCenario } from '../../core/cenariosGerados';

let semente = 100;
const novoFundo = (bioma = 'floresta') => ({ bioma, semente: ++semente, detalhe: 'elaborado' }); // semente nova => fura o cache
beforeEach(() => { desenhar.mockClear(); desenhar.mockImplementation(() => true); });
afterEach(() => vi.restoreAllMocks());

describe('canvasDoChao3D', () => {
    it('desenha o cenário sem os objetos 3D e sem vinheta', () => {
        const f = novoFundo('floresta');
        const canvas = canvasDoChao3D(f);
        expect(canvas).not.toBeNull();
        expect(desenhar).toHaveBeenCalledTimes(1);
        const [cv, d, opcoes] = desenhar.mock.calls[0];
        expect(cv).toBe(canvas);
        expect(opcoes).toEqual({ semVinheta: true });
        const completo = descreverCenario(f);
        expect(completo.objetos.some(o => casasDoObjeto(o))).toBe(true); // havia objetos 3D...
        expect(d.objetos.some(o => casasDoObjeto(o))).toBe(false); // ...e nenhum sobrou
        expect(d.objetos.length).toBeLessThan(completo.objetos.length);
        d.objetos.forEach(o => expect(completo.objetos).toContainEqual(o)); // só removeu
        expect(d.objetos.length).toBe(completo.objetos.filter(o => !casasDoObjeto(o)).length); // o que ficou é o que não é 3D
        expect({ ...d, objetos: null }).toEqual({ ...completo, objetos: null }); // resto da descrição igual
    });
    it('não altera a descrição original (o cache do 2D fica intacto)', () => {
        const f = novoFundo('cidade');
        const antes = descreverCenario(f).objetos.length;
        canvasDoChao3D(f);
        expect(descreverCenario(f).objetos.length).toBe(antes);
    });
    it('cache: segunda chamada devolve o mesmo canvas sem redesenhar', () => {
        const f = novoFundo('vila');
        const a = canvasDoChao3D(f);
        expect(canvasDoChao3D({ ...f })).toBe(a);
        expect(desenhar).toHaveBeenCalledTimes(1);
    });
    it('fundo inválido -> null sem desenhar', () => {
        expect(canvasDoChao3D(null)).toBeNull();
        expect(canvasDoChao3D({ bioma: 'lua', semente: 1 })).toBeNull();
        expect(canvasDoChao3D(undefined)).toBeNull();
        expect(desenhar).not.toHaveBeenCalled();
    });
    it('desenho que falha (false) ou lança -> null, e não fica em cache', () => {
        const f = novoFundo('neve');
        desenhar.mockImplementationOnce(() => false);
        expect(canvasDoChao3D(f)).toBeNull();
        desenhar.mockImplementationOnce(() => { throw new Error('sem contexto'); });
        expect(canvasDoChao3D(f)).toBeNull();
        expect(canvasDoChao3D(f)).not.toBeNull(); // volta a tentar e consegue
    });
    it('sem document (SSR) -> null', () => {
        const f = novoFundo('gelo');
        const doc = globalThis.document;
        vi.stubGlobal('document', undefined);
        try { expect(canvasDoChao3D(f)).toBeNull(); } finally { vi.stubGlobal('document', doc); }
    });
});

describe('canvasDeGranulado', () => {
    function ctxComImagem() {
        const dados = { img: null, colocado: null };
        const ctx = {
            createImageData: (w, h) => (dados.img = { data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
            putImageData: (img) => { dados.colocado = img; },
        };
        return { ctx, dados };
    }
    it('sem contexto 2D (jsdom) -> null, sem quebrar', () => {
        expect(canvasDeGranulado()).toBeNull();
    });
    it('com contexto: 128², cinza (r=g=b), opaco, com variação, fixo e em cache', () => {
        const { ctx, dados } = ctxComImagem();
        const real = document.createElement.bind(document);
        const c = real('canvas');
        c.getContext = () => ctx;
        vi.spyOn(document, 'createElement').mockImplementation((t) => (t === 'canvas' ? c : real(t)));
        const a = canvasDeGranulado();
        expect(a).toBe(c);
        expect(a.width).toBe(LADO_DO_GRANULADO); expect(a.height).toBe(LADO_DO_GRANULADO);
        expect(LADO_DO_GRANULADO).toBe(128);
        const px = dados.colocado.data;
        const valores = new Set();
        for (let i = 0; i < px.length; i += 4) {
            expect(px[i]).toBe(px[i + 1]); expect(px[i]).toBe(px[i + 2]); expect(px[i + 3]).toBe(255);
            expect(px[i]).toBeGreaterThanOrEqual(96); expect(px[i]).toBeLessThan(160);
            valores.add(px[i]);
        }
        expect(valores.size).toBeGreaterThan(20);
        expect(canvasDeGranulado()).toBe(a); // cache
    });
});
