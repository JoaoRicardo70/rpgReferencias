import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ControleDeCamera3D from './ControleDeCamera3D';
import { CAMERA_PRIMEIRA_PESSOA, CAMERA_SEGUIR, SENSIBILIDADE_DO_OLHAR, EVENTO_TRAVA_RECUSADA } from '../../core/camera3D';

const h = vi.hoisted(() => ({ three: {}, frame: null }));
vi.mock('@react-three/fiber', () => ({ useThree: () => h.three, useFrame: (fn) => { h.frame = fn; } }));

const vetor = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } });
function novaCena() {
    const camera = {
        position: vetor(20, 15, 20),
        rotation: { order: 'XYZ', x: 0, y: 0, z: 0, set(x, y, z, o) { this.x = x; this.y = y; this.z = z; if (o) this.order = o; } },
        isPerspectiveCamera: true, fov: 50, updateProjectionMatrix: vi.fn(),
    };
    const controls = { target: vetor(5, 0, 5), update: vi.fn() };
    const gl = { domElement: document.createElement('canvas') };
    gl.domElement.requestPointerLock = vi.fn();
    const pai = document.createElement('div'); pai.appendChild(gl.domElement); document.body.appendChild(pai);
    h.three = { camera, controls, gl };
    return { camera, gl, pai };
}
const registro = () => ({ current: new Map([['Alice', [10, 0, 10]]]) });
const quadro = () => act(() => { h.frame({}, 0.016); });
const evt = (tipo, alvo, props = {}) => {
    const ev = new Event(tipo, { bubbles: true, cancelable: true });
    Object.assign(ev, props);
    act(() => { alvo.dispatchEvent(ev); });
    return ev;
};
const travar = (el) => Object.defineProperty(document, 'pointerLockElement', { value: el, configurable: true });
const mudou = () => act(() => { document.dispatchEvent(new Event('pointerlockchange')); });
const esc = () => { const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); act(() => { window.dispatchEvent(ev); }); };
const Comp = (p) => <ControleDeCamera3D focoNome="Alice" posicoes={registro()} aoSairDaPrimeiraPessoa={() => {}} modo={CAMERA_PRIMEIRA_PESSOA} {...p} />;
const apertar = (tela, button = 0) => evt('pointerdown', tela, { clientX: 0, clientY: 0, button, buttons: 1 });

beforeEach(() => { h.frame = null; travar(null); });
afterEach(() => { cleanup(); travar(null); document.body.innerHTML = ''; vi.useRealTimers(); vi.restoreAllMocks(); });

describe('ControleDeCamera3D - trava do mouse', () => {
    it('botão esquerdo pede a trava; outro botão não', () => {
        const { gl } = novaCena();
        render(<Comp />);
        apertar(gl.domElement, 2);
        expect(gl.domElement.requestPointerLock).not.toHaveBeenCalled();
        apertar(gl.domElement, 0);
        expect(gl.domElement.requestPointerLock).toHaveBeenCalledTimes(1);
    });
    it('fora da primeira pessoa nunca pede a trava', () => {
        const { gl } = novaCena();
        render(<Comp modo={CAMERA_SEGUIR} />);
        apertar(gl.domElement);
        expect(gl.domElement.requestPointerLock).not.toHaveBeenCalled();
    });
    it('travado, movementX/Y giram a câmera (mousemove)', () => {
        const { gl, camera } = novaCena();
        render(<Comp />);
        quadro();
        const giro0 = camera.rotation.y; const incl0 = camera.rotation.x;
        travar(gl.domElement); mudou();
        evt('mousemove', document, { movementX: 40, movementY: 0 });
        quadro();
        expect(camera.rotation.y).toBeCloseTo(giro0 - 40 * SENSIBILIDADE_DO_OLHAR, 5);
        expect(camera.rotation.x).toBeCloseTo(incl0, 5);
        evt('mousemove', document, { movementX: 0, movementY: 30 });
        quadro();
        expect(camera.rotation.x).toBeLessThan(incl0);
    });
    it('solto, mousemove com movementX não gira', () => {
        const { camera } = novaCena();
        render(<Comp />);
        quadro();
        const antes = camera.rotation.y;
        evt('mousemove', document, { movementX: 80, movementY: 80 });
        quadro();
        expect(camera.rotation.y).toBe(antes);
    });
    it('travado em outro elemento, mousemove não gira', () => {
        const { camera } = novaCena();
        render(<Comp />);
        quadro();
        const antes = camera.rotation.y;
        travar(document.createElement('div')); mudou();
        evt('mousemove', document, { movementX: 80, movementY: 0 });
        quadro();
        expect(camera.rotation.y).toBe(antes);
    });
    it('movementX/Y ausentes não geram NaN', () => {
        const { gl, camera } = novaCena();
        render(<Comp />);
        travar(gl.domElement); mudou();
        evt('mousemove', document, {});
        quadro();
        expect(Number.isNaN(camera.rotation.y)).toBe(false);
        expect(Number.isNaN(camera.rotation.x)).toBe(false);
    });
    it('o clique que trava é engolido (não chega à cena)', () => {
        const { gl, pai } = novaCena();
        render(<Comp />);
        const naCena = vi.fn();
        pai.addEventListener('click', naCena);
        apertar(gl.domElement);
        evt('click', gl.domElement, {});
        expect(naCena).not.toHaveBeenCalled();
    });
    it('sem pedido em andamento, clique normal passa', () => {
        const { gl, pai } = novaCena();
        render(<Comp />);
        const naCena = vi.fn();
        pai.addEventListener('click', naCena);
        evt('click', gl.domElement, {});
        expect(naCena).toHaveBeenCalledTimes(1);
    });
    it('se o click não vem, a escuta sai 50ms após o pointerup', () => {
        vi.useFakeTimers();
        const { gl, pai } = novaCena();
        render(<Comp />);
        const naCena = vi.fn();
        pai.addEventListener('click', naCena);
        apertar(gl.domElement);
        evt('pointerup', window, {});
        act(() => { vi.advanceTimersByTime(60); });
        evt('click', gl.domElement, {});
        expect(naCena).toHaveBeenCalledTimes(1);
    });
    it('Esc com o mouse travado é ignorado', () => {
        const { gl } = novaCena();
        const sair = vi.fn();
        render(<Comp aoSairDaPrimeiraPessoa={sair} />);
        travar(gl.domElement); mudou();
        esc();
        expect(sair).not.toHaveBeenCalled();
    });
    it('Esc logo após o NOSSO soltar (<300ms) é ignorado; depois de 300ms sai', () => {
        vi.useFakeTimers();
        const { gl } = novaCena();
        const sair = vi.fn();
        render(<Comp aoSairDaPrimeiraPessoa={sair} />);
        travar(gl.domElement); mudou();
        travar(null); mudou();
        esc();
        expect(sair).not.toHaveBeenCalled();
        act(() => { vi.advanceTimersByTime(350); });
        esc();
        expect(sair).toHaveBeenCalledTimes(1);
    });
    it('soltar de uma trava que não era nossa não bloqueia o Esc', () => {
        const { } = novaCena();
        const sair = vi.fn();
        render(<Comp aoSairDaPrimeiraPessoa={sair} />);
        travar(document.createElement('div')); mudou();
        travar(null); mudou();
        esc();
        expect(sair).toHaveBeenCalledTimes(1);
    });
    it('3 recusas seguidas (pointerlockerror) desistem: só arrasta', () => {
        const { gl } = novaCena();
        render(<Comp />);
        for (let i = 0; i < 3; i++) {
            apertar(gl.domElement);
            act(() => { document.dispatchEvent(new Event('pointerlockerror')); });
            evt('pointerup', window, {});
        }
        expect(gl.domElement.requestPointerLock).toHaveBeenCalledTimes(3);
        apertar(gl.domElement);
        expect(gl.domElement.requestPointerLock).toHaveBeenCalledTimes(3);
    });
    it('2 recusas não desistem; trava bem-sucedida zera a contagem', () => {
        const { gl } = novaCena();
        render(<Comp />);
        const recusar = () => { apertar(gl.domElement); act(() => { document.dispatchEvent(new Event('pointerlockerror')); }); };
        recusar(); recusar();
        apertar(gl.domElement); travar(gl.domElement); mudou(); travar(null); mudou();
        recusar(); recusar();
        apertar(gl.domElement);
        expect(gl.domElement.requestPointerLock).toHaveBeenCalledTimes(6);
    });
    it('promessa rejeitada de requestPointerLock conta como recusa', async () => {
        const { gl } = novaCena();
        gl.domElement.requestPointerLock = vi.fn(() => Promise.reject(new Error('no')));
        render(<Comp />);
        for (let i = 0; i < 3; i++) { apertar(gl.domElement); await act(async () => { await Promise.resolve(); await Promise.resolve(); }); }
        apertar(gl.domElement);
        expect(gl.domElement.requestPointerLock).toHaveBeenCalledTimes(3);
    });
    it('pointerlockerror sem pedido nosso é ignorado', () => {
        const { gl } = novaCena();
        render(<Comp />);
        for (let i = 0; i < 5; i++) act(() => { document.dispatchEvent(new Event('pointerlockerror')); });
        apertar(gl.domElement);
        expect(gl.domElement.requestPointerLock).toHaveBeenCalledTimes(1);
    });
    it('exceção síncrona em requestPointerLock desiste de vez e não quebra', () => {
        const { gl } = novaCena();
        gl.domElement.requestPointerLock = vi.fn(() => { throw new Error('boom'); });
        render(<Comp />);
        expect(() => apertar(gl.domElement)).not.toThrow();
        apertar(gl.domElement);
        expect(gl.domElement.requestPointerLock).toHaveBeenCalledTimes(1);
    });
    it('navegador sem requestPointerLock: só arrastar funciona', () => {
        const { gl, camera } = novaCena();
        delete gl.domElement.requestPointerLock;
        render(<Comp />);
        quadro();
        const antes = camera.rotation.y;
        apertar(gl.domElement);
        evt('pointermove', window, { clientX: 50, clientY: 0, buttons: 1 });
        quadro();
        expect(camera.rotation.y).not.toBe(antes);
    });
    it('arrastar (travado) não gira por pointermove; pointerdown travado é ignorado', () => {
        const { gl, camera } = novaCena();
        render(<Comp />);
        quadro();
        travar(gl.domElement); mudou();
        const antes = camera.rotation.y;
        apertar(gl.domElement);
        expect(gl.domElement.requestPointerLock).not.toHaveBeenCalled();
        evt('pointermove', window, { clientX: 90, clientY: 0, buttons: 1 });
        quadro();
        expect(camera.rotation.y).toBe(antes);
    });
    it('desmontar travado chama exitPointerLock e remove os ouvintes do document', () => {
        const { gl } = novaCena();
        document.exitPointerLock = vi.fn();
        const { unmount } = render(<Comp />);
        travar(gl.domElement); mudou();
        unmount();
        expect(document.exitPointerLock).toHaveBeenCalledTimes(1);
        const girou = vi.fn();
        expect(() => evt('mousemove', document, { movementX: 5, movementY: 5 })).not.toThrow();
        delete document.exitPointerLock;
        expect(girou).not.toHaveBeenCalled();
    });
    it('desmontar solto não chama exitPointerLock', () => {
        novaCena();
        document.exitPointerLock = vi.fn();
        const { unmount } = render(<Comp />);
        unmount();
        expect(document.exitPointerLock).not.toHaveBeenCalled();
        delete document.exitPointerLock;
    });
    it('sair da primeira pessoa travado devolve o mouse', () => {
        const { gl } = novaCena();
        document.exitPointerLock = vi.fn();
        const { rerender } = render(<Comp />);
        travar(gl.domElement); mudou();
        rerender(<Comp modo={CAMERA_SEGUIR} />);
        expect(document.exitPointerLock).toHaveBeenCalled();
        delete document.exitPointerLock;
    });
});

describe('ControleDeCamera3D - aviso de trava recusada (EVENTO_TRAVA_RECUSADA)', () => {
    const ouvir = () => { const f = vi.fn(); window.addEventListener(EVENTO_TRAVA_RECUSADA, f); return f; };
    const erro = () => act(() => { document.dispatchEvent(new Event('pointerlockerror')); });
    let f;
    afterEach(() => { if (f) window.removeEventListener(EVENTO_TRAVA_RECUSADA, f); f = null; });

    it('1 e 2 recusas não avisam; a 3ª avisa uma vez só', () => {
        const { gl } = novaCena();
        f = ouvir();
        render(<Comp />);
        apertar(gl.domElement); erro(); evt('pointerup', window, {});
        expect(f).not.toHaveBeenCalled();
        apertar(gl.domElement); erro(); evt('pointerup', window, {});
        expect(f).not.toHaveBeenCalled();
        apertar(gl.domElement); erro(); evt('pointerup', window, {});
        expect(f).toHaveBeenCalledTimes(1);
        // depois de desistir não pede mais, logo não repete o aviso
        apertar(gl.domElement); erro();
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('exceção síncrona avisa imediatamente, uma vez', () => {
        const { gl } = novaCena();
        gl.domElement.requestPointerLock = vi.fn(() => { throw new Error('boom'); });
        f = ouvir();
        render(<Comp />);
        apertar(gl.domElement);
        expect(f).toHaveBeenCalledTimes(1);
        apertar(gl.domElement);
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('promessa rejeitada três vezes avisa', async () => {
        const { gl } = novaCena();
        gl.domElement.requestPointerLock = vi.fn(() => Promise.reject(new Error('no')));
        f = ouvir();
        render(<Comp />);
        for (let i = 0; i < 3; i++) { apertar(gl.domElement); await act(async () => { await Promise.resolve(); await Promise.resolve(); }); }
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('trava bem-sucedida zera a contagem: 2+2 recusas não avisam', () => {
        const { gl } = novaCena();
        f = ouvir();
        render(<Comp />);
        const recusar = () => { apertar(gl.domElement); erro(); };
        recusar(); recusar();
        apertar(gl.domElement); travar(gl.domElement); mudou(); travar(null); mudou();
        recusar(); recusar();
        expect(f).not.toHaveBeenCalled();
    });
    it('pointerlockerror sem pedido nosso não avisa', () => {
        novaCena();
        f = ouvir();
        render(<Comp />);
        for (let i = 0; i < 5; i++) erro();
        expect(f).not.toHaveBeenCalled();
    });
    it('navegador sem requestPointerLock e fora da 1ª pessoa: sem aviso', () => {
        const { gl } = novaCena();
        f = ouvir();
        render(<Comp modo={CAMERA_SEGUIR} />);
        apertar(gl.domElement);
        expect(f).not.toHaveBeenCalled();
    });
});
