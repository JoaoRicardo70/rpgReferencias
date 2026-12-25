import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import useStore from '../../stores/useStore';
import AuraTurnoEditor from './AuraTurnoEditor';
import BotaoDetonar from './BotaoDetonar';
import { detonarAura } from '../../services/auraTurno';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(),
}));
vi.mock('../../services/auraTurno', () => ({ detonarAura: vi.fn(() => ({ ok: true })) }));

const item = (extra = {}) => ({ id: 'h1', nome: 'Bolha', categoria: 'habilidade', ...extra });
const Envoltorio = () => { const poder = useStore(s => s.minhaFicha.poderes[0]); return <AuraTurnoEditor poder={poder} />; };
const montar = (poder, cen = { ativa: 'c1' }) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, poderes: [poder] }, personagens: {}, cenario: cen });
    return render(<Envoltorio />);
};
const salvo = () => useStore.getState().minhaFicha.poderes[0].auraTurno;
const abrir = () => fireEvent.click(screen.getByRole('button', { name: /aura por turno/i }));
const muda = (rotulo, v) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: v } });
const marcarFixa = () => fireEvent.click(screen.getByLabelText(/Fica parada/));
const salvar = () => fireEvent.click(screen.getByText('Salvar aura'));
const comDano = () => { fireEvent.click(screen.getByRole('button', { name: /Efeitos automáticos/ })); muda('Dano da Habilidade', '300'); };

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('AuraTurnoEditor: area fixa', () => {
    it('campos novos so aparecem com a caixa marcada', () => {
        montar(item()); abrir();
        expect(screen.queryByLabelText(/Onde abre/)).toBeNull();
        marcarFixa();
        expect(screen.getByLabelText(/Onde abre/)).toBeTruthy();
        expect(screen.queryByLabelText(/Detonar gasta/)).toBeNull();
        muda(/Quando age/, 'detonar');
        expect(screen.getByLabelText(/Detonar gasta/)).toBeTruthy();
    });
    it('fixa sem efeito salva como marcador', () => {
        montar(item()); abrir(); marcarFixa(); salvar();
        expect(salvo()).toEqual({ raio: 3, alvos: 'inimigos', fixa: true });
        expect(screen.getByText(/só marca o lugar/)).toBeTruthy();
    });
    it('salva e reabre onde, turnos, detonar e acao', () => {
        montar(item()); abrir(); marcarFixa();
        muda(/Onde abre/, 'alvo'); muda(/Dura quantas rodadas/, '1d4+1'); muda(/Quando age/, 'detonar'); muda(/Detonar gasta/, 'bonus');
        comDano(); salvar();
        expect(salvo()).toMatchObject({ fixa: true, onde: 'alvo', turnos: '1d4+1', age: 'detonar', acaoDetonar: 'bonus' });
        abrir();
        expect(screen.getByLabelText(/Fica parada/).checked).toBe(true);
        expect(screen.getByLabelText(/Onde abre/).value).toBe('alvo');
        expect(screen.getByLabelText(/Dura quantas rodadas/).value).toBe('1d4+1');
        expect(screen.getByLabelText(/Quando age/).value).toBe('detonar');
        expect(screen.getByLabelText(/Detonar gasta/).value).toBe('bonus');
        salvar();
        expect(salvo()).toMatchObject({ fixa: true, onde: 'alvo', turnos: '1d4+1', age: 'detonar', acaoDetonar: 'bonus' });
    });
    it('salva e reabre "ao abrir"', () => {
        montar(item()); abrir(); marcarFixa(); muda(/Quando age/, 'abrir'); comDano(); salvar();
        expect(salvo().aoAbrir).toBe(true);
        abrir();
        expect(screen.getByLabelText(/Quando age/).value).toBe('abrir');
        muda(/Quando age/, 'turno'); salvar();
        expect(salvo()).not.toHaveProperty('aoAbrir');
    });
    it('desmarcar a caixa descarta os campos novos', () => {
        montar(item({ auraTurno: { raio: 3, fixa: true, onde: 'alvo', turnos: '2', aoAbrir: true, efeitos: { dano: { valor: '10' } } } }));
        abrir(); marcarFixa(); salvar();
        expect(Object.keys(salvo()).sort()).toEqual(['alvos', 'efeitos', 'raio']);
    });
    it.each([['abc'], ['0'], ['-1'], ['1d1']])('duracao invalida %j mostra erro e nao salva', (v) => {
        montar(item()); abrir(); marcarFixa(); muda(/Dura quantas rodadas/, v); salvar();
        expect(screen.getByRole('alert').textContent).toMatch(/Duração inválida/);
        expect(salvo()).toBeUndefined();
    });
    it('selo: esperando o Mapa, aberta com rodadas que faltam', () => {
        const aura = { raio: 3, fixa: true, turnos: '3' };
        montar(item({ ativa: true, auraTurno: aura }));
        expect(screen.getByText('Esperando o seu personagem no Mapa')).toBeTruthy();
        cleanup();
        montar(item({ ativa: true, auraTurno: aura, auraNoChao: { cenaId: 'c1', rodada: 2, turnos: 3 } }), { ativa: 'c1', combates: { c1: { ativo: true, rodada: 3 } } });
        expect(screen.getByText('Aberta: faltam 2 rodada(s)')).toBeTruthy();
    });
});

describe('BotaoDetonar', () => {
    const poder = (extra = {}, aura = {}) => item({ ativa: true, auraTurno: { raio: 3, fixa: true, age: 'detonar', efeitos: { dano: { valor: '10' } }, ...aura }, auraNoChao: { cenaId: 'c1' }, ...extra });
    it.each([
        ['desligado', poder({ ativa: false })], ['sem lugar', poder({ auraNoChao: undefined })], ['nao detona', poder({}, { age: undefined })], ['sem poder', null],
    ])('nao aparece: %s', (_n, p) => {
        const { container } = render(<BotaoDetonar poder={p} />);
        expect(container.querySelector('button')).toBeNull();
    });
    it('mostra o custo, chama com o meu nome e mostra o motivo da recusa', () => {
        useStore.setState({ meuNome: 'Heroi', minhaFicha: { poderes: [] } });
        detonarAura.mockReturnValueOnce({ ok: false, motivo: 'Sem Ação para detonar.' });
        render(<BotaoDetonar poder={poder({}, { acaoDetonar: 'padrao' })} />);
        const b = screen.getByRole('button', { name: 'Detonar Bolha' });
        expect(b.textContent).toContain('(Ação)');
        fireEvent.click(b);
        expect(detonarAura).toHaveBeenCalledWith('h1', 'Heroi');
        expect(screen.getByRole('alert').textContent).toBe('Sem Ação para detonar.');
        fireEvent.click(b);
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
