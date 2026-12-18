import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MovimentoPorTeclado3D from './MovimentoPorTeclado3D';
import { INTERVALO_DO_PASSO } from '../../core/teclado3D';

const h = vi.hoisted(() => ({ three: {}, frame: null, dir: [0, 0, -1] }));
vi.mock('@react-three/fiber', () => ({
    useThree: () => h.three,
    useFrame: (fn) => { h.frame = fn; },
}));

const FOCO = { nome: 'Alice', x: 5, y: 5, z: 0 };
const quadro = (delta = 0.1) => act(() => { h.frame({}, delta); });
const quadros = (n, delta = 0.1) => { for (let i = 0; i < n; i++) quadro(delta); };
const disparar = (tipo, code, extra = {}, alvo = window) => {
    const ev = new KeyboardEvent(tipo, { code, bubbles: true, cancelable: true, ...extra });
    act(() => { alvo.dispatchEvent(ev); });
    return ev;
};
const apertar = (code, extra, alvo) => disparar('keydown', code, extra, alvo);
const soltar = (code, extra, alvo) => disparar('keyup', code, extra, alvo);

let aoMover;
const montar = (props = {}) => {
    const el = (p) => <MovimentoPorTeclado3D ativo foco={FOCO} alturas={new Map()} mapSize={20} escala={1.5} intervalo={0.25} aoMover={aoMover} {...props} {...p} />;
    const r = render(el());
    return { ...r, rerender: (p = {}) => r.rerender(el(p)) };
};

beforeEach(() => {
    aoMover = vi.fn();
    h.dir = [0, 0, -1];
    h.three = { camera: { getWorldDirection: (v) => v.set(...h.dir) } };
    h.frame = null;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('MovimentoPorTeclado3D - ativação', () => {
    it('renderiza null', () => {
        const { container } = montar();
        expect(container.innerHTML).toBe('');
    });
    it('inativo: não registra listeners, não move, mesmo com frames', () => {
        const add = vi.spyOn(window, 'addEventListener');
        montar({ ativo: false });
        expect(add.mock.calls.filter((c) => ['keydown', 'keyup', 'blur'].includes(c[0]))).toHaveLength(0);
        const ev = apertar('KeyW');
        quadros(5);
        expect(aoMover).not.toHaveBeenCalled();
        expect(ev.defaultPrevented).toBe(false);
    });
    it('ativo: registra keydown/keyup/blur e remove ao desmontar', () => {
        const add = vi.spyOn(window, 'addEventListener');
        const rem = vi.spyOn(window, 'removeEventListener');
        const { unmount } = montar();
        ['keydown', 'keyup', 'blur'].forEach((t) => expect(add.mock.calls.some((c) => c[0] === t)).toBe(true));
        unmount();
        ['keydown', 'keyup', 'blur'].forEach((t) => expect(rem.mock.calls.some((c) => c[0] === t)).toBe(true));
        apertar('KeyW');
        expect(aoMover).not.toHaveBeenCalled();
    });
    it('passar de ativo para inativo para de reagir e esquece teclas seguradas', () => {
        const { rerender } = montar();
        apertar('KeyW'); quadro();
        expect(aoMover).toHaveBeenCalledTimes(1);
        rerender({ ativo: false });
        apertar('KeyW'); quadros(10);
        expect(aoMover).toHaveBeenCalledTimes(1);
        rerender({ ativo: true });
        quadros(10); // nada segurado
        expect(aoMover).toHaveBeenCalledTimes(1);
    });
    it('sem foco: não move e não quebra', () => {
        montar({ foco: null });
        apertar('KeyW');
        expect(() => quadros(3)).not.toThrow();
        expect(aoMover).not.toHaveBeenCalled();
    });
    it('sem aoMover não quebra', () => {
        montar({ aoMover: undefined });
        apertar('KeyW');
        expect(() => quadros(3)).not.toThrow();
    });
});

describe('MovimentoPorTeclado3D - passos', () => {
    it('KeyW: passo imediato (no 1º quadro) para a casa certa (olhando -Z => y-1)', () => {
        montar();
        apertar('KeyW');
        expect(aoMover).not.toHaveBeenCalled(); // quem anda é o quadro
        quadro();
        expect(aoMover).toHaveBeenCalledTimes(1);
        expect(aoMover).toHaveBeenCalledWith(5, 4, 0);
    });
    it.each([
        ['ArrowUp', [5, 4, 0]], ['KeyS', [5, 6, 0]], ['ArrowDown', [5, 6, 0]],
        ['KeyA', [4, 5, 0]], ['ArrowLeft', [4, 5, 0]], ['KeyD', [6, 5, 0]], ['ArrowRight', [6, 5, 0]],
        ['Space', [5, 5, 2]],
    ])('%s -> %j', (code, esperado) => {
        montar();
        apertar(code); quadro();
        expect(aoMover).toHaveBeenCalledWith(...esperado);
    });
    it('Shift desce (foco no ar); KeyC também; no chão não faz nada', () => {
        montar({ foco: { ...FOCO, z: 6 } });
        apertar('ShiftLeft'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(5, 5, 4);
        cleanup();
        aoMover.mockClear();
        montar({ foco: { ...FOCO, z: 6 } });
        apertar('KeyC'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(5, 5, 4);
        cleanup();
        aoMover.mockClear();
        montar();
        apertar('ShiftLeft'); quadros(3);
        expect(aoMover).not.toHaveBeenCalled();
    });
    it('é relativo à câmera: olhando +X, W vai para x+1; olhando -X, D vai para y-1', () => {
        h.dir = [1, 0, 0];
        montar();
        apertar('KeyW'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(6, 5, 0);
        cleanup(); aoMover.mockClear();
        h.dir = [-1, 0, 0];
        montar();
        apertar('KeyD'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(5, 4, 0);
    });
    it('direção inclinada (olhando para baixo em ângulo) ainda usa o rumo no chão', () => {
        h.dir = [0, -0.8, -0.6];
        montar();
        apertar('KeyW'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(5, 4, 0);
    });
    it('W + Espaço juntos: um passo com as duas coisas', () => {
        montar();
        apertar('KeyW'); apertar('Space'); quadro();
        expect(aoMover).toHaveBeenCalledTimes(1);
        expect(aoMover).toHaveBeenCalledWith(5, 4, 2);
    });
    it('W + D: diagonal', () => {
        montar();
        apertar('KeyW'); apertar('KeyD'); quadro();
        expect(aoMover).toHaveBeenCalledWith(6, 4, 0);
    });
    it('não sai do mapa nem entra em obstáculo alto', () => {
        montar({ foco: { ...FOCO, y: 0 } });
        apertar('KeyW'); quadros(4);
        expect(aoMover).not.toHaveBeenCalled();
        cleanup();
        montar({ alturas: new Map([['5_4', 3]]) });
        apertar('KeyW'); quadros(4);
        expect(aoMover).not.toHaveBeenCalled();
    });
});

describe('MovimentoPorTeclado3D - segurar e repetir', () => {
    it('segurando, repete a cada intervalo e continua a partir do último passo (sem esperar as props)', () => {
        montar(); // intervalo 0.25; quadros de 0.1: passos em 0.1, 0.4, 0.7
        apertar('KeyW');
        quadros(7);
        expect(aoMover.mock.calls).toEqual([[5, 4, 0], [5, 3, 0], [5, 2, 0]]);
    });
    it('entre os passos, quadros não geram movimento', () => {
        montar();
        apertar('KeyW'); quadro();
        quadros(2);
        expect(aoMover).toHaveBeenCalledTimes(1);
    });
    it('o intervalo vem da prop (NPC mais lento) e cai no padrão se vazio', () => {
        montar({ intervalo: 0.5 });
        apertar('KeyW'); quadros(8); // passos em 0.1, 0.6 (>=0.6), ...
        expect(aoMover).toHaveBeenCalledTimes(2);
        cleanup(); aoMover.mockClear();
        montar({ intervalo: undefined });
        apertar('KeyW'); quadros(8);
        expect(aoMover.mock.calls.length).toBe(Math.ceil(0.8 / INTERVALO_DO_PASSO) >= 3 ? 3 : 2);
    });
    it('tecla repetida pelo sistema (e.repeat) não acelera, mas ainda evita o scroll', () => {
        montar();
        apertar('KeyW'); quadro();
        const ev = apertar('KeyW', { repeat: true });
        expect(ev.defaultPrevented).toBe(true);
        quadro();
        expect(aoMover).toHaveBeenCalledTimes(1);
    });
    it('tocar a tecla várias vezes não anda mais rápido que o intervalo', () => {
        montar();
        apertar('KeyW'); quadro(); // passo 1 em 0.1
        soltar('KeyW'); apertar('KeyW'); quadro(); // 0.2: cedo demais
        expect(aoMover).toHaveBeenCalledTimes(1);
        soltar('KeyW'); apertar('KeyW'); quadro(); // 0.3: ainda cedo (0.1 + 0.25 = 0.35)
        expect(aoMover).toHaveBeenCalledTimes(1);
        quadros(2); // 0.5: já pode
        expect(aoMover).toHaveBeenCalledTimes(2);
    });
    it('depois de parado por bastante tempo, a nova tecla anda na hora', () => {
        montar();
        apertar('KeyW'); quadro(); soltar('KeyW');
        quadros(10);
        apertar('KeyW'); quadro();
        expect(aoMover).toHaveBeenCalledTimes(2);
    });
    it('quadro com delta enorme (aba parada) avança no máximo 0.1 s: não acumula passos', () => {
        montar();
        apertar('KeyW');
        quadro(50);
        expect(aoMover).toHaveBeenCalledTimes(1);
        quadro(50); // relogio 0.2 < 0.35
        expect(aoMover).toHaveBeenCalledTimes(1);
    });
    it('delta 0 ou negativo não quebra', () => {
        montar();
        apertar('KeyW');
        expect(() => { quadro(0); quadro(-1); }).not.toThrow();
    });
});

describe('MovimentoPorTeclado3D - soltar, blur', () => {
    it('keyup para de andar', () => {
        montar();
        apertar('KeyW'); quadro(); soltar('KeyW');
        quadros(10);
        expect(aoMover).toHaveBeenCalledTimes(1);
    });
    it('soltar uma tecla mantém a outra segurada', () => {
        montar();
        apertar('KeyW'); apertar('KeyD'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(6, 4, 0);
        soltar('KeyW');
        quadros(3);
        expect(aoMover).toHaveBeenLastCalledWith(7, 4, 0); // só D agora, a partir de (6,4)
        expect(aoMover.mock.calls.length).toBeGreaterThan(1);
    });
    it('keyup de tecla qualquer não quebra', () => {
        montar();
        expect(() => soltar('KeyQ')).not.toThrow();
    });
    it('blur da janela limpa as teclas (o keyup nunca chegaria)', () => {
        montar();
        apertar('KeyW'); quadro();
        act(() => { window.dispatchEvent(new Event('blur')); });
        quadros(10);
        expect(aoMover).toHaveBeenCalledTimes(1);
    });
});

describe('MovimentoPorTeclado3D - teclas que são de outra coisa', () => {
    const ignora = (alvo, extra) => {
        montar();
        const ev = apertar('KeyW', extra, alvo);
        quadros(3);
        expect(aoMover).not.toHaveBeenCalled();
        expect(ev.defaultPrevented).toBe(false);
    };
    const no = (tag, atrib = {}) => {
        const el = document.createElement(tag);
        Object.entries(atrib).forEach(([k, v]) => el.setAttribute(k, v));
        document.body.appendChild(el);
        return el;
    };
    afterEach(() => { document.body.innerHTML = ''; });

    it('digitando em INPUT', () => ignora(no('input')));
    it('digitando em TEXTAREA', () => ignora(no('textarea')));
    it('SELECT', () => ignora(no('select')));
    it('BUTTON focado', () => ignora(no('button')));
    it('link A', () => ignora(no('a', { href: '#' })));
    it('role="button"', () => ignora(no('div', { role: 'button' })));
    it('contenteditable', () => {
        const el = no('div'); Object.defineProperty(el, 'isContentEditable', { value: true });
        ignora(el);
    });
    it('dentro de um dialog / role=dialog / alertdialog', () => {
        const d = no('div', { role: 'dialog' }); const f = document.createElement('span'); d.appendChild(f);
        ignora(f);
        cleanup();
        const a = no('div', { role: 'alertdialog' }); const f2 = document.createElement('span'); a.appendChild(f2);
        ignora(f2);
        cleanup();
        const dl = no('dialog'); const f3 = document.createElement('span'); dl.appendChild(f3);
        ignora(f3);
    });
    it.each([['ctrlKey'], ['metaKey'], ['altKey']])('com %s (atalho do navegador)', (mod) => ignora(window, { [mod]: true }));
    it('Espaço dentro de um botão não é capturado (o botão usa)', () => {
        montar();
        const ev = apertar('Space', {}, no('button'));
        quadros(3);
        expect(ev.defaultPrevented).toBe(false);
        expect(aoMover).not.toHaveBeenCalled();
    });
    it('alvo sem tagName especial (body/div comum) funciona', () => {
        montar();
        apertar('KeyW', {}, document.body); quadro();
        expect(aoMover).toHaveBeenCalledTimes(1);
    });
});

describe('MovimentoPorTeclado3D - preventDefault', () => {
    it.each(['KeyW', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'KeyC'])('%s é cancelado', (code) => {
        montar();
        expect(apertar(code).defaultPrevented).toBe(true);
    });
    it('teclas sem relação não são canceladas', () => {
        montar();
        expect(apertar('KeyQ').defaultPrevented).toBe(false);
        expect(apertar('Enter').defaultPrevented).toBe(false);
        expect(apertar('Tab').defaultPrevented).toBe(false);
    });
});

describe('MovimentoPorTeclado3D - ressincronizar com as props', () => {
    it('andando sem parar vale o alvo do teclado, mesmo com as props atrasadas', () => {
        montar();
        apertar('KeyW'); quadros(4);
        expect(aoMover).toHaveBeenLastCalledWith(5, 3, 0); // props ainda dizem y=5
    });
    it('parado por mais de 2 intervalos, a posição das props volta a valer (clique na casa, arremesso...)', () => {
        const { rerender } = montar();
        apertar('KeyW'); quadro(); soltar('KeyW');
        rerender({ foco: { ...FOCO, x: 10, y: 10 } });
        quadros(8); // 0.8 s parado > 0.5
        apertar('KeyW'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(10, 9, 0);
    });
    it('movido por fora mesmo há pouco: a posição nova das props vale na hora (não é eco de um passo do teclado)', () => {
        const { rerender } = montar();
        apertar('KeyW'); quadro(); soltar('KeyW');
        rerender({ foco: { ...FOCO, x: 10, y: 10 } });
        quadros(3); // 0.3
        apertar('KeyW'); quadros(3); // espera o intervalo
        expect(aoMover).toHaveBeenLastCalledWith(10, 9, 0);
    });
    it('props atrasadas mostrando um passo já mandado (eco) não puxam o teclado de volta', () => {
        const { rerender } = montar(); // intervalo 0.25
        apertar('KeyW'); quadros(4); // passos (5,4) e (5,3)
        rerender({ foco: { ...FOCO, x: 5, y: 4 } }); // o servidor só agora trouxe o primeiro
        quadros(3);
        expect(aoMover).toHaveBeenLastCalledWith(5, 2, 0);
    });
    it('trocar foco.nome esquece o alvo (outro personagem) e anda na hora', () => {
        const { rerender } = montar();
        apertar('KeyW'); quadro(); soltar('KeyW');
        rerender({ foco: { nome: 'Bruno', x: 1, y: 1, z: 0 } });
        apertar('KeyW'); quadro();
        expect(aoMover).toHaveBeenCalledTimes(2);
        expect(aoMover).toHaveBeenLastCalledWith(1, 0, 0);
    });
});

describe('MovimentoPorTeclado3D - câmera olhando reto para baixo', () => {
    it('mantém o último rumo bom em vez de usar a direção instável', () => {
        h.dir = [1, 0, 0];
        montar();
        apertar('KeyW'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(6, 5, 0);
        h.dir = [0, -1, 0];
        quadros(3);
        expect(aoMover).toHaveBeenLastCalledWith(7, 5, 0); // continua para +X
    });
    it('sem rumo anterior, usa o padrão (giro 0 = -Z)', () => {
        h.dir = [0, -1, 0];
        montar();
        apertar('KeyW'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(5, 4, 0);
    });
    it('quase vertical (acima do limiar) ainda atualiza o rumo', () => {
        h.dir = [0.01, -0.99, 0];
        montar();
        apertar('KeyW'); quadro();
        expect(aoMover).toHaveBeenLastCalledWith(6, 5, 0);
    });
});

describe('MovimentoPorTeclado3D - sem câmera', () => {
  it('useThree sem camera: não move e não quebra', () => {
    h.three = {};
    montar();
    apertar('KeyW');
    expect(() => quadros(3)).not.toThrow();
    expect(aoMover).not.toHaveBeenCalled();
  });
});
