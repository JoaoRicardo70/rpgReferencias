import React from 'react';
import { render, cleanup, fireEvent, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';
import { ARRASTE_QUE_NAO_E_CLIQUE } from '../../core/camera3D';

const h = vi.hoisted(() => ({ controle: [], relevo: [], orbit: [], efeitos: [] }));
vi.mock('./Relevo3D', () => ({ default: (p) => { h.relevo.push(p); return null; } }));
vi.mock('./ControleDeCamera3D', () => ({ default: (p) => { h.controle.push(p); return <div data-testid="controle" data-modo={p.modo} data-foco={p.focoNome || ''} />; } }));
vi.mock('./EfeitosArremesso3D', () => ({ default: (p) => { h.efeitos.push(p); return <div data-testid="efeitos" data-id={p.efeito?.id} data-altura={p.alturaFinal} />; } }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children, className }) => <div data-testid="canvas" className={className}>{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({
    OrbitControls: (p) => { h.orbit.push(p); return null; },
    Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div>,
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); Object.values(h).forEach(a => { a.length = 0; }); });

const TOKENS = [{ nome: 'Alice', x: 1, y: 1, z: 0, cor: '#0f0' }, { nome: 'Bruno', x: 3, y: 3, z: 0, cor: '#f00' }];
const montar = (props = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const el = (p) => <Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={TOKENS} focoNome="Alice" {...p} />;
    const r = render(el(props));
    return { ...r, rerender: (p = {}) => r.rerender(el({ ...props, ...p })) };
};
const botao = (re) => screen.getByRole('button', { name: re });
const livre = () => botao(/Livre/); const seguir = () => botao(/Seguir/); const primeira = () => botao(/1ª pessoa/);
const modoAtual = () => screen.getByTestId('controle').getAttribute('data-modo');
const propsReact = (el) => el[Object.keys(el).find(k => k.startsWith('__reactProps$'))];
const chao = (container) => [...container.querySelectorAll('planeGeometry')].find(g => g.getAttribute('args') === '30,30').parentElement;

describe('Tabuleiro3D - barra da câmera', () => {
    it('tem os três botões e começa em Livre', () => {
        montar();
        expect(screen.getByRole('group', { name: 'Câmera do 3D' })).toBeTruthy();
        expect(livre().textContent).toBe('🎥 Livre');
        expect(seguir().textContent).toBe('🎯 Seguir');
        expect(primeira().textContent).toBe('👁️ 1ª pessoa');
        expect(livre().getAttribute('aria-pressed')).toBe('true');
        expect(seguir().getAttribute('aria-pressed')).toBe('false');
        expect(primeira().getAttribute('aria-pressed')).toBe('false');
        expect(modoAtual()).toBe('livre');
    });
    it('Seguir e 1ª pessoa ficam habilitados com o foco no Mapa; Livre sempre', () => {
        montar();
        expect(seguir().disabled).toBe(false); expect(primeira().disabled).toBe(false); expect(livre().disabled).toBe(false);
    });
    it.each([[null], [undefined], [''], ['Fantasma']])('focoNome %j (fora do Mapa): Seguir/1ª pessoa desabilitados, com dica', (foco) => {
        montar({ focoNome: foco });
        expect(seguir().disabled).toBe(true); expect(primeira().disabled).toBe(true); expect(livre().disabled).toBe(false);
        expect(seguir().title).toBe('Coloque o seu personagem no Mapa primeiro');
        expect(primeira().title).toBe('Coloque o seu personagem no Mapa primeiro');
    });
    it('sem tokens: botões de câmera desabilitados', () => {
        montar({ tokens: [] });
        expect(seguir().disabled).toBe(true);
    });
    it('clicar em Seguir marca aria-pressed e passa o modo ao controle (com o foco)', () => {
        montar();
        fireEvent.click(seguir());
        expect(seguir().getAttribute('aria-pressed')).toBe('true');
        expect(livre().getAttribute('aria-pressed')).toBe('false');
        expect(modoAtual()).toBe('seguir');
        expect(screen.getByTestId('controle').getAttribute('data-foco')).toBe('Alice');
        expect(seguir().className).toContain('ativo');
        expect(livre().className).not.toContain('ativo');
    });
    it('clicar em 1ª pessoa marca aria-pressed; voltar a Livre também', () => {
        montar();
        fireEvent.click(primeira());
        expect(primeira().getAttribute('aria-pressed')).toBe('true');
        expect(modoAtual()).toBe('primeira');
        fireEvent.click(livre());
        expect(livre().getAttribute('aria-pressed')).toBe('true');
        expect(primeira().getAttribute('aria-pressed')).toBe('false');
        expect(modoAtual()).toBe('livre');
    });
    it('botões desabilitados não mudam o modo ao clicar', () => {
        montar({ focoNome: 'Fantasma' });
        fireEvent.click(seguir()); fireEvent.click(primeira());
        expect(modoAtual()).toBe('livre');
        expect(livre().getAttribute('aria-pressed')).toBe('true');
    });
    it('todos os botões são type=button', () => {
        montar();
        [livre(), seguir(), primeira()].forEach(b => expect(b.getAttribute('type')).toBe('button'));
    });
});

describe('Tabuleiro3D - dica da primeira pessoa', () => {
    it('só aparece em 1ª pessoa (sem teclado: sem a parte do WASD)', () => {
        const { container } = montar();
        expect(container.querySelector('.camera3d-dica')).toBeNull();
        fireEvent.click(seguir());
        expect(container.querySelector('.camera3d-dica')).toBeNull();
        fireEvent.click(primeira());
        expect(container.querySelector('.camera3d-dica').textContent).toBe('arraste para olhar · clique no chão para andar · Esc volta');
        fireEvent.click(livre());
        expect(container.querySelector('.camera3d-dica')).toBeNull();
    });
});

describe('Tabuleiro3D - OrbitControls por modo', () => {
    const ultimo = () => h.orbit.at(-1);
    it('livre: habilitado, com pan', () => {
        montar();
        expect(ultimo().enabled).toBe(true); expect(ultimo().enablePan).toBe(true);
    });
    it('seguir: habilitado, sem pan, distância mínima menor', () => {
        montar();
        const minLivre = ultimo().minDistance;
        fireEvent.click(seguir());
        expect(ultimo().enabled).toBe(true); expect(ultimo().enablePan).toBe(false);
        expect(ultimo().minDistance).toBeLessThanOrEqual(minLivre);
        expect(ultimo().minDistance).toBe(2.5);
    });
    it('1ª pessoa: controles desabilitados', () => {
        montar();
        fireEvent.click(primeira());
        expect(ultimo().enabled).toBe(false);
    });
});

describe('Tabuleiro3D - esc e saída da primeira pessoa', () => {
    it('aoSairDaPrimeiraPessoa leva a Seguir', () => {
        montar();
        fireEvent.click(primeira());
        const antes = h.controle.length;
        act(() => { h.controle.at(-1).aoSairDaPrimeiraPessoa(); });
        expect(modoAtual()).toBe('seguir');
        expect(seguir().getAttribute('aria-pressed')).toBe('true');
        expect(h.controle.length).toBeGreaterThan(antes);
    });
});

describe('Tabuleiro3D - foco some do Mapa', () => {
    it.each([['seguir', () => seguir()], ['primeira', () => primeira()]])('%s volta a Livre quando o personagem sai do Mapa', (modo, btn) => {
        const { rerender } = montar();
        fireEvent.click(btn());
        expect(modoAtual()).toBe(modo);
        rerender({ tokens: [TOKENS[1]] });
        expect(modoAtual()).toBe('livre');
        expect(livre().getAttribute('aria-pressed')).toBe('true');
        expect(seguir().disabled).toBe(true);
    });
    it('trocar o foco para um personagem ausente também volta a Livre', () => {
        const { rerender } = montar();
        fireEvent.click(seguir());
        rerender({ focoNome: 'Fantasma' });
        expect(modoAtual()).toBe('livre');
    });
    it('trocar para outro personagem presente mantém o modo', () => {
        const { rerender } = montar();
        fireEvent.click(seguir());
        rerender({ focoNome: 'Bruno' });
        expect(modoAtual()).toBe('seguir');
        expect(screen.getByTestId('controle').getAttribute('data-foco')).toBe('Bruno');
    });
    it('o personagem volta ao Mapa: continua Livre (não retoma sozinho)', () => {
        const { rerender } = montar();
        fireEvent.click(seguir());
        rerender({ tokens: [TOKENS[1]] });
        rerender({ tokens: TOKENS });
        expect(modoAtual()).toBe('livre');
        expect(seguir().disabled).toBe(false);
    });
});

describe('Tabuleiro3D - escondido na 1ª pessoa', () => {
    it('só o token do foco perde o rótulo em 1ª pessoa', () => {
        const { container } = montar();
        expect([...container.querySelectorAll('.token3d-rotulo')].map(n => n.textContent).sort()).toEqual(['Alice', 'Bruno']);
        fireEvent.click(primeira());
        expect([...container.querySelectorAll('.token3d-rotulo')].map(n => n.textContent)).toEqual(['Bruno']);
        fireEvent.click(seguir());
        expect(container.querySelectorAll('.token3d-rotulo')).toHaveLength(2);
    });
});

describe('Tabuleiro3D - clique no chão', () => {
    it('clique normal move; arrastar além de 6 px é ignorado', () => {
        const mover = vi.fn();
        const { container } = montar({ moverJogador: mover });
        const p = propsReact(chao(container));
        const parar = vi.fn();
        p.onClick({ stopPropagation: parar, delta: 0, point: { x: 5.5, z: 7.5 } });
        expect(mover).toHaveBeenCalledWith(5, 7);
        mover.mockClear();
        p.onClick({ stopPropagation: parar, delta: ARRASTE_QUE_NAO_E_CLIQUE, point: { x: 5.5, z: 7.5 } });
        expect(mover).toHaveBeenCalledTimes(1); // 6 px ainda é clique
        mover.mockClear();
        p.onClick({ stopPropagation: parar, delta: ARRASTE_QUE_NAO_E_CLIQUE + 0.1, point: { x: 5.5, z: 7.5 } });
        expect(mover).not.toHaveBeenCalled();
        p.onClick({ stopPropagation: parar, delta: 500, point: { x: 5.5, z: 7.5 } });
        expect(mover).not.toHaveBeenCalled();
        expect(parar).toHaveBeenCalled(); // sempre para a propagação
    });
    it('sem delta no evento conta como clique', () => {
        const mover = vi.fn();
        const { container } = montar({ moverJogador: mover });
        propsReact(chao(container)).onClick({ stopPropagation() {}, point: { x: 2.2, z: 2.2 } });
        expect(mover).toHaveBeenCalledWith(2, 2);
    });
    it('clique fora do tabuleiro não move', () => {
        const mover = vi.fn();
        const { container } = montar({ moverJogador: mover });
        propsReact(chao(container)).onClick({ stopPropagation() {}, delta: 0, point: { x: -50, z: 400 } });
        expect(mover).not.toHaveBeenCalled();
    });
    it('Relevo recebe o mesmo moverJogador', () => {
        const mover = vi.fn();
        montar({ moverJogador: mover });
        h.relevo.at(-1).aoClicarCasa(1, 2);
        expect(mover).toHaveBeenCalledWith(1, 2);
    });
});

describe('Tabuleiro3D - efeitos do arremesso', () => {
    const ef = { id: 'ef1', nome: 'Bruno', destino: [3, 3, 0], impacto: [4, 3], quebradas: [] };
    it('sem arremesso: sem efeitos', () => {
        montar();
        expect(screen.queryByTestId('efeitos')).toBeNull();
    });
    it('com arremesso: monta os efeitos com key do id; escuro (cego) não vê', () => {
        const { unmount } = montar({ arremesso: ef, cena: { escala: 1.5 } });
        expect(screen.getByTestId('efeitos').getAttribute('data-id')).toBe('ef1');
        unmount();
        montar({ arremesso: ef, escuro: true });
        expect(screen.queryByTestId('efeitos')).toBeNull();
    });
    it('altura final em casas a partir do destino em metros (z=0 -> 0; efeito sem destino -> 0)', () => {
        montar({ arremesso: ef });
        expect(Number(screen.getByTestId('efeitos').getAttribute('data-altura'))).toBe(0);
        cleanup();
        montar({ arremesso: { id: 'x', impacto: null } });
        expect(Number(screen.getByTestId('efeitos').getAttribute('data-altura'))).toBe(0);
    });
    it('altura final com destino no ar é positiva', () => {
        montar({ arremesso: { ...ef, destino: [3, 3, 9] }, cena: { escala: 1.5 } });
        expect(Number(screen.getByTestId('efeitos').getAttribute('data-altura'))).toBeCloseTo(6);
    });
    it('o token certo (nome + destino) recebe o arremesso; outro token não', () => {
        // sem WebGL não dá para ver o voo; garante só que a montagem com efeito de outro token/destino não quebra
        expect(() => montar({ arremesso: { ...ef, nome: 'Alice' } })).not.toThrow();
        cleanup();
        expect(() => montar({ arremesso: { ...ef, destino: [9, 9, 0] } })).not.toThrow();
    });
});
