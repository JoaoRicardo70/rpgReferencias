import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';
import { DURACAO_DO_DESABAMENTO } from '../../core/desabamento3D';

const h = vi.hoisted(() => ({ desab: [], montagens: 0, desmontagens: 0 }));
vi.mock('./Relevo3D', () => ({ default: () => null }));
vi.mock('./Desabamento3D', async () => {
    const React = await import('react');
    return {
        default: (p) => {
            h.desab.push(p);
            React.useEffect(() => { h.montagens += 1; return () => { h.desmontagens += 1; }; }, []);
            return <div data-testid="desabamento" data-id={p.efeito?.id} />;
        },
    };
});
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div>{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div> }));

beforeEach(() => { vi.useFakeTimers(); h.desab.length = 0; h.montagens = 0; h.desmontagens = 0; vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const CENA = { escala: 1.5, obstaculos: { '1_1': { t: 'duro', h: 12 }, '3_3': { t: 'leve', h: 6 } } };
const CENA_ESCOMBROS = { escala: 1.5, obstaculos: { '1_1': { t: 'escombros' }, '3_3': { t: 'leve', h: 6 } } };
const props = { mapSize: 30, moverJogador: () => {}, mapUrl: '', inspecionarToken: () => {}, tokens: [], cena: CENA };
const montar = (extra = {}) => {
    const el = (e) => <Tabuleiro3D {...props} {...e} />;
    const r = render(el(extra));
    return { ...r, atualizar: (e) => r.rerender(el({ ...extra, ...e })) };
};
const ARREMESSO = { id: 'arr-1', quebradas: [[1, 1]], impacto: [1, 1], destino: [2, 2, 3] };
const qtd = (c) => c.querySelectorAll('[data-testid="desabamento"]').length;
const avancar = (ms) => act(() => { vi.advanceTimersByTime(ms); });

describe('Tabuleiro3D - desabamentos', () => {
    it('sem arremesso nada monta', () => {
        const { container } = montar();
        expect(qtd(container)).toBe(0);
    });
    it('um arremesso novo com casas quebradas monta um desabamento com o efeito e a função estruturaDe', () => {
        const { container, atualizar } = montar();
        atualizar({ arremesso: ARREMESSO });
        expect(qtd(container)).toBe(1);
        const p = h.desab.at(-1);
        expect(p.efeito).toBe(ARREMESSO);
        expect(typeof p.estruturaDe).toBe('function');
    });
    it('some depois de DURACAO_DO_DESABAMENTO (mesmo se o efeito do arremesso já saiu) e não antes', () => {
        const { container, atualizar } = montar();
        atualizar({ arremesso: ARREMESSO });
        avancar(DURACAO_DO_DESABAMENTO * 1000 - 1);
        expect(qtd(container)).toBe(1);
        atualizar({ arremesso: null }); // o efeito do 2D/3D acaba antes (2,5 s)
        expect(qtd(container)).toBe(1);
        avancar(1);
        expect(qtd(container)).toBe(0);
        expect(h.desmontagens).toBe(1);
    });
    it('cratera (jogado no chão) sem quebradas também monta', () => {
        const { container, atualizar } = montar();
        atualizar({ arremesso: { id: 'c', quebradas: [], impacto: [4, 5], destino: [4, 5, 0] } });
        expect(qtd(container)).toBe(1);
    });
    it('sem casas quebradas e sem cratera: nada monta e nenhum timer fica pendente', () => {
        const { container, atualizar } = montar();
        const antes = vi.getTimerCount(); // timers de outras partes do tabuleiro (ex.: textura da paisagem)
        atualizar({ arremesso: { id: 'n', quebradas: [], impacto: [4, 5], destino: [4, 6, 2] } });
        expect(qtd(container)).toBe(0);
        expect(vi.getTimerCount()).toBeLessThanOrEqual(antes);
        atualizar({ arremesso: { id: 'n2', impacto: null } });
        expect(qtd(container)).toBe(0);
    });
    it('cego (escuro): nada monta, mesmo com quebradas; e nenhum timer', () => {
        const { container, atualizar } = montar({ escuro: true });
        const antes = vi.getTimerCount();
        atualizar({ arremesso: ARREMESSO });
        expect(qtd(container)).toBe(0);
        expect(vi.getTimerCount()).toBeLessThanOrEqual(antes);
    });
    it('ficar cego com um desabamento em andamento esconde o desabamento', () => {
        const { container, atualizar } = montar();
        atualizar({ arremesso: ARREMESSO });
        expect(qtd(container)).toBe(1);
        atualizar({ arremesso: ARREMESSO, escuro: true });
        expect(qtd(container)).toBe(0);
    });
    it('re-render com o mesmo id não duplica nem reinicia o timer', () => {
        const { container, atualizar } = montar();
        atualizar({ arremesso: ARREMESSO });
        avancar(4000);
        atualizar({ arremesso: { ...ARREMESSO } }); // mesmo id, outro objeto
        atualizar({ arremesso: ARREMESSO, tokens: [{ nome: 'A', x: 1, y: 1, z: 0, cor: '#0f0' }] });
        expect(qtd(container)).toBe(1);
        expect(h.montagens).toBe(1);
        avancar(2000);
        expect(qtd(container)).toBe(0);
    });
    it('dois arremessos em sequência: cada um vive o seu tempo', () => {
        const { container, atualizar } = montar();
        atualizar({ arremesso: ARREMESSO });
        avancar(3000);
        atualizar({ arremesso: { ...ARREMESSO, id: 'arr-2', quebradas: [[3, 3]] } });
        expect(qtd(container)).toBe(2);
        avancar(3000);
        expect(qtd(container)).toBe(1);
        expect(container.querySelector('[data-testid="desabamento"]').getAttribute('data-id')).toBe('arr-2');
        avancar(3000);
        expect(qtd(container)).toBe(0);
    });
    it('ao desmontar o tabuleiro os timers são limpos (nenhum setState depois)', () => {
        const { atualizar, unmount } = montar();
        const antes = vi.getTimerCount();
        atualizar({ arremesso: ARREMESSO });
        expect(vi.getTimerCount()).toBeGreaterThan(antes);
        unmount();
        expect(vi.getTimerCount()).toBeLessThanOrEqual(antes);
        const avisos = vi.spyOn(console, 'error');
        avisos.mockClear();
        expect(() => avancar(DURACAO_DO_DESABAMENTO * 1000 + 100)).not.toThrow();
        // nada de "state update on an unmounted component" depois de desmontar
        expect(avisos.mock.calls.some(c => String(c[0]).includes('unmounted'))).toBe(false);
    });
    it('arremesso já ativo na primeira renderização também desaba', () => {
        const { container } = montar({ arremesso: ARREMESSO });
        expect(qtd(container)).toBe(1);
    });
    it('estruturaDe devolve o bloco em pé da casa; null onde não houve', () => {
        const { atualizar } = montar();
        atualizar({ arremesso: ARREMESSO });
        const { estruturaDe } = h.desab.at(-1);
        const bloco = estruturaDe(1, 1);
        expect(bloco).toBeTruthy();
        expect(bloco.forma).not.toBe('escombros');
        expect(bloco.altura).toBeGreaterThan(0);
        expect(estruturaDe(20, 20)).toBeNull();
    });
    it('usa o último bloco em pé mesmo que o relevo já mostre escombros na casa', () => {
        const { atualizar } = montar(); // 1_1 em pé (duro, h 12)
        atualizar({ cena: CENA_ESCOMBROS }); // o relevo já virou escombros...
        atualizar({ cena: CENA_ESCOMBROS, arremesso: ARREMESSO }); // ...quando o efeito chega
        const { estruturaDe } = h.desab.at(-1);
        const bloco = estruturaDe(1, 1);
        expect(bloco).toBeTruthy();
        expect(bloco.forma).not.toBe('escombros');
        expect(bloco.altura).toBeGreaterThan(1);
    });
    it('escombros nunca sobrescrevem o bloco guardado; casa só com escombros desde o início = null', () => {
        const { atualizar } = montar({ cena: CENA_ESCOMBROS });
        atualizar({ cena: CENA_ESCOMBROS, arremesso: ARREMESSO });
        expect(h.desab.at(-1).estruturaDe(1, 1)).toBeNull();
        expect(h.desab.at(-1).estruturaDe(3, 3)).toBeTruthy();
    });
    it('o bloco guardado muda quando o relevo muda para outra estrutura em pé', () => {
        const { atualizar } = montar();
        const outra = { escala: 1.5, obstaculos: { '1_1': { t: 'leve', h: 3 } } };
        atualizar({ cena: outra, arremesso: ARREMESSO });
        const b = h.desab.at(-1).estruturaDe(1, 1);
        expect(b.altura).toBeLessThan(5);
    });
    it('arremesso com quebradas inválidas (texto) não quebra o tabuleiro', () => {
        const { container, atualizar } = montar();
        expect(() => atualizar({ arremesso: { id: 'x', quebradas: 'zz', impacto: 'zz' } })).not.toThrow();
        expect(qtd(container)).toBe(0);
    });
});
