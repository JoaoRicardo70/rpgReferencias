import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import IlusaoAviso from './IlusaoAviso';
import useStore from '../../stores/useStore';

const il = (estado, extra = {}) => ({ id: 'i1', usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 0, sentidos: ['visao', 'audicao'], alvos: [{ nome: 'Naruto', estado, cd: 10 }], ...extra });
const preparar = ({ estado = 'detectada', ativa = true, isMestre = false, meuNome = 'Naruto', ilusao } = {}) => useStore.setState({
    isMestre, meuNome,
    personagens: { Itachi: { poderes: [{ id: 'p1', nome: 'Tsukuyomi', ativa }] } },
    cenario: { ilusoes: { i1: ilusao || il(estado) } },
});
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, meuNome: '', personagens: {}, cenario: {} }); });

describe('IlusaoAviso', () => {
    it.each(['oculta', 'pendente', 'quebrada', 'resistiu'])('jogador nao ve nada com alvo %s', (estado) => {
        preparar({ estado });
        expect(render(<IlusaoAviso />).container.innerHTML).toBe('');
    });
    it('jogador ve o aviso com detectada e Poder ligado', () => {
        preparar();
        const { getByRole } = render(<IlusaoAviso />);
        expect(getByRole('status').textContent).toMatch(/errado/);
    });
    it('some se o Poder for desligado (reativo)', () => {
        preparar();
        const { container } = render(<IlusaoAviso />);
        expect(container.innerHTML).not.toBe('');
        React.act(() => useStore.setState({ personagens: { Itachi: { poderes: [{ id: 'p1', ativa: false }] } } }));
        expect(container.innerHTML).toBe('');
    });
    it('aparece quando o alvo passa de oculta a detectada (reativo)', () => {
        preparar({ estado: 'oculta' });
        const { container } = render(<IlusaoAviso />);
        expect(container.innerHTML).toBe('');
        React.act(() => useStore.setState({ cenario: { ilusoes: { i1: il('detectada') } } }));
        expect(container.innerHTML).not.toBe('');
    });
    it('Mestre nunca ve', () => {
        preparar({ isMestre: true });
        expect(render(<IlusaoAviso />).container.innerHTML).toBe('');
    });
    it('outro jogador (nao alvo) nao ve; sem nome nao ve', () => {
        preparar({ meuNome: 'Sakura' });
        expect(render(<IlusaoAviso />).container.innerHTML).toBe('');
        cleanup();
        preparar({ meuNome: '' });
        expect(render(<IlusaoAviso />).container.innerHTML).toBe('');
    });
    it('texto nao vaza usuario, poder nem sentidos', () => {
        preparar();
        const t = render(<IlusaoAviso />).container.textContent;
        ['Itachi', 'Tsukuyomi', 'Visão', 'Audição', 'visao', 'audicao', 'Rank', 'Naruto'].forEach(s => expect(t).not.toContain(s));
    });
    it('varias ilusoes mostram contagem; alvos em formato mapa tambem funcionam', () => {
        preparar({ ilusao: il('detectada', { alvos: { Naruto: { nome: 'Naruto', estado: 'detectada', cd: 8 } } }) });
        useStore.setState({ cenario: { ilusoes: {
            i1: il('detectada', { alvos: { Naruto: { nome: 'Naruto', estado: 'detectada', cd: 8 } } }),
            i2: il('detectada', { id: 'i2' }),
        } } });
        const { container } = render(<IlusaoAviso />);
        expect(container.textContent).toContain('(2 ilusões)');
    });
    it('sem cenario/ilusoes nao quebra', () => {
        useStore.setState({ isMestre: false, meuNome: 'Naruto', cenario: null, personagens: null });
        expect(render(<IlusaoAviso />).container.innerHTML).toBe('');
    });
});
