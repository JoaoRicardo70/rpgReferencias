import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import IlusaoSentidos from './IlusaoSentidos';
import useStore from '../../stores/useStore';

const msg = (id, texto, criadoEm, sentido = 'audicao') => ({ id, texto, sentido, criadoEm });
const il = (estado, mensagens, extra = {}) => ({ id: 'i1', usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 0, sentidos: ['visao'], alvos: [{ nome: 'Naruto', estado, cd: 10 }], mensagens, ...extra });
const M1 = { m1: msg('m1', 'Um vento frio passa', 1) };
const preparar = ({ estado = 'oculta', ativa = true, isMestre = false, meuNome = 'Naruto', mensagens = M1, ilusao } = {}) => useStore.setState({
    isMestre, meuNome,
    personagens: { Itachi: { poderes: [{ id: 'p1', nome: 'Tsukuyomi', ativa }] } },
    cenario: { ilusoes: { i1: ilusao || il(estado, mensagens) } },
});
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, meuNome: '', personagens: {}, cenario: {} }); });

describe('IlusaoSentidos', () => {
    it.each(['oculta', 'detectada'])('alvo %s ve "Sentido: texto" sem indicar ilusao', (estado) => {
        preparar({ estado });
        const { container } = render(<IlusaoSentidos />);
        expect(container.textContent).toContain('👂 Audição: Um vento frio passa');
        ['ilusão', 'ilusao', 'Genjutsu', 'Itachi', 'Tsukuyomi', 'falso', 'errado'].forEach(s => expect(container.textContent.toLowerCase()).not.toContain(s.toLowerCase()));
    });
    it.each(['pendente', 'quebrada', 'resistiu'])('alvo %s nao ve nada', (estado) => {
        preparar({ estado });
        expect(render(<IlusaoSentidos />).container.innerHTML).toBe('');
    });
    it('outro jogador, sem nome e Mestre nao veem', () => {
        preparar({ meuNome: 'Sakura' });
        expect(render(<IlusaoSentidos />).container.innerHTML).toBe('');
        cleanup();
        preparar({ meuNome: '' });
        expect(render(<IlusaoSentidos />).container.innerHTML).toBe('');
        cleanup();
        preparar({ isMestre: true });
        expect(render(<IlusaoSentidos />).container.innerHTML).toBe('');
    });
    it('Poder desligado => nada; reativo ao ligar/desligar', () => {
        preparar({ ativa: false });
        const { container } = render(<IlusaoSentidos />);
        expect(container.innerHTML).toBe('');
        React.act(() => useStore.setState({ personagens: { Itachi: { poderes: [{ id: 'p1', ativa: true }] } } }));
        expect(container.textContent).toContain('Um vento frio');
        React.act(() => useStore.setState({ personagens: { Itachi: { poderes: [{ id: 'p1', ativa: false }] } } }));
        expect(container.innerHTML).toBe('');
    });
    it('sem mensagens nada e renderizado', () => {
        preparar({ mensagens: null });
        expect(render(<IlusaoSentidos />).container.innerHTML).toBe('');
    });
    it('mostra no maximo 3, as mais recentes, em ordem', () => {
        const mensagens = {};
        for (let i = 1; i <= 5; i++) mensagens[`m${i}`] = msg(`m${i}`, `texto${i}`, i);
        preparar({ mensagens });
        const { container } = render(<IlusaoSentidos />);
        const itens = [...container.querySelectorAll('.ilusao-sentido')].map(n => n.textContent);
        expect(itens).toHaveLength(3);
        expect(itens[0]).toContain('texto3');
        expect(itens[2]).toContain('texto5');
    });
    it('botao dispensar remove so aquela e a mais antiga nao volta', () => {
        const mensagens = {};
        for (let i = 1; i <= 4; i++) mensagens[`m${i}`] = msg(`m${i}`, `texto${i}`, i);
        preparar({ mensagens });
        const { container, getAllByLabelText } = render(<IlusaoSentidos />);
        fireEvent.click(getAllByLabelText('Dispensar')[1]); // texto3
        const t = container.textContent;
        expect(t).not.toContain('texto3');
        expect(t).toContain('texto2');
        expect(t).toContain('texto4');
        expect(t).toContain('texto2');
    });
    it('dispensar a ultima some o bloco todo', () => {
        preparar();
        const { container, getByLabelText } = render(<IlusaoSentidos />);
        fireEvent.click(getByLabelText('Dispensar'));
        expect(container.innerHTML).toBe('');
    });
    it('mensagens de ilusoes diferentes coexistem com ids distintos', () => {
        preparar();
        useStore.setState({ cenario: { ilusoes: {
            i1: il('oculta', { m1: msg('m1', 'A', 1) }),
            i2: il('oculta', { m1: msg('m1', 'B', 2, 'visao') }, { id: 'i2' }),
        } } });
        const { container } = render(<IlusaoSentidos />);
        expect(container.querySelectorAll('.ilusao-sentido')).toHaveLength(2);
    });
});
