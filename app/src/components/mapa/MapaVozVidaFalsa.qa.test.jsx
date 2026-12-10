import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { AvatarCardVoz } from './MapaVoz';
import { FATOR_EXIBICAO_VITAIS, getVitalMax } from '../../core/vitals';
import { calcularFatorMultiplicadorForca } from '../../core/poder';

vi.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('../../services/firebase-sync');

const stat = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const fichaBruno = (atual = 1000000) => ({ vida: { ...stat(1000000), atual }, poderes: [], passivas: [], inventario: [], condicoes: [] });
const ilusao = (efeitos) => ({
    id: 'i1', usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1,
    alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
    mapa: Object.fromEntries(efeitos.map((e, i) => [`v${i}`, { id: `v${i}`, tipo: 'vida', cena: 'default', criadoEm: 2 + i, ...e }])),
});
const fmt = (n) => `<<${n}>>`;
const base = (over = {}) => useStore.setState({
    meuNome: 'Alice', isMestre: false,
    personagens: { Alice: fichaBruno(), Bruno: fichaBruno(400000), Mestre1: { ...fichaBruno(), poderes: [{ id: 'p1', ativa: true }] } },
    cenario: { ativa: 'default', ilusoes: { i1: ilusao([{ quem: 'Bruno', pct: 50 }]) } }, ...over,
});
const real = (f) => fmt(Math.floor(Number(f.vida.atual) / FATOR_EXIBICAO_VITAIS));
const falsa = (f, pct) => fmt(Math.floor((getVitalMax('vida', f) * calcularFatorMultiplicadorForca(f, 'vida') * pct / 100) / FATOR_EXIBICAO_VITAIS));
const montar = (nome, ficha, isMe = false) => render(<AvatarCardVoz nome={nome} info={{}} ficha={ficha} isMe={isMe} isConnected={false} cardSize={200} fmt={fmt} />);
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false }); });

describe('AvatarCardVoz - vida falsa', () => {
    it('jogador enganado ve pct da Vida maxima', () => {
        base();
        const f = fichaBruno(400000);
        const { container } = montar('Bruno', f);
        expect(container.textContent).toContain(falsa(f, 50));
        expect(container.textContent).not.toContain(real(f));
    });
    it('pct 0 mostra zero para o enganado', () => {
        base({ cenario: { ativa: 'default', ilusoes: { i1: ilusao([{ quem: 'Bruno', pct: 0 }]) } } });
        const { container } = montar('Bruno', fichaBruno(400000));
        expect(container.textContent).toContain(fmt(0));
    });
    it('Mestre ve a Vida real', () => {
        base({ isMestre: true, meuNome: 'Mestre1' });
        const f = fichaBruno(400000);
        const { container } = montar('Bruno', f);
        expect(container.textContent).toContain(real(f));
    });
    it('Mestre que e o proprio meuNome Alice (isMestre true) ve real', () => {
        base({ isMestre: true });
        const f = fichaBruno(400000);
        const { container } = montar('Bruno', f);
        expect(container.textContent).toContain(real(f));
    });
    it('enganado ve a Vida falsa no proprio cartao', () => {
        base({ cenario: { ativa: 'default', ilusoes: { i1: ilusao([{ quem: 'Alice', pct: 10 }]) } } });
        const f = fichaBruno(777000);
        const { container } = montar('Alice', f, true);
        expect(container.textContent).not.toContain(real(f));
    });
    it('jogador nao enganado (fora de alvos) ve real', () => {
        base({ meuNome: 'Carla', personagens: { Carla: fichaBruno(), Bruno: fichaBruno(400000), Mestre1: { ...fichaBruno(), poderes: [{ id: 'p1', ativa: true }] } } });
        const f = fichaBruno(400000);
        const { container } = montar('Bruno', f);
        expect(container.textContent).toContain(real(f));
    });
    it('efeito de vida sobre outro participante nao afeta o cartao', () => {
        base({ cenario: { ativa: 'default', ilusoes: { i1: ilusao([{ quem: 'Dora', pct: 5 }]) } } });
        const f = fichaBruno(400000);
        const { container } = montar('Bruno', f);
        expect(container.textContent).toContain(real(f));
    });
    it('sem ilusoes no cenario ve real', () => {
        base({ cenario: { ativa: 'default' } });
        const f = fichaBruno(400000);
        const { container } = montar('Bruno', f);
        expect(container.textContent).toContain(real(f));
    });
    it('pct null/vazio e ignorado (ve real)', () => {
        base({ cenario: { ativa: 'default', ilusoes: { i1: ilusao([{ quem: 'Bruno', pct: null }, { quem: 'Bruno', pct: '', criadoEm: 9 }]) } } });
        const f = fichaBruno(400000);
        const { container } = montar('Bruno', f);
        expect(container.textContent).toContain(real(f));
    });
    it('sem ficha nao quebra com pct falso', () => {
        base();
        expect(() => montar('Bruno', undefined)).not.toThrow();
    });
});
