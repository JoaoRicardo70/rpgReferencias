import React from 'react';
import { render, cleanup, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ baseCompute: vi.fn(), ev: [] }));
vi.mock('./Relevo3D', () => ({ default: () => null }));
vi.mock('./ControleDeCamera3D', () => ({ default: () => null }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({
    Canvas: ({ children, className, events }) => { h.ev.push(events); return <div data-testid="canvas" className={className}>{children}</div>; },
    events: (store) => ({ marca: store, compute: h.baseCompute }),
    useFrame: () => {}, useThree: () => ({}),
}));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div> }));

import Tabuleiro3D, { eventosComMira } from './Tabuleiro3D';

afterEach(() => {
    cleanup(); vi.restoreAllMocks(); h.baseCompute.mockClear(); h.ev.length = 0;
    Object.defineProperty(document, 'pointerLockElement', { value: null, configurable: true });
});
const travar = (el) => Object.defineProperty(document, 'pointerLockElement', { value: el, configurable: true });
const estado = (tela) => ({ gl: { domElement: tela }, pointer: { set: vi.fn() }, raycaster: { setFromCamera: vi.fn() }, camera: { id: 'cam' } });

describe('eventosComMira', () => {
    it('preserva o resto do events padrão e repassa o store', () => {
        const store = { s: 1 };
        expect(eventosComMira(store).marca).toBe(store);
    });
    it('mouse travado no canvas: ponteiro (0,0) e setFromCamera, sem a conta padrão', () => {
        const tela = document.createElement('canvas');
        travar(tela);
        const st = estado(tela);
        eventosComMira({}).compute({ clientX: 99 }, st);
        expect(st.pointer.set).toHaveBeenCalledWith(0, 0);
        expect(st.raycaster.setFromCamera).toHaveBeenCalledWith(st.pointer, st.camera);
        expect(h.baseCompute).not.toHaveBeenCalled();
    });
    it('solto: usa o compute padrão', () => {
        const tela = document.createElement('canvas');
        const st = estado(tela); const ev = { clientX: 5 };
        eventosComMira({}).compute(ev, st);
        expect(h.baseCompute).toHaveBeenCalledWith(ev, st);
        expect(st.raycaster.setFromCamera).not.toHaveBeenCalled();
    });
    it('travado em OUTRO elemento: usa o compute padrão', () => {
        travar(document.createElement('div'));
        const st = estado(document.createElement('canvas'));
        eventosComMira({}).compute({}, st);
        expect(h.baseCompute).toHaveBeenCalledTimes(1);
        expect(st.pointer.set).not.toHaveBeenCalled();
    });
    it('sem gl no estado não quebra', () => {
        const st = { pointer: { set: vi.fn() }, raycaster: { setFromCamera: vi.fn() }, camera: {} };
        expect(() => eventosComMira({}).compute({}, st)).not.toThrow();
        expect(h.baseCompute).toHaveBeenCalled();
    });
});

describe('Tabuleiro3D - mira', () => {
    const TOKENS = [{ nome: 'Alice', x: 1, y: 1, z: 0, cor: '#0f0' }, { nome: 'Bruno', x: 3, y: 3, z: 0, cor: '#f00' }];
    const montar = (props = {}) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        return render(<Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={TOKENS} focoNome="Alice" {...props} />);
    };
    it('passa eventosComMira ao Canvas', () => {
        montar();
        expect(h.ev[0]).toBe(eventosComMira);
    });
    it('alvoNome marca só o token mirado no rótulo', () => {
        const { container } = montar({ alvoNome: 'Bruno' });
        const rotulos = [...container.querySelectorAll('.token3d-rotulo')];
        expect(rotulos.find(r => r.textContent.includes('Bruno')).className).toContain('mirado');
        expect(rotulos.find(r => r.textContent.includes('Bruno')).textContent).toBe('🎯 Bruno');
        expect(rotulos.find(r => r.textContent.includes('Alice')).className).not.toContain('mirado');
    });
    it('sem alvoNome ninguém é mirado', () => {
        const { container } = montar();
        expect(container.querySelector('.token3d-rotulo.mirado')).toBeNull();
    });
    it('1ª pessoa com mouse travado mostra a mira e a dica de travado; solto some', () => {
        const { container } = montar();
        act(() => { screen.getByRole('button', { name: /1ª pessoa/ }).click(); });
        expect(container.querySelector('.camera3d-mira')).toBeNull();
        expect(container.querySelector('.camera3d-dica').textContent).toContain('clique no tabuleiro para olhar com o mouse');
        const alvo = container.querySelector('.tabuleiro3d') || container.firstChild;
        const tela = document.createElement('canvas'); alvo.appendChild(tela);
        travar(tela);
        act(() => { document.dispatchEvent(new Event('pointerlockchange')); });
        expect(container.querySelector('.camera3d-mira')).toBeTruthy();
        expect(container.querySelector('.camera3d-dica').textContent).toContain('Esc solta o mouse');
        travar(null);
        act(() => { document.dispatchEvent(new Event('pointerlockchange')); });
        expect(container.querySelector('.camera3d-mira')).toBeNull();
    });
    it('fora da 1ª pessoa não há mira mesmo com mouse travado', () => {
        const { container } = montar();
        const tela = document.createElement('canvas'); container.firstChild.appendChild(tela);
        travar(tela);
        act(() => { document.dispatchEvent(new Event('pointerlockchange')); });
        expect(container.querySelector('.camera3d-mira')).toBeNull();
    });
});
