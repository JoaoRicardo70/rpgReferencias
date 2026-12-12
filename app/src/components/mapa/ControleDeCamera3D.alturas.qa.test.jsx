import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ControleDeCamera3D from './ControleDeCamera3D';
import {
    CAMERA_LIVRE, CAMERA_SEGUIR, CAMERA_PRIMEIRA_PESSOA, FOLGA_DA_CAMERA, fracaoDeSeguir, alturaParaVerOAlvo, posicaoDosOlhos,
} from '../../core/camera3D';

const h = vi.hoisted(() => ({ three: {}, frame: null }));
vi.mock('@react-three/fiber', () => ({
    useThree: () => h.three,
    useFrame: (fn) => { h.frame = fn; },
}));

const vetor = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } });
function novaCena({ cam, alvo = [0, 0, 0] }) {
    const camera = {
        position: vetor(...cam),
        rotation: { order: 'XYZ', x: 0, y: 0, z: 0, set(x, y, z, o) { this.x = x; this.y = y; this.z = z; if (o) this.order = o; } },
        isPerspectiveCamera: true, fov: 50, updateProjectionMatrix: vi.fn(),
    };
    const controls = { target: vetor(...alvo), update: vi.fn() };
    h.three = { camera, controls, gl: { domElement: document.createElement('canvas') } };
    return { camera, controls };
}
const registro = (nome, pos) => ({ current: new Map([[nome, pos]]) });
const quadro = (delta = 0.016) => act(() => { h.frame({}, delta); });
const mapa = (o) => new Map(Object.entries(o));
const Comp = (props) => <ControleDeCamera3D focoNome="Alice" aoSairDaPrimeiraPessoa={() => {}} {...props} />;

beforeEach(() => { h.frame = null; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('ControleDeCamera3D - câmera de fora não fica dentro do relevo', () => {
    const alturas = mapa({ '3_4': 2 });
    it('livre: dentro de um prédio, sobe para relevo + folga e avisa os controles', () => {
        const { camera, controls } = novaCena({ cam: [3.5, 0.1, 4.5] });
        render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [3.5, 0, 4.5])} alturas={alturas} />);
        quadro();
        expect(camera.position.y).toBeCloseTo(2 + FOLGA_DA_CAMERA);
        expect(controls.update).toHaveBeenCalled();
    });
    it('livre: já acima do mínimo, não mexe', () => {
        const { camera, controls } = novaCena({ cam: [3.5, 5, 4.5] });
        render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [3.5, 0, 4.5])} alturas={alturas} />);
        quadro();
        expect(camera.position.y).toBe(5);
        expect(controls.update).not.toHaveBeenCalled();
    });
    it('livre: sem a prop alturas não faz nada (compatível)', () => {
        const { camera } = novaCena({ cam: [3.5, 0.1, 4.5] });
        render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [3.5, 0, 4.5])} />);
        quadro();
        expect(camera.position.y).toBe(0.1);
    });
    it('livre: alturas vazio -> só a folga do chão', () => {
        const { camera } = novaCena({ cam: [3.5, 0.1, 4.5] });
        render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [3.5, 0, 4.5])} alturas={new Map()} />);
        quadro();
        expect(camera.position.y).toBeCloseTo(FOLGA_DA_CAMERA);
    });
    it('livre: sem controls não quebra', () => {
        const { camera } = novaCena({ cam: [3.5, 0.1, 4.5] });
        h.three = { camera, gl: h.three.gl };
        render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', null)} alturas={alturas} />);
        expect(() => quadro()).not.toThrow();
        expect(camera.position.y).toBeCloseTo(2 + FOLGA_DA_CAMERA);
    });
    it('seguir: também sobe para fora do prédio', () => {
        const { camera } = novaCena({ cam: [3.5, 0.1, 4.5], alvo: [3.5, 0, 4.5] });
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [3.5, 0, 4.5])} alturas={alturas} />);
        quadro();
        expect(camera.position.y).toBeGreaterThanOrEqual(2 + FOLGA_DA_CAMERA - 1e-6);
    });
    it('primeira pessoa: NÃO levanta a câmera (ela fica nos olhos)', () => {
        const { camera } = novaCena({ cam: [3.5, 0.1, 4.5] });
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [3.5, 0, 4.5])} alturas={alturas} />);
        quadro();
        expect(camera.position.y).toBeCloseTo(posicaoDosOlhos([3.5, 0, 4.5])[1]);
        expect(camera.position.y).toBeLessThan(2 + FOLGA_DA_CAMERA);
    });
});

describe('ControleDeCamera3D - seguindo, sobe para ver o personagem por cima do prédio', () => {
    const alvo = [0.5, 0, 0.5];
    const alturas = mapa({ '0_5': 2 });
    it('com prédio no meio, a câmera sobe um pouco por quadro (suave, sem teleportar)', () => {
        const { camera } = novaCena({ cam: [0.5, 3, 10.5], alvo });
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', alvo)} alturas={alturas} />);
        const precisa = alturaParaVerOAlvo(alturas, [0.5, 3, 10.5], alvo);
        expect(precisa).toBeGreaterThan(3);
        quadro(0.016);
        const esperado = 3 + (precisa - 3) * fracaoDeSeguir(0.016, 4);
        expect(camera.position.y).toBeCloseTo(esperado, 6);
        expect(camera.position.y).toBeLessThan(precisa);
    });
    it('quadros seguidos aproximam a altura necessária, nunca descendo', () => {
        const { camera } = novaCena({ cam: [0.5, 3, 10.5], alvo });
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', alvo)} alturas={alturas} />);
        let anterior = camera.position.y;
        for (let i = 0; i < 60; i++) {
            quadro(0.05);
            expect(camera.position.y).toBeGreaterThanOrEqual(anterior - 1e-9);
            anterior = camera.position.y;
        }
        expect(anterior).toBeGreaterThan(5);
    });
    it('sem prédio no meio, não sobe', () => {
        const { camera } = novaCena({ cam: [0.5, 3, 10.5], alvo });
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', alvo)} alturas={mapa({ '9_9': 5 })} />);
        quadro();
        expect(camera.position.y).toBe(3);
    });
    it('sem a prop alturas, não sobe (como antes)', () => {
        const { camera } = novaCena({ cam: [0.5, 3, 10.5], alvo });
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', alvo)} />);
        quadro();
        expect(camera.position.y).toBe(3);
    });
    it('no modo livre o prédio no meio não faz a câmera subir', () => {
        const { camera } = novaCena({ cam: [0.5, 3, 10.5], alvo });
        render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', alvo)} alturas={alturas} />);
        quadro();
        expect(camera.position.y).toBe(3);
    });
    it('câmera já acima do necessário: não desce', () => {
        const { camera } = novaCena({ cam: [0.5, 13, 10.5], alvo });
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', alvo)} alturas={alturas} />);
        quadro();
        expect(camera.position.y).toBe(13);
    });
});
