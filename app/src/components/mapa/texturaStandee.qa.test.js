import { renderHook, act, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { desenharPlaca, desenharRetrato, criarTexturasDoStandee, useTexturasDoStandee } from './texturaStandee';
import { PX_LARGURA_PLACA, PX_ALTURA_PLACA, PX_RETRATO, COR_FUNDO_PLACA, COR_LETRA } from '../../core/standee3D';

// Contexto 2D falso: grava cada chamada (metodos) e as atribuicoes de propriedades em ordem.
function ctxFalso({ falhaAoDesenharImagem = false } = {}) {
    const chamadas = [];
    const props = {};
    const ctx = new Proxy({}, {
        get(_, nome) {
            if (nome === '__chamadas') return chamadas;
            if (nome === '__props') return props;
            if (nome in props) return props[nome];
            return (...args) => {
                if (nome === 'drawImage' && falhaAoDesenharImagem) throw new Error('canvas tainted');
                chamadas.push([nome, ...args]);
            };
        },
        set(_, nome, valor) { props[nome] = valor; chamadas.push(['set:' + nome, valor]); return true; },
    });
    return ctx;
}
const nomes = (ctx) => ctx.__chamadas.map(c => c[0]);
const imagemFalsa = (w = 400, h = 800) => ({ naturalWidth: w, naturalHeight: h });

describe('desenharPlaca', () => {
    it('sem imagem: pinta a cor, escurece, desenha a letra centralizada e a borda', () => {
        const ctx = ctxFalso();
        desenharPlaca(ctx, null, '#ff00ff', 'A');
        expect(ctx.__chamadas[0]).toEqual(['clearRect', 0, 0, PX_LARGURA_PLACA, PX_ALTURA_PLACA]);
        expect(nomes(ctx)).toContain('clip');
        expect(nomes(ctx)).not.toContain('drawImage');
        const letra = ctx.__chamadas.find(c => c[0] === 'fillText');
        expect(letra).toEqual(['fillText', 'A', PX_LARGURA_PLACA / 2, PX_ALTURA_PLACA / 2]);
        expect(ctx.__chamadas.filter(c => c[0] === 'set:fillStyle').map(c => c[1])).toEqual(['#ff00ff', COR_FUNDO_PLACA, COR_LETRA]);
        expect(ctx.__props.strokeStyle).toBe('#ff00ff');
        expect(ctx.__props.globalAlpha).toBe(1);
        expect(nomes(ctx)[nomes(ctx).length - 1]).toBe('stroke');
        // save/restore equilibrados
        expect(nomes(ctx).filter(n => n === 'save').length).toBe(nomes(ctx).filter(n => n === 'restore').length);
    });
    it('com imagem: desenha recortando para cobrir e NAO desenha a letra', () => {
        const ctx = ctxFalso();
        desenharPlaca(ctx, imagemFalsa(400, 800), '#0ff', 'A');
        const d = ctx.__chamadas.find(c => c[0] === 'drawImage');
        expect(d).toBeTruthy();
        const [, , sx, sy, sw, sh, dx, dy, dw, dh] = d;
        expect([dx, dy, dw, dh]).toEqual([0, 0, PX_LARGURA_PLACA, PX_ALTURA_PLACA]);
        expect(sx).toBe(0);
        expect(sw).toBe(400);
        expect(sw / sh).toBeCloseTo(PX_LARGURA_PLACA / PX_ALTURA_PLACA);
        expect(nomes(ctx)).not.toContain('fillText');
    });
    it('imagem sem naturalWidth usa width/height', () => {
        const ctx = ctxFalso();
        desenharPlaca(ctx, { width: 256, height: 352 }, '#0ff', 'A');
        expect(ctx.__chamadas.find(c => c[0] === 'drawImage').slice(2, 6)).toEqual([0, 0, 256, 352]);
    });
    it('imagem com tamanho 0 (nao carregada): nao chama drawImage nem lanca', () => {
        const ctx = ctxFalso();
        expect(() => desenharPlaca(ctx, { naturalWidth: 0, naturalHeight: 0 }, '#0ff', 'A')).not.toThrow();
        expect(nomes(ctx)).not.toContain('drawImage');
    });
});

describe('desenharRetrato', () => {
    it('recorta em circulo (arc + clip) e termina com a borda na cor', () => {
        const ctx = ctxFalso();
        desenharRetrato(ctx, null, '#0f0', 'Z');
        expect(ctx.__chamadas[0]).toEqual(['clearRect', 0, 0, PX_RETRATO, PX_RETRATO]);
        const arcos = ctx.__chamadas.filter(c => c[0] === 'arc');
        expect(arcos).toHaveLength(2);
        expect(arcos[0].slice(1, 4)).toEqual([PX_RETRATO / 2, PX_RETRATO / 2, PX_RETRATO / 2]);
        expect(arcos[1][3]).toBeLessThan(PX_RETRATO / 2); // arco da borda, para dentro
        expect(ctx.__chamadas.find(c => c[0] === 'fillText')[1]).toBe('Z');
        expect(ctx.__props.strokeStyle).toBe('#0f0');
        expect(nomes(ctx)[nomes(ctx).length - 1]).toBe('stroke');
    });
    it('com imagem desenha o retrato quadrado cobrindo 128x128', () => {
        const ctx = ctxFalso();
        desenharRetrato(ctx, imagemFalsa(300, 600), '#0f0', 'Z');
        const d = ctx.__chamadas.find(c => c[0] === 'drawImage');
        expect(d.slice(6)).toEqual([0, 0, PX_RETRATO, PX_RETRATO]);
        expect(d[4] / d[5]).toBeCloseTo(1);
    });
});

// Canvas falso no document.createElement
let ctxsCriados;
function falsearCanvas({ semContexto = false, falhaAoDesenharImagem = false } = {}) {
    const original = document.createElement.bind(document);
    ctxsCriados = [];
    return vi.spyOn(document, 'createElement').mockImplementation((tag, ...r) => {
        if (tag !== 'canvas') return original(tag, ...r);
        const ctx = ctxFalso({ falhaAoDesenharImagem });
        ctxsCriados.push(ctx);
        return { width: 0, height: 0, getContext: () => (semContexto ? null : ctx) };
    });
}

describe('criarTexturasDoStandee', () => {
    afterEach(() => vi.restoreAllMocks());

    it('jsdom sem canvas: devolve null', () => {
        expect(criarTexturasDoStandee(null, '#fff', 'A')).toBeNull();
    });
    it('getContext devolvendo null: null', () => {
        falsearCanvas({ semContexto: true });
        expect(criarTexturasDoStandee(imagemFalsa(), '#fff', 'A')).toBeNull();
    });
    it('getContext que lanca: null (sem propagar)', () => {
        const original = document.createElement.bind(document);
        vi.spyOn(document, 'createElement').mockImplementation((tag, ...r) => (tag === 'canvas' ? { getContext() { throw new Error('x'); } } : original(tag, ...r)));
        expect(criarTexturasDoStandee(null, '#fff', 'A')).toBeNull();
    });
    it('com contexto: devolve placa e retrato como CanvasTexture sRGB, com tamanhos certos', () => {
        const spy = falsearCanvas();
        const t = criarTexturasDoStandee(null, '#fff', 'A');
        expect(t.placa).toBeInstanceOf(THREE.CanvasTexture);
        expect(t.retrato).toBeInstanceOf(THREE.CanvasTexture);
        expect(t.placa.colorSpace).toBe(THREE.SRGBColorSpace);
        expect(t.placa.image.width).toBe(PX_LARGURA_PLACA);
        expect(t.placa.image.height).toBe(PX_ALTURA_PLACA);
        expect(t.retrato.image.width).toBe(PX_RETRATO);
        spy.mockRestore();
    });
    it('se desenhar a imagem lanca (canvas contaminado): cai para a letra', () => {
        falsearCanvas({ falhaAoDesenharImagem: true });
        const t = criarTexturasDoStandee(imagemFalsa(), '#fff', 'Q');
        expect(t).not.toBeNull();
        // a segunda rodada (letra) desenhou fillText com Q
        const letras = ctxsCriados.flatMap(c => c.__chamadas).filter(c => c[0] === 'fillText');
        expect(letras.length).toBe(2);
        expect(letras.every(c => c[1] === 'Q')).toBe(true);
    });
    it('falha ao desenhar sem imagem: null (sem recursao infinita)', () => {
        const original = document.createElement.bind(document);
        vi.spyOn(document, 'createElement').mockImplementation((tag, ...r) => (tag === 'canvas'
            ? { getContext: () => ({ clearRect() { throw new Error('boom'); } }) } : original(tag, ...r)));
        expect(criarTexturasDoStandee(null, '#fff', 'A')).toBeNull();
    });
});

describe('useTexturasDoStandee', () => {
    let imagens, dispose;
    class ImagemFalsa {
        constructor() { this.onload = null; this.onerror = null; this._src = ''; this.naturalWidth = 200; this.naturalHeight = 300; imagens.push(this); }
        set src(v) { this._src = v; }
        get src() { return this._src; }
    }
    const carregar = (i) => act(() => { i.onload && i.onload(); });
    const falhar = (i) => act(() => { i.onerror && i.onerror(); });

    beforeEach(() => {
        imagens = [];
        vi.stubGlobal('Image', ImagemFalsa);
        falsearCanvas();
        dispose = vi.spyOn(THREE.CanvasTexture.prototype, 'dispose');
    });
    afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

    const desenhouImagem = () => ctxsCriados.some(c => c.__chamadas.some(x => x[0] === 'drawImage'));
    const desenhouLetra = () => ctxsCriados.some(c => c.__chamadas.some(x => x[0] === 'fillText'));

    it('sem imagem: so a letra, nenhum Image criado', () => {
        const { result } = renderHook(() => useTexturasDoStandee('', '#0ff', 'A'));
        expect(result.current.placa).toBeInstanceOf(THREE.CanvasTexture);
        expect(imagens).toHaveLength(0);
        expect(desenhouLetra()).toBe(true);
        expect(desenhouImagem()).toBe(false);
    });
    it('com imagem: letra primeiro, depois trocada pela imagem ao carregar', () => {
        const { result } = renderHook(() => useTexturasDoStandee('https://x.com/a.png', '#0ff', 'A'));
        const letra = result.current;
        expect(letra).not.toBeNull();
        expect(desenhouImagem()).toBe(false);
        expect(imagens).toHaveLength(1);
        carregar(imagens[0]);
        expect(result.current).not.toBe(letra);
        expect(desenhouImagem()).toBe(true);
    });
    it('http(s): crossOrigin anonymous e src definido; data: nao recebe crossOrigin', () => {
        renderHook(() => useTexturasDoStandee('https://x.com/a.png', '#0ff', 'A'));
        expect(imagens[0].crossOrigin).toBe('anonymous');
        expect(imagens[0].src).toBe('https://x.com/a.png');
        renderHook(() => useTexturasDoStandee('data:image/png;base64,AAA', '#0ff', 'A'));
        expect(imagens[1].crossOrigin).toBeUndefined();
        expect(imagens[1].src).toBe('data:image/png;base64,AAA');
    });
    it('erro ao carregar: continua com a letra, sem lancar', () => {
        const { result } = renderHook(() => useTexturasDoStandee('https://x.com/quebrada.png', '#0ff', 'A'));
        const letra = result.current;
        falhar(imagens[0]);
        expect(result.current).toBe(letra);
        expect(desenhouImagem()).toBe(false);
    });
    it('as texturas substituidas sao descartadas; as atuais nao', () => {
        const { result } = renderHook(() => useTexturasDoStandee('https://x.com/a.png', '#0ff', 'A'));
        const letra = result.current;
        expect(dispose).not.toHaveBeenCalled();
        carregar(imagens[0]);
        const doDispose = dispose.mock.contexts;
        expect(doDispose).toContain(letra.placa);
        expect(doDispose).toContain(letra.retrato);
        expect(doDispose).not.toContain(result.current.placa);
    });
    it('desmontar descarta as texturas atuais', () => {
        const { result, unmount } = renderHook(() => useTexturasDoStandee('https://x.com/a.png', '#0ff', 'A'));
        carregar(imagens[0]);
        const atual = result.current;
        unmount();
        expect(dispose.mock.contexts).toContain(atual.placa);
        expect(dispose.mock.contexts).toContain(atual.retrato);
    });
    it('sem vazamento: toda textura criada e descartada ao desmontar', () => {
        const criadas = [];
        const orig = THREE.CanvasTexture;
        const { result, unmount, rerender } = renderHook(({ c }) => { const r = useTexturasDoStandee('https://x.com/a.png', c, 'A'); if (r && !criadas.includes(r)) criadas.push(r); return r; }, { initialProps: { c: '#111' } });
        carregar(imagens[0]);
        rerender({ c: '#222' });
        rerender({ c: '#333' });
        unmount();
        expect(orig).toBe(THREE.CanvasTexture);
        for (const par of criadas) {
            expect(dispose.mock.contexts).toContain(par.placa);
            expect(dispose.mock.contexts).toContain(par.retrato);
        }
        void result;
    });
    it('mudar so a cor depois da imagem carregada: nao cria outro Image e nao volta para a letra', () => {
        const { result, rerender } = renderHook(({ c }) => useTexturasDoStandee('https://x.com/a.png', c, 'A'), { initialProps: { c: '#111' } });
        carregar(imagens[0]);
        const letrasAntes = ctxsCriados.flatMap(c => c.__chamadas).filter(x => x[0] === 'fillText').length;
        const antes = result.current;
        rerender({ c: '#222' });
        expect(imagens).toHaveLength(1);
        expect(result.current).not.toBe(antes);
        const letrasDepois = ctxsCriados.flatMap(c => c.__chamadas).filter(x => x[0] === 'fillText').length;
        expect(letrasDepois).toBe(letrasAntes); // nenhuma placa de letra nova: redesenhou direto com a imagem
        const ultimoCtx = ctxsCriados[ctxsCriados.length - 1];
        expect(ctxsCriados.slice(-2).every(c => c.__chamadas.some(x => x[0] === 'drawImage'))).toBe(true);
        expect(ultimoCtx.__props.strokeStyle).toBe('#222');
    });
    it('trocar a URL: pede nova imagem (a letra volta ate carregar)', () => {
        const { rerender } = renderHook(({ u }) => useTexturasDoStandee(u, '#0ff', 'A'), { initialProps: { u: 'https://x.com/a.png' } });
        carregar(imagens[0]);
        rerender({ u: 'https://x.com/b.png' });
        expect(imagens).toHaveLength(2);
        expect(imagens[1].src).toBe('https://x.com/b.png');
    });
    it('cancelamento: onload de uma imagem antiga (URL trocada) e ignorado', () => {
        const { result, rerender } = renderHook(({ u }) => useTexturasDoStandee(u, '#0ff', 'A'), { initialProps: { u: 'https://x.com/a.png' } });
        const antigo = imagens[0];
        rerender({ u: 'https://x.com/b.png' });
        const antes = result.current;
        expect(antigo.onload).toBeNull(); // limpo no cleanup
        act(() => { antigo.onload && antigo.onload(); });
        expect(result.current).toBe(antes);
        expect(desenhouImagem()).toBe(false);
    });
    it('onload depois de desmontar nao cria texturas nem lanca', () => {
        const { unmount } = renderHook(() => useTexturasDoStandee('https://x.com/a.png', '#0ff', 'A'));
        const img = imagens[0];
        const criadosAntes = ctxsCriados.length;
        unmount();
        expect(() => act(() => { img.onload && img.onload(); })).not.toThrow();
        expect(ctxsCriados.length).toBe(criadosAntes);
    });
    it('sem canvas (jsdom puro): devolve null e nao quebra', () => {
        vi.restoreAllMocks();
        const { result } = renderHook(() => useTexturasDoStandee('https://x.com/a.png', '#0ff', 'A'));
        expect(result.current).toBeNull();
    });
    it('sem global Image: so a letra', () => {
        vi.stubGlobal('Image', undefined);
        const { result } = renderHook(() => useTexturasDoStandee('https://x.com/a.png', '#0ff', 'A'));
        expect(result.current).not.toBeNull();
        expect(imagens).toHaveLength(0);
    });
});
