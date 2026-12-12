import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ControleDeCamera3D from './ControleDeCamera3D';
import {
    CAMERA_LIVRE, CAMERA_SEGUIR, CAMERA_PRIMEIRA_PESSOA, ALTURA_DOS_OLHOS, SENSIBILIDADE_DO_OLHAR, INCLINACAO_MAXIMA,
    DISTANCIA_AO_FOCAR, ALTURA_AO_FOCAR, fracaoDeSeguir, giroAoEntrar,
} from '../../core/camera3D';

const h = vi.hoisted(() => ({ three: {}, frame: null }));
vi.mock('@react-three/fiber', () => ({
    useThree: () => h.three,
    useFrame: (fn) => { h.frame = fn; },
}));

const vetor = (x = 0, y = 0, z = 0) => ({ x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } });
function novaCena({ cam = [20, 15, 20], alvo = [5, 0, 5], perspectiva = true } = {}) {
    const camera = {
        position: vetor(...cam),
        rotation: { order: 'XYZ', x: 0, y: 0, z: 0, set(x, y, z, o) { this.x = x; this.y = y; this.z = z; if (o) this.order = o; } },
        isPerspectiveCamera: perspectiva, fov: 50, updateProjectionMatrix: vi.fn(),
    };
    const controls = { target: vetor(...alvo), update: vi.fn() };
    const gl = { domElement: document.createElement('canvas') };
    h.three = { camera, controls, gl };
    return { camera, controls, gl };
}
const registro = (nome, pos) => ({ current: new Map(pos ? [[nome, pos]] : []) });
const quadro = (delta = 0.016) => act(() => { h.frame({}, delta); });
const pointer = (tipo, alvo, props = {}) => {
    const ev = new Event(tipo, { bubbles: true, cancelable: true });
    Object.assign(ev, { clientX: 0, clientY: 0, buttons: 1 }, props);
    act(() => { alvo.dispatchEvent(ev); });
    return ev;
};
const tecla = (key, alvo = window, extra = {}) => {
    const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });
    act(() => { alvo.dispatchEvent(ev); });
    return ev;
};
const Comp = (props) => <ControleDeCamera3D focoNome="Alice" aoSairDaPrimeiraPessoa={() => {}} {...props} />;

beforeEach(() => { h.frame = null; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('ControleDeCamera3D - modo livre', () => {
    it('não mexe na câmera nem no alvo', () => {
        const { camera, controls } = novaCena();
        render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [10, 0, 10])} />);
        quadro();
        expect(camera.position).toMatchObject({ x: 20, y: 15, z: 20 });
        expect(controls.target).toMatchObject({ x: 5, y: 0, z: 5 });
        expect(controls.update).not.toHaveBeenCalled();
        expect(camera.fov).toBe(50);
    });
    it('renderiza null', () => {
        novaCena();
        const { container } = render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [1, 0, 1])} />);
        expect(container.innerHTML).toBe('');
    });
});

describe('ControleDeCamera3D - seguir', () => {
    it('move o alvo e a câmera pelo mesmo delta, em direção ao personagem', () => {
        const { camera, controls } = novaCena({ cam: [14, 9, 14] });
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [10, 2, 8])} />);
        const f = fracaoDeSeguir(0.016);
        quadro(0.016);
        const dx = (10 - 5) * f; const dy = (2 - 0) * f; const dz = (8 - 5) * f;
        expect(controls.target.x).toBeCloseTo(5 + dx); expect(controls.target.y).toBeCloseTo(dy); expect(controls.target.z).toBeCloseTo(5 + dz);
        expect(camera.position.x).toBeCloseTo(14 + dx); expect(camera.position.y).toBeCloseTo(9 + dy); expect(camera.position.z).toBeCloseTo(14 + dz);
        expect(controls.update).toHaveBeenCalled();
    });
    it('a distância câmera-alvo se mantém e converge ao personagem', () => {
        const { camera, controls } = novaCena({ cam: [12, 9, 12], alvo: [5, 0, 5] });
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [10, 0, 10])} />);
        const dist = () => Math.hypot(camera.position.x - controls.target.x, camera.position.y - controls.target.y, camera.position.z - controls.target.z);
        const antes = dist();
        for (let i = 0; i < 120; i++) quadro(0.05);
        expect(dist()).toBeCloseTo(antes, 6);
        expect(controls.target.x).toBeCloseTo(10, 2); expect(controls.target.z).toBeCloseTo(10, 2);
    });
    it('delta 0 não anda; delta enorme é limitado', () => {
        const { controls } = novaCena({ cam: [12, 6, 12] });
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [10, 0, 10])} />);
        quadro(0);
        expect(controls.target.x).toBe(5);
        quadro(50);
        expect(controls.target.x).toBeCloseTo(5 + 5 * fracaoDeSeguir(0.1));
    });
    it('sem o personagem no registro não faz nada', () => {
        const { camera, controls } = novaCena();
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', null)} />);
        quadro();
        expect(camera.position.x).toBe(20);
        expect(controls.target.x).toBe(5);
    });
    it('posicoes ausente/inválido não quebra', () => {
        novaCena();
        render(<Comp modo={CAMERA_SEGUIR} posicoes={undefined} />);
        expect(() => quadro()).not.toThrow();
        cleanup();
        render(<Comp modo={CAMERA_SEGUIR} posicoes={{ current: null }} />);
        expect(() => quadro()).not.toThrow();
    });
    it('começar a seguir de muito longe aproxima a câmera atrás do personagem', () => {
        const { camera, controls } = novaCena({ cam: [100, 80, 100], alvo: [5, 0, 5] });
        const { rerender } = render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [10, 0, 10])} />);
        rerender(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [10, 0, 10])} />);
        expect(Math.hypot(camera.position.x - 10, camera.position.z - 10)).toBeCloseTo(DISTANCIA_AO_FOCAR, 5);
        expect(camera.position.y).toBeCloseTo(ALTURA_AO_FOCAR, 5);
        expect(controls.target).toMatchObject({ x: 10, y: 0, z: 10 });
    });
    it('começar a seguir de perto não teleporta a câmera', () => {
        const { camera } = novaCena({ cam: [14, 6, 14], alvo: [5, 0, 5] });
        const { rerender } = render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [10, 0, 10])} />);
        rerender(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [10, 0, 10])} />);
        expect(camera.position).toMatchObject({ x: 14, y: 6, z: 14 });
    });
    it('sem controls não quebra', () => {
        novaCena();
        h.three.controls = undefined;
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [10, 0, 10])} />);
        expect(() => quadro()).not.toThrow();
    });
});

describe('ControleDeCamera3D - primeira pessoa', () => {
    it('posiciona a câmera na altura dos olhos e usa ordem YXZ', () => {
        const { camera } = novaCena();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 3, 8])} />);
        quadro();
        expect(camera.position).toMatchObject({ x: 10, z: 8 });
        expect(camera.position.y).toBeCloseTo(3 + ALTURA_DOS_OLHOS);
        expect(camera.rotation.order).toBe('YXZ');
    });
    it('ao entrar olha da câmera para o personagem, levemente para baixo', () => {
        const { camera } = novaCena({ cam: [20, 15, 20] });
        const { rerender } = render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [10, 0, 8])} />);
        rerender(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 8])} />);
        quadro();
        expect(camera.rotation.y).toBeCloseTo(giroAoEntrar([20, 15, 20], [10, 0, 8]));
        expect(camera.rotation.x).toBeLessThan(0);
    });
    it('FOV vai para 70 e é restaurado ao sair', () => {
        const { camera } = novaCena();
        const { rerender } = render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [10, 0, 10])} />);
        rerender(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} />);
        expect(camera.fov).toBe(70);
        expect(camera.updateProjectionMatrix).toHaveBeenCalled();
        rerender(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [10, 0, 10])} />);
        expect(camera.fov).toBe(50);
        expect(camera.rotation.order).toBe('XYZ');
    });
    it('desmontar em primeira pessoa devolve o FOV', () => {
        const { camera } = novaCena();
        const { rerender, unmount } = render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [10, 0, 10])} />);
        rerender(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} />);
        expect(camera.fov).toBe(70);
        unmount();
        expect(camera.fov).toBe(50);
    });
    it('câmera que não é perspectiva: não mexe no fov', () => {
        const { camera } = novaCena({ perspectiva: false });
        const { rerender } = render(<Comp modo={CAMERA_LIVRE} posicoes={registro('Alice', [10, 0, 10])} />);
        rerender(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} />);
        expect(camera.fov).toBe(50);
        expect(camera.updateProjectionMatrix).not.toHaveBeenCalled();
    });
    it('arrastar na tela (pointerdown + pointermove na janela) muda o olhar', () => {
        const { camera, gl } = novaCena();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} />);
        quadro();
        const giro0 = camera.rotation.y; const incl0 = camera.rotation.x;
        pointer('pointerdown', gl.domElement, { clientX: 100, clientY: 100 });
        pointer('pointermove', window, { clientX: 140, clientY: 90 });
        quadro();
        expect(camera.rotation.y).toBeCloseTo(giro0 - 40 * SENSIBILIDADE_DO_OLHAR);
        expect(camera.rotation.x).toBeCloseTo(incl0 + 10 * SENSIBILIDADE_DO_OLHAR);
    });
    it('mover sem apertar antes não gira', () => {
        const { camera } = novaCena();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} />);
        quadro();
        const giro0 = camera.rotation.y;
        pointer('pointermove', window, { clientX: 500, clientY: 500 });
        quadro();
        expect(camera.rotation.y).toBe(giro0);
    });
    it('pointerup e pointercancel param de girar', () => {
        const { camera, gl } = novaCena();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} />);
        quadro();
        ['pointerup', 'pointercancel'].forEach((fim) => {
            pointer('pointerdown', gl.domElement, { clientX: 0, clientY: 0 });
            pointer('pointermove', window, { clientX: 10, clientY: 0 });
            quadro();
            const g = camera.rotation.y;
            pointer(fim, window);
            pointer('pointermove', window, { clientX: 300, clientY: 0 });
            quadro();
            expect(camera.rotation.y).toBe(g);
        });
    });
    it('pointermove com buttons===0 (soltou fora da janela) para de girar', () => {
        const { camera, gl } = novaCena();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} />);
        quadro();
        pointer('pointerdown', gl.domElement, { clientX: 0, clientY: 0 });
        pointer('pointermove', window, { clientX: 20, clientY: 0, buttons: 1 });
        quadro();
        const g = camera.rotation.y;
        pointer('pointermove', window, { clientX: 60, clientY: 0, buttons: 0 });
        pointer('pointermove', window, { clientX: 200, clientY: 0, buttons: 1 }); // sem novo pointerdown: ignorado
        quadro();
        expect(camera.rotation.y).toBe(g);
    });
    it('inclinação é limitada ao máximo', () => {
        const { camera, gl } = novaCena();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} />);
        pointer('pointerdown', gl.domElement, { clientX: 0, clientY: 0 });
        pointer('pointermove', window, { clientX: 0, clientY: -100000 });
        quadro();
        expect(camera.rotation.x).toBeCloseTo(INCLINACAO_MAXIMA);
        pointer('pointermove', window, { clientX: 0, clientY: 100000 });
        quadro();
        expect(camera.rotation.x).toBeCloseTo(-INCLINACAO_MAXIMA);
    });
    it('fora da primeira pessoa, arrastar não registra nada (sem ouvintes)', () => {
        const add = vi.spyOn(window, 'addEventListener');
        const { gl } = novaCena();
        const addCanvas = vi.spyOn(gl.domElement, 'addEventListener');
        render(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [10, 0, 10])} />);
        expect(addCanvas).not.toHaveBeenCalled();
        expect(add.mock.calls.filter(c => ['pointermove', 'keydown'].includes(c[0]))).toHaveLength(0);
    });
});

describe('ControleDeCamera3D - Esc', () => {
    it('Esc chama aoSairDaPrimeiraPessoa', () => {
        novaCena();
        const sair = vi.fn();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={sair} />);
        tecla('Escape');
        expect(sair).toHaveBeenCalledTimes(1);
    });
    it('outras teclas não saem', () => {
        novaCena();
        const sair = vi.fn();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={sair} />);
        tecla('Enter'); tecla('a'); tecla('Esc');
        expect(sair).not.toHaveBeenCalled();
    });
    it.each(['input', 'textarea', 'select'])('Esc dentro de <%s> não sai', (tag) => {
        novaCena();
        const sair = vi.fn();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={sair} />);
        const el = document.createElement(tag);
        document.body.appendChild(el);
        tecla('Escape', el);
        el.remove();
        expect(sair).not.toHaveBeenCalled();
    });
    it('Esc em elemento contentEditable não sai', () => {
        novaCena();
        const sair = vi.fn();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={sair} />);
        const el = document.createElement('div');
        Object.defineProperty(el, 'isContentEditable', { value: true });
        document.body.appendChild(el);
        tecla('Escape', el);
        el.remove();
        expect(sair).not.toHaveBeenCalled();
    });
    it('Esc com defaultPrevented não sai; Esc em div comum sai', () => {
        novaCena();
        const sair = vi.fn();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={sair} />);
        const el = document.createElement('div');
        document.body.appendChild(el);
        const antes = (e) => e.preventDefault();
        window.addEventListener('keydown', antes, true); // roda antes do ouvinte do componente? (captura na window vem primeiro)
        tecla('Escape', el);
        window.removeEventListener('keydown', antes, true);
        expect(sair).not.toHaveBeenCalled();
        tecla('Escape', el);
        el.remove();
        expect(sair).toHaveBeenCalledTimes(1);
    });
    it('aoSairDaPrimeiraPessoa ausente não quebra', () => {
        novaCena();
        render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={undefined} />);
        expect(() => tecla('Escape')).not.toThrow();
    });
    it('usa sempre o callback mais recente', () => {
        novaCena();
        const a = vi.fn(); const b = vi.fn();
        const { rerender } = render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={a} />);
        rerender(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={b} />);
        tecla('Escape');
        expect(a).not.toHaveBeenCalled(); expect(b).toHaveBeenCalledTimes(1);
    });
});

describe('ControleDeCamera3D - sair da primeira pessoa', () => {
    it('posiciona a câmera atrás do personagem, olhando na direção em que ele olhava, e recentra o alvo', () => {
        const { camera, controls, gl } = novaCena({ cam: [20, 15, 20] });
        const pos = registro('Alice', [10, 0, 8]);
        const { rerender } = render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={pos} />);
        quadro();
        pointer('pointerdown', gl.domElement, { clientX: 0, clientY: 0 });
        pointer('pointermove', window, { clientX: 100, clientY: 0 });
        quadro();
        const giro = camera.rotation.y;
        rerender(<Comp modo={CAMERA_SEGUIR} posicoes={pos} />);
        expect(controls.target).toMatchObject({ x: 10, y: 0, z: 8 });
        expect(controls.update).toHaveBeenCalled();
        const dx = 10 - camera.position.x; const dz = 8 - camera.position.z;
        expect(Math.hypot(dx, dz)).toBeCloseTo(DISTANCIA_AO_FOCAR, 5);
        expect(camera.position.y).toBeCloseTo(ALTURA_AO_FOCAR, 5);
        // direção da câmera para o personagem = direção do olhar do giro
        expect(dx / DISTANCIA_AO_FOCAR).toBeCloseTo(-Math.sin(giro), 5);
        expect(dz / DISTANCIA_AO_FOCAR).toBeCloseTo(-Math.cos(giro), 5);
        expect(camera.rotation.order).toBe('XYZ');
    });
    it('usa a última posição conhecida se o token sumiu do registro', () => {
        const { camera, controls } = novaCena({ cam: [20, 15, 20] });
        const pos = registro('Alice', [10, 0, 8]);
        const { rerender } = render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={pos} />);
        quadro(); // grava a última posição
        pos.current.delete('Alice'); // o token desmontou
        rerender(<Comp modo={CAMERA_SEGUIR} posicoes={pos} />);
        expect(controls.target).toMatchObject({ x: 10, y: 0, z: 8 });
        expect(Math.hypot(camera.position.x - 10, camera.position.z - 8)).toBeCloseTo(DISTANCIA_AO_FOCAR, 5);
        expect(camera.fov).toBe(50);
    });
    it('sem nenhuma posição conhecida: só restaura fov/ordem, sem NaN', () => {
        const { camera } = novaCena({ cam: [20, 15, 20] });
        const pos = registro('Alice', null);
        const { rerender } = render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={pos} />);
        rerender(<Comp modo={CAMERA_LIVRE} posicoes={pos} />);
        expect(camera.position).toMatchObject({ x: 20, y: 15, z: 20 });
        expect(camera.rotation.order).toBe('XYZ');
        expect(camera.fov).toBe(50);
    });
    it('trocar o personagem em foco descarta a última posição do anterior', () => {
        const { controls } = novaCena({ cam: [20, 15, 20] });
        const pos = registro('Alice', [10, 0, 8]);
        const { rerender } = render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={pos} focoNome="Alice" />);
        quadro();
        pos.current.delete('Alice');
        rerender(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={pos} focoNome="Bruno" />);
        controls.target.set(1, 1, 1);
        rerender(<Comp modo={CAMERA_SEGUIR} posicoes={pos} focoNome="Bruno" />);
        expect(controls.target).toMatchObject({ x: 1, y: 1, z: 1 }); // sem posição de Bruno: não recentra em Alice
    });
});

describe('ControleDeCamera3D - limpeza', () => {
    it('remove todos os ouvintes ao desmontar e ao sair do modo', () => {
        const { gl } = novaCena();
        const rmWin = vi.spyOn(window, 'removeEventListener');
        const rmCanvas = vi.spyOn(gl.domElement, 'removeEventListener');
        const sair = vi.fn();
        const { unmount } = render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={sair} />);
        unmount();
        expect(rmCanvas).toHaveBeenCalledWith('pointerdown', expect.any(Function));
        ['pointermove', 'pointerup', 'pointercancel', 'keydown'].forEach(t => expect(rmWin).toHaveBeenCalledWith(t, expect.any(Function)));
        tecla('Escape');
        expect(sair).not.toHaveBeenCalled();
        pointer('pointerdown', gl.domElement);
    });
    it('ao sair do modo primeira pessoa o Esc deixa de valer', () => {
        novaCena();
        const sair = vi.fn();
        const { rerender } = render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={sair} />);
        rerender(<Comp modo={CAMERA_SEGUIR} posicoes={registro('Alice', [10, 0, 10])} aoSairDaPrimeiraPessoa={sair} />);
        tecla('Escape');
        expect(sair).not.toHaveBeenCalled();
    });
    it('sem câmera/gl não quebra', () => {
        h.three = {};
        expect(() => render(<Comp modo={CAMERA_PRIMEIRA_PESSOA} posicoes={registro('Alice', [1, 0, 1])} />)).not.toThrow();
        expect(() => quadro()).not.toThrow();
    });
});
