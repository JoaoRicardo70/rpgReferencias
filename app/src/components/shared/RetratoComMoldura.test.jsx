import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = { icone: '', janela: null, ultimaLista: null };
vi.mock('../../hooks/useImagemQueCarrega', () => ({ useImagemQueCarrega: (l) => { m.ultimaLista = l; return m.icone; } }));
vi.mock('../../hooks/useMolduraTemJanela', () => ({ default: () => m.janela }));
vi.mock('../../stores/useStore', () => {
    const state = { personagens: {} };
    const useStore = (sel) => sel(state);
    useStore.getState = () => state;
    return { default: useStore };
});

import RetratoComMoldura from './RetratoComMoldura';

const est = (e = {}, bio) => ({ estetica: e, bio });
beforeEach(() => { m.icone = ''; m.janela = null; m.ultimaLista = null; });
afterEach(() => cleanup());

describe('RetratoComMoldura', () => {
    it('foto quando ha img; letra quando nao', () => {
        const { container, rerender } = render(<RetratoComMoldura ficha={est()} img="http://f.png" letra="A" />);
        expect(container.querySelector('.retrato-moldura-foto').getAttribute('src')).toBe('http://f.png');
        expect(container.querySelector('.retrato-moldura-letra')).toBeNull();
        rerender(<RetratoComMoldura ficha={est()} img="" letra="Z" />);
        expect(container.querySelector('.retrato-moldura-foto')).toBeNull();
        expect(container.querySelector('.retrato-moldura-letra').textContent).toBe('Z');
    });
    it('letra padrao ? e className repassada', () => {
        const { container } = render(<RetratoComMoldura ficha={est()} className="x" />);
        expect(container.firstChild.className).toContain('retrato-moldura x');
        expect(container.querySelector('.retrato-moldura-letra').textContent).toBe('?');
    });
    it('sem moldura: sem arte', () => {
        const { container } = render(<RetratoComMoldura ficha={est()} img="a" />);
        expect(container.querySelector('.retrato-moldura-arte')).toBeNull();
    });
    it('moldura renderizada com mix-blend-mode do modo (padrao screen)', () => {
        const { container, rerender } = render(<RetratoComMoldura ficha={est({ molduraAvatar: 'http://m.png' })} img="a" />);
        const arte = container.querySelector('.retrato-moldura-arte');
        expect(arte.style.mixBlendMode).toBe('screen');
        expect(arte.querySelector('img').getAttribute('src')).toBe('http://m.png');
        rerender(<RetratoComMoldura ficha={est({ molduraAvatar: 'http://m.png', modoMoldura: 'multiply' })} img="a" />);
        expect(container.querySelector('.retrato-moldura-arte').style.mixBlendMode).toBe('multiply');
    });
    it('tintas ausentes com #ffffff (qualquer caixa) e 3 com outra cor', () => {
        const { container, rerender } = render(<RetratoComMoldura ficha={est({ molduraAvatar: 'm' })} img="a" />);
        expect(container.querySelectorAll('.retrato-moldura-tinta').length).toBe(0);
        rerender(<RetratoComMoldura ficha={est({ molduraAvatar: 'm', corMoldura: '#FFFFFF' })} img="a" />);
        expect(container.querySelectorAll('.retrato-moldura-tinta').length).toBe(0);
        rerender(<RetratoComMoldura ficha={est({ molduraAvatar: 'm', corMoldura: '#ff0000', molduraOpMultiply: 0.4, molduraOpColor: 0.5, molduraOpOverlay: 0.7 })} img="a" />);
        const t = container.querySelectorAll('.retrato-moldura-tinta');
        expect(t.length).toBe(3);
        expect([...t].map(x => x.style.mixBlendMode)).toEqual(['multiply', 'color', 'overlay']);
        expect([...t].map(x => x.style.opacity)).toEqual(['0.4', '0.5', '0.7']);
    });
    it('mascara da tinta so no modo normal', () => {
        const cor = { molduraAvatar: 'http://m.png', corMoldura: '#00ff00' };
        const { container, rerender } = render(<RetratoComMoldura ficha={est({ ...cor, modoMoldura: 'normal' })} img="a" />);
        let t = container.querySelector('.retrato-moldura-tinta');
        expect(t.style.maskImage || t.style.webkitMaskImage).toContain('http://m.png');
        rerender(<RetratoComMoldura ficha={est({ ...cor, modoMoldura: 'screen' })} img="a" />);
        t = container.querySelector('.retrato-moldura-tinta');
        expect(t.style.maskImage || '').toBe('');
        expect(t.style.webkitMaskImage || '').toBe('');
    });
    it('recorte da foto: so em normal, com fotoNaMoldura e temJanela !== false', () => {
        const mask = (c) => { const i = c.querySelector('.retrato-moldura-foto'); return i.style.maskImage || i.style.webkitMaskImage || ''; };
        const base = { molduraAvatar: 'http://m.png', modoMoldura: 'normal' };
        m.janela = true;
        let r = render(<RetratoComMoldura ficha={est(base)} img="a" />);
        expect(mask(r.container)).toContain('http://m.png'); r.unmount();
        m.janela = null;
        r = render(<RetratoComMoldura ficha={est(base)} img="a" />);
        expect(mask(r.container)).toContain('http://m.png'); r.unmount();
        m.janela = false;
        r = render(<RetratoComMoldura ficha={est(base)} img="a" />);
        expect(mask(r.container)).toBe(''); r.unmount();
        m.janela = true;
        r = render(<RetratoComMoldura ficha={est({ ...base, fotoNaMoldura: false })} img="a" />);
        expect(mask(r.container)).toBe(''); r.unmount();
        r = render(<RetratoComMoldura ficha={est({ ...base, modoMoldura: 'screen' })} img="a" />);
        expect(mask(r.container)).toBe(''); r.unmount();
    });
    it('sem classe e sem iconeClasse: sem bloco de classe', () => {
        const { container } = render(<RetratoComMoldura ficha={est()} img="a" />);
        expect(container.querySelector('.retrato-moldura-classe')).toBeNull();
    });
    it('classe base sem imagem: losango com icone e cor da classe', () => {
        const { container } = render(<RetratoComMoldura ficha={est({}, { classe: 'Saber' })} img="a" />);
        const bloco = container.querySelector('.retrato-moldura-classe');
        expect(bloco.getAttribute('title')).toBe('Classe: Saber');
        const los = container.querySelector('.retrato-moldura-classe-losango');
        expect(los.textContent).toBe('⚔️');
        expect(los.style.background).not.toBe('');
        expect(container.querySelector('.retrato-moldura-classe-img')).toBeNull();
    });
    it('so iconeClasse (sem classe): losango com icone padrao e title Classe', () => {
        m.icone = '';
        const { container } = render(<RetratoComMoldura ficha={est({ iconeClasse: 'http://i.png' })} img="a" />);
        expect(container.querySelector('.retrato-moldura-classe').getAttribute('title')).toBe('Classe');
        expect(container.querySelector('.retrato-moldura-classe-losango').textContent).toBe('👤');
        expect(m.ultimaLista).toEqual(['http://i.png']);
    });
    it('imagem quando useImagemQueCarrega devolve url, tingida (mascara contain)', () => {
        m.icone = 'http://i.png';
        const { container } = render(<RetratoComMoldura ficha={est({ iconeClasse: 'http://i.png', corMoldura: '#ff0000' }, { classe: 'Saber' })} img="a" />);
        const bloco = container.querySelector('.retrato-moldura-classe-img');
        expect(bloco.querySelector('img').getAttribute('src')).toBe('http://i.png');
        expect(container.querySelector('.retrato-moldura-classe-losango')).toBeNull();
        const tintas = bloco.querySelectorAll('.retrato-moldura-tinta');
        expect(tintas.length).toBe(3);
        expect(tintas[0].style.maskSize).toBe('contain');
        expect(tintas[0].style.maskImage || tintas[0].style.webkitMaskImage).toContain('http://i.png');
    });
    it('candidatas: iconeClasse, depois iconeUrl da classe (override), sem vazias', () => {
        const personagens = {};
        const ficha = est({ iconeClasse: ' ' }, { classe: 'Custom' });
        ficha.compendioOverrides = { classes: { c: { nome: 'Custom', icone: 'C', iconeUrl: 'http://c.png' } } };
        render(<RetratoComMoldura ficha={ficha} img="a" />);
        expect(m.ultimaLista).toEqual(['http://c.png']);
        void personagens;
    });
    it('tamanho e bottom escalam (escala 0.5 -> 35px / -23px; minimo 14)', () => {
        const ficha = est({}, { classe: 'Saber' });
        const { container, rerender } = render(<RetratoComMoldura ficha={ficha} img="a" escala={0.5} />);
        let b = container.querySelector('.retrato-moldura-classe');
        expect(b.style.width).toBe('35px'); expect(b.style.height).toBe('35px');
        expect(b.style.bottom).toBe(`${Math.round(-45 * 0.5)}px`);
        rerender(<RetratoComMoldura ficha={ficha} img="a" escala={0.1} />);
        b = container.querySelector('.retrato-moldura-classe');
        expect(b.style.width).toBe('14px');
        rerender(<RetratoComMoldura ficha={est({ iconeTamanho: 100, iconeOffsetY: -10 }, { classe: 'Saber' })} img="a" escala={1} />);
        b = container.querySelector('.retrato-moldura-classe');
        expect(b.style.width).toBe('100px'); expect(b.style.bottom).toBe('-10px');
    });
    it('losango: borderWidth = max(1, round(tam/35)) e fonte do emoji = max(8, round(tam*0.4))', () => {
        const ficha = (t) => est({ iconeTamanho: t }, { classe: 'Saber' });
        const { container, rerender } = render(<RetratoComMoldura ficha={ficha(70)} img="a" escala={1} />);
        let los = container.querySelector('.retrato-moldura-classe-losango');
        expect(los.style.borderWidth).toBe('2px');
        expect(los.firstChild.style.fontSize).toBe('28px');
        rerender(<RetratoComMoldura ficha={ficha(70)} img="a" escala={0.1} />);
        los = container.querySelector('.retrato-moldura-classe-losango');
        expect(los.style.borderWidth).toBe('1px');
        expect(los.firstChild.style.fontSize).toBe('8px');
        rerender(<RetratoComMoldura ficha={ficha(175)} img="a" escala={1} />);
        los = container.querySelector('.retrato-moldura-classe-losango');
        expect(los.style.borderWidth).toBe('5px');
        expect(los.firstChild.style.fontSize).toBe('70px');
    });
    it('escala padrao 0.35: 70 -> 25px', () => {
        const { container } = render(<RetratoComMoldura ficha={est({}, { classe: 'Saber' })} img="a" />);
        expect(container.querySelector('.retrato-moldura-classe').style.width).toBe('25px');
    });
    it('ficha nula nao quebra', () => {
        const { container } = render(<RetratoComMoldura ficha={null} img="" />);
        expect(container.querySelector('.retrato-moldura-letra')).not.toBeNull();
    });
});
