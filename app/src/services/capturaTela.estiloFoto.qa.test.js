import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const toJpeg = vi.hoisted(() => vi.fn());
vi.mock('html-to-image', () => ({ toJpeg }));

import { capturarTela, ID_ESTILO_FOTO } from './capturaTela';

const URL_OK = 'data:image/jpeg;base64,AAAAAAAAAAAAAAAAAAAAAAAA';
const todos = () => document.querySelectorAll(`#${ID_ESTILO_FOTO}`);

beforeEach(() => { toJpeg.mockReset(); document.head.innerHTML = ''; document.body.innerHTML = ''; });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); delete document.body; vi.unstubAllGlobals(); });

describe('estilo da foto - não duplica', () => {
    // Obs.: dois import() a frio no MESMO tick fazem o mock do Vitest entregar o módulo real a um deles; por isso aqui
    // as fotos se sobrepõem (a anterior ainda pendente), mas começam em ticks diferentes.
    it('fotos sobrepostas e repetidas deixam um único <style> no body', async () => {
        const soltar = [];
        const vistos = [];
        toJpeg.mockImplementation(() => { vistos.push(todos().length); return new Promise(res => soltar.push(res)); });
        const fotos = [];
        for (let i = 0; i < 5; i++) {
            fotos.push(capturarTela());
            await vi.waitFor(() => expect(soltar).toHaveLength(i + 1));
        }
        soltar.forEach(res => res(URL_OK));
        const rs = await Promise.all(fotos);
        expect(rs.map(r => r.imagens.length)).toEqual([1, 1, 1, 1, 1]);
        expect(vistos).toEqual([1, 1, 1, 1, 1]);
        expect(todos()).toHaveLength(1);
        expect(todos()[0].tagName).toBe('STYLE');
        expect(todos()[0].parentNode).toBe(document.body);
    });
});

describe('estilo da foto - alcance da regra', () => {
    it('elemento vivo com animação mantém o animation-name', async () => {
        const css = document.createElement('style');
        css.textContent = '.anima { animation-name: folhear; animation-duration: 1s; }';
        document.head.appendChild(css);
        const el = document.createElement('div'); el.className = 'anima';
        document.body.appendChild(el);
        toJpeg.mockResolvedValue(URL_OK);
        await capturarTela();
        expect(getComputedStyle(el).animationName).toBe('folhear');
        expect(el.matches('foreignObject *')).toBe(false);
        expect(el.getAttribute('style')).toBeNull();
    });
    it('elemento (e descendente) dentro de um foreignObject casa com o seletor', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        await capturarTela();
        // O jsdom não casa 'foreignObject' (camelCase) em documento HTML; em XHTML casa como no navegador.
        const x = new DOMParser().parseFromString('<html xmlns="http://www.w3.org/1999/xhtml"><body><svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div xmlns="http://www.w3.org/1999/xhtml" id="a"><span id="b"/></div></foreignObject></svg><p id="fora"/></body></html>', 'application/xhtml+xml');
        expect(x.getElementById('a').matches('foreignObject *')).toBe(true);
        expect(x.getElementById('b').matches('foreignObject *')).toBe(true);
        expect(x.getElementById('fora').matches('foreignObject *')).toBe(false);
        const texto = todos()[0].textContent;
        expect(texto).toContain('foreignObject *::before');
        expect(texto).toContain('foreignObject *::after');
        expect(texto).toMatch(/transition: none !important/);
    });
    it('o filtro passado ao toJpeg mantém o <style>', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        await capturarTela();
        expect(toJpeg.mock.calls[0][1].filter(todos()[0])).toBe(true);
    });
});

describe('estilo da foto - cópia real do html-to-image', () => {
    it('o <style> vai para dentro do foreignObject do SVG gerado', async () => {
        vi.stubGlobal('SVGImageElement', window.SVGImageElement || class {});
        const { toSvg } = await vi.importActual('html-to-image');
        let svg = '';
        toJpeg.mockImplementation(async (raiz, opc) => {
            svg = decodeURIComponent((await toSvg(raiz, opc)).split(',').slice(1).join(','));
            return URL_OK;
        });
        document.body.innerHTML = '<div class="fade-in">oi</div>';
        const r = await capturarTela();
        expect(r.erro).toBeUndefined();
        const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
        const copia = [...doc.getElementsByTagName('style')].find(s => s.textContent.includes('animation: none !important'));
        expect(copia).toBeDefined();
        expect(svg.indexOf('<foreignObject')).toBeLessThan(svg.indexOf('animation: none !important'));
    });
});

describe('estilo da foto - recriação, ausência de body e erros', () => {
    it('removido pelo app: a próxima foto recria', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        await capturarTela();
        const primeiro = todos()[0];
        primeiro.remove();
        await capturarTela();
        expect(todos()).toHaveLength(1);
        expect(todos()[0]).not.toBe(primeiro);
    });
    it('body trocado por inteiro (innerHTML): recria', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        await capturarTela();
        document.body.innerHTML = '<main></main>';
        await capturarTela();
        expect(todos()).toHaveLength(1);
    });
    it('sem document.body: não lança, não chama toJpeg e explica o erro', async () => {
        Object.defineProperty(document, 'body', { configurable: true, get: () => null });
        const r = await capturarTela();
        expect(r.imagens).toEqual([]);
        expect(r.erro).toMatch(/nada na tela/i);
        expect(toJpeg).not.toHaveBeenCalled();
    });
    it('toJpeg rejeita: { imagens: [], erro } e o estilo continua único', async () => {
        toJpeg.mockRejectedValue(new Error('falhou'));
        expect(await capturarTela()).toEqual({ imagens: [], erro: 'falhou' });
        expect(await capturarTela()).toEqual({ imagens: [], erro: 'falhou' });
        expect(todos()).toHaveLength(1);
    });
    it('prazo estourado: { imagens: [], erro }', async () => {
        vi.useFakeTimers();
        toJpeg.mockReturnValue(new Promise(() => {}));
        const p = capturarTela();
        await vi.advanceTimersByTimeAsync(12100);
        const r = await p;
        expect(r.imagens).toEqual([]);
        expect(r.erro).toMatch(/demorou demais/);
        expect(todos()).toHaveLength(1);
    });
    it('falha ao inserir o estilo vira erro, sem lançar', async () => {
        vi.spyOn(document.body, 'appendChild').mockImplementation(() => { throw new Error('dom travado'); });
        expect(await capturarTela()).toEqual({ imagens: [], erro: 'dom travado' });
    });
});
