import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const toJpeg = vi.hoisted(() => vi.fn());
vi.mock('html-to-image', () => ({ toJpeg }));

import { registrarCapturador3D, capturarTela } from './capturaTela';

const URL_OK = 'data:image/jpeg;base64,AAAAAAAAAAAAAAAAAAAAAAAA';
let limpar = [];
const reg = (fn) => { const off = registrarCapturador3D(fn); limpar.push(off); return off; };

beforeEach(() => { toJpeg.mockReset(); limpar = []; });
afterEach(() => { limpar.forEach(f => f()); vi.useRealTimers(); });

describe('capturarTela - página', () => {
    it('devolve a foto da tela do app e chama toJpeg com as opções esperadas', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        const r = await capturarTela();
        expect(r.erro).toBeUndefined();
        expect(r.imagens).toEqual([{ mimeType: 'image/jpeg', data: 'AAAAAAAAAAAAAAAAAAAAAAAA', rotulo: 'tela do app' }]);
        const [no, opc] = toJpeg.mock.calls[0];
        expect(no).toBe(document.body);
        expect(opc.skipFonts).toBe(true);
        expect(opc.pixelRatio).toBe(1);
        expect(opc.canvasWidth).toBeLessThanOrEqual(1280);
        expect(typeof opc.filter).toBe('function');
    });
    it('o filtro deixa a gaveta da Sexta-Feira fora da foto', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        await capturarTela();
        const { filter } = toJpeg.mock.calls[0][1];
        const g = document.createElement('div'); g.className = 'sexta-gaveta';
        const ok = document.createElement('div');
        expect(filter(g)).toBe(false);
        expect(filter(ok)).toBe(true);
        expect(filter(document.createTextNode('x'))).toBe(true);
    });
    it('nunca lança: erro do html-to-image vira { imagens: [], erro }', async () => {
        toJpeg.mockRejectedValue(new Error('canvas tainted'));
        const r = await capturarTela();
        expect(r).toEqual({ imagens: [], erro: 'canvas tainted' });
    });
    it('erro sem mensagem usa texto padrão', async () => {
        toJpeg.mockRejectedValue({});
        expect((await capturarTela()).erro).toMatch(/Não consegui/);
    });
    it('dataURL inválido (nada para fotografar) => erro explicando', async () => {
        toJpeg.mockResolvedValue('lixo');
        const r = await capturarTela();
        expect(r.imagens).toEqual([]);
        expect(r.erro).toMatch(/nada na tela/i);
    });
    it('estourar o prazo de 12 s vira erro (não trava)', async () => {
        vi.useFakeTimers();
        toJpeg.mockReturnValue(new Promise(() => {}));
        const p = capturarTela();
        await vi.advanceTimersByTimeAsync(12100);
        const r = await p;
        expect(r.imagens).toEqual([]);
        expect(r.erro).toMatch(/demorou demais/);
    });
});

describe('capturarTela - cena 3D', () => {
    it('inclui a foto da cena registrada, depois da página', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        reg(() => 'data:image/png;base64,BBBBBBBBBBBBBBBBBBBBBBBB');
        const r = await capturarTela();
        expect(r.imagens.map(i => i.rotulo)).toEqual(['tela do app', 'cena do Mapa 3D']);
        expect(r.imagens[1].mimeType).toBe('image/png');
    });
    it('só a cena 3D funciona mesmo se a página falhar (sem erro no resultado)', async () => {
        toJpeg.mockRejectedValue(new Error('x'));
        reg(() => 'data:image/png;base64,BBBBBBBBBBBBBBBBBBBBBBBB');
        const r = await capturarTela();
        expect(r.imagens).toHaveLength(1);
        expect(r.erro).toBeUndefined();
    });
    it('capturador que lança ou devolve lixo é ignorado', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        reg(() => { throw new Error('montando'); });
        reg(() => null);
        const r = await capturarTela();
        expect(r.imagens).toHaveLength(1);
    });
    it('no máximo uma foto 3D', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        reg(() => 'data:image/png;base64,BBBBBBBBBBBBBBBBBBBBBBBB');
        reg(() => 'data:image/png;base64,CCCCCCCCCCCCCCCCCCCCCCCC');
        expect((await capturarTela()).imagens).toHaveLength(2);
    });
    it('desregistrar remove o capturador; registrar não-função devolve no-op', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        const off = reg(() => 'data:image/png;base64,BBBBBBBBBBBBBBBBBBBBBBBB');
        off();
        expect((await capturarTela()).imagens).toHaveLength(1);
        const noop = registrarCapturador3D('x');
        expect(typeof noop).toBe('function');
        expect(() => noop()).not.toThrow();
    });
});
