import React from 'react';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';

const h = vi.hoisted(() => ({ canvas: [], luz: [], montagens: 0 }));
vi.mock('./Relevo3D', () => ({ default: () => null }));
vi.mock('./ControleDeCamera3D', () => ({ default: () => null }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('./CeuGradiente', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({
    Canvas: (p) => {
        h.canvas.push(p);
        React.useEffect(() => { h.montagens += 1; }, []);
        return <div data-testid="canvas" data-shadows={String(p.shadows)} data-dpr={JSON.stringify(p.dpr)} data-aa={String(p.gl?.antialias)}>{p.children}</div>;
    },
    useFrame: () => {}, useThree: () => ({}),
}));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div> }));

beforeEach(() => { localStorage.removeItem('rpgQualidade3D'); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.removeItem('rpgQualidade3D'); h.canvas.length = 0; h.montagens = 0; });

const TOKENS = [{ nome: 'Alice', x: 1, y: 1, z: 0, cor: '#0f0' }];
const montar = (props = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={TOKENS} focoNome="Alice" {...props} />);
};
const botao = () => screen.getByRole('button', { name: /Qualidade gráfica/ });
const canvas = () => screen.getByTestId('canvas');
const ultimo = () => h.canvas.at(-1);

describe('Tabuleiro3D - qualidade gráfica: rótulo inicial', () => {
    it('sem nada salvo: Alta', () => {
        montar();
        expect(botao().textContent).toBe('✨ Alta');
        expect(botao().getAttribute('data-qualidade')).toBe('alta');
        expect(botao().getAttribute('aria-label')).toBe('Qualidade gráfica: Alta. Clique para trocar.');
    });
    it('salvo baixa: Baixa', () => {
        localStorage.setItem('rpgQualidade3D', 'baixa');
        montar();
        expect(botao().textContent).toBe('🐢 Baixa');
        expect(botao().getAttribute('data-qualidade')).toBe('baixa');
        expect(botao().getAttribute('aria-label')).toContain('Qualidade gráfica: Baixa');
    });
    it('salvo media: Média', () => {
        localStorage.setItem('rpgQualidade3D', 'media');
        montar();
        expect(botao().textContent).toBe('⚖️ Média');
        expect(botao().getAttribute('data-qualidade')).toBe('media');
    });
    it.each([['lixo'], [''], ['ALTA'], ['{"q":1}']])('lixo %j no localStorage: Alta', (v) => {
        localStorage.setItem('rpgQualidade3D', v);
        montar();
        expect(botao().getAttribute('data-qualidade')).toBe('alta');
        expect(botao().textContent).toBe('✨ Alta');
    });
    it('o botão está na barra da câmera, com a classe e type=button', () => {
        montar();
        expect(screen.getByRole('group', { name: 'Câmera do 3D' }).contains(botao())).toBe(true);
        expect(botao().className).toContain('camera3d-qualidade');
        expect(botao().getAttribute('type')).toBe('button');
    });
});

describe('Tabuleiro3D - qualidade gráfica: ciclo e persistência', () => {
    it('clicar cicla Alta → Média → Baixa → Alta e grava no localStorage', () => {
        montar();
        fireEvent.click(botao());
        expect(botao().textContent).toBe('⚖️ Média');
        expect(botao().getAttribute('data-qualidade')).toBe('media');
        expect(localStorage.getItem('rpgQualidade3D')).toBe('media');
        fireEvent.click(botao());
        expect(botao().textContent).toBe('🐢 Baixa');
        expect(localStorage.getItem('rpgQualidade3D')).toBe('baixa');
        fireEvent.click(botao());
        expect(botao().textContent).toBe('✨ Alta');
        expect(localStorage.getItem('rpgQualidade3D')).toBe('alta');
    });
    it('a escolha sobrevive a remontar o componente', () => {
        const { unmount } = montar();
        fireEvent.click(botao()); fireEvent.click(botao());
        unmount();
        montar();
        expect(botao().getAttribute('data-qualidade')).toBe('baixa');
    });
    it('a partir de lixo salvo, o primeiro clique vai para Média', () => {
        localStorage.setItem('rpgQualidade3D', 'xyz');
        montar();
        fireEvent.click(botao());
        expect(botao().getAttribute('data-qualidade')).toBe('media');
        expect(localStorage.getItem('rpgQualidade3D')).toBe('media');
    });
    it('localStorage.setItem lançando não quebra o clique', () => {
        montar();
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('cota'); });
        expect(() => fireEvent.click(botao())).not.toThrow();
        expect(botao().getAttribute('data-qualidade')).toBe('media');
    });
    it('clique de mouse (detail>0) tira o foco do botão; clique sem detail (teclado) não', () => {
        montar();
        botao().focus();
        expect(document.activeElement).toBe(botao());
        fireEvent.click(botao(), { detail: 0 });
        expect(document.activeElement).toBe(botao());
        fireEvent.click(botao(), { detail: 1 });
        expect(document.activeElement).not.toBe(botao());
    });
});

describe('Tabuleiro3D - qualidade gráfica: botão sempre habilitado', () => {
    it.each([[null], [undefined], [''], ['Fantasma']])('focoNome %j (sem ficha no Mapa): não desabilitado e funciona', (foco) => {
        montar({ focoNome: foco });
        expect(botao().disabled).toBe(false);
        fireEvent.click(botao());
        expect(botao().getAttribute('data-qualidade')).toBe('media');
    });
    it('sem tokens também funciona', () => {
        montar({ tokens: [] });
        expect(botao().disabled).toBe(false);
        fireEvent.click(botao());
        expect(botao().getAttribute('data-qualidade')).toBe('media');
    });
});

describe('Tabuleiro3D - qualidade gráfica: props do Canvas', () => {
    it('Alta: shadows, dpr [1,2], antialias', () => {
        montar();
        expect(ultimo().shadows).toBe(true);
        expect(ultimo().dpr).toEqual([1, 2]);
        expect(ultimo().gl).toEqual({ antialias: true });
        expect(canvas().getAttribute('data-shadows')).toBe('true');
    });
    it('Média: shadows, dpr [1,1.25], antialias', () => {
        montar();
        fireEvent.click(botao());
        expect(ultimo().shadows).toBe(true);
        expect(ultimo().dpr).toEqual([1, 1.25]);
        expect(ultimo().gl).toEqual({ antialias: true });
    });
    it('Baixa: sem sombras, dpr [0.75,1], sem antialias', () => {
        montar();
        fireEvent.click(botao()); fireEvent.click(botao());
        expect(ultimo().shadows).toBe(false);
        expect(ultimo().dpr).toEqual([0.75, 1]);
        expect(ultimo().gl).toEqual({ antialias: false });
        expect(canvas().getAttribute('data-aa')).toBe('false');
    });
    it('começar salvo em Baixa já monta o Canvas leve', () => {
        localStorage.setItem('rpgQualidade3D', 'baixa');
        montar();
        expect(ultimo().shadows).toBe(false);
        expect(ultimo().gl.antialias).toBe(false);
    });
    it('Canvas recriado (key) só quando muda a cena: Alta→Média mantém; Média→Baixa recria', () => {
        montar();
        const montagensIniciais = h.montagens;
        expect(montagensIniciais).toBe(1);
        fireEvent.click(botao()); // média: mesma chave
        expect(h.montagens).toBe(1);
        fireEvent.click(botao()); // baixa: nova chave
        expect(h.montagens).toBe(2);
        fireEvent.click(botao()); // alta de novo
        expect(h.montagens).toBe(3);
    });
});

describe('Tabuleiro3D - qualidade gráfica: luz do sol', () => {
    const propsReact = (el) => el[Object.keys(el).find(k => k.startsWith('__reactProps$'))];
    it('Alta projeta sombra com mapa 2048; Média 1024; Baixa sem sombra e mapa 512', () => {
        const { container } = montar();
        const luz = () => propsReact(container.querySelector('directionalLight'));
        expect(luz().castShadow).toBe(true);
        expect(luz()['shadow-mapSize']).toEqual([2048, 2048]);
        fireEvent.click(botao());
        expect(luz().castShadow).toBe(true);
        expect(luz()['shadow-mapSize']).toEqual([1024, 1024]);
        fireEvent.click(botao());
        expect(luz().castShadow).toBe(false);
        expect(luz()['shadow-mapSize']).toEqual([512, 512]);
    });
});
