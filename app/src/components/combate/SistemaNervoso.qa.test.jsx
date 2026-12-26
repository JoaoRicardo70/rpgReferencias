// QA: painéis do Sistema Nervoso (privacidade e botões), editor de Instinto do Grimório e o começo do turno.
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import useStore from '../../stores/useStore';
import SistemaNervoso, { contarNervos } from './SistemaNervoso';
import DesvioNervoso from './DesvioNervoso';
import InstintoEditor from '../poderes/InstintoEditor';
import { aplicarInicioDeTurno } from '../mapa/MapaFormContext';

const salvar = vi.fn();
vi.mock('../Ficha Def/FichaAlvoContext', async () => {
    const { default: store } = await import('../../stores/useStore');
    return {
        useFichaAtiva: () => ({ updateFicha: (cb) => store.getState().updateFicha(cb) }),
        useCallSaveAtivo: () => salvar,
        useFichaAlvoContexto: () => null,
        FichaAlvoProvider: ({ children }) => children,
    };
});

const ef = (atributo, valor = 1) => ({ atributo, propriedade: 'base', valor });
const forma = () => ({ id: 'forma', nome: 'Forma Raio', ativa: true, efeitos: [ef('sistema_nervoso', 3)] });
const instinto = () => ({ id: 'inst', nome: 'Instinto', ativa: true, tipoInstinto: 'superior', efeitos: [ef('instinto_superior', 2)] });
const ficha = (over = {}) => ({ iniciativa: 10, poderes: [], passivas: [], inventario: [], combate: {}, ...over });
const lig = (n, over = {}) => ({ dono: 'Heroi', n, lado: 'aliados', ...over });
const heroi = () => ficha({ poderes: [forma(), instinto()], combate: { sistemaNervoso: { dono: 'Heroi', marco: 'k0' } } });
const cenario = (ocultos) => ({ ativa: 'default', lista: { default: {} }, tokensOcultos: ocultos, combates: { default: { ativo: true, rodada: 2 } } });
function preparar(fichas, { ocultos = [], meuNome = 'Heroi', isMestre = false } = {}) {
    const personagens = { ...fichas }; delete personagens[meuNome];
    useStore.setState({ meuNome, isMestre, mesaId: 'm', minhaFicha: fichas[meuNome], personagens, cenario: cenario(ocultos), feedCombate: [] });
}
const tudoVisivel = (c) => c.innerHTML;

beforeEach(() => { localStorage.clear(); salvar.mockClear(); });
afterEach(cleanup);

describe('painel do Sistema Nervoso', () => {
    const fichas = () => ({ Heroi: heroi(), Vilao: ficha({ isNPC: true, poderes: [instinto()], combate: { nervos: { Heroi: lig(2) } } }), Goblin: ficha({ isNPC: true }) });
    it('jogador dono vê o alvo e os comandos até o grau que tem', () => {
        const f = fichas(); preparar(f);
        render(<SistemaNervoso fichas={f} meuNome="Heroi" isMestre={false} />);
        expect(screen.getByLabelText('2 de 3 Nervos')).toBeTruthy();
        expect(screen.getByRole('button', { name: /Braço Morto/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Passo Forçado/ })).toBeNull();
    });
    it('[privacidade] alvo oculto não aparece pelo nome', () => {
        const f = fichas(); preparar(f, { ocultos: ['Vilao'] });
        const { container } = render(<SistemaNervoso fichas={f} meuNome="Heroi" isMestre={false} />);
        expect(tudoVisivel(container)).not.toContain('Vilao');
    });
    it('[privacidade] ligado não lê o nome do dono oculto', () => {
        const f = fichas(); preparar(f, { ocultos: ['Heroi'], meuNome: 'Vilao' });
        const { container } = render(<SistemaNervoso fichas={f} meuNome="Vilao" isMestre={false} />);
        expect(screen.getByRole('button', { name: /Expulsar/ })).toBeTruthy();
        expect(tudoVisivel(container)).not.toContain('Heroi');
    });
    it('ficha nula e combate ausente não quebram', () => {
        const f = { Heroi: heroi(), Nulo: null, Vazio: {}, Ruim: { combate: { nervos: 'x' } } };
        preparar(f);
        expect(() => contarNervos(f, { meuNome: 'Heroi', isMestre: false })).not.toThrow();
        expect(() => render(<SistemaNervoso fichas={f} meuNome="Heroi" isMestre={false} />)).not.toThrow();
    });
});

describe('barra do golpe (DesvioNervoso)', () => {
    const fichas = () => ({ Heroi: heroi(), Vilao: ficha({ isNPC: true, combate: { nervos: { Heroi: lig(3) } } }), Aliado: ficha({ combate: { nervos: { Heroi: lig(1, { aliado: true }) } } }) });
    const pedido = { id: 'p1', atacante: 'Vilao', alvos: ['Aliado'], escolhas: {} };
    const montar = (ocultos) => {
        preparar(fichas(), { ocultos });
        useStore.setState({ feedCombate: [{ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos: ['Aliado'] } }] });
        return render(<DesvioNervoso pedido={pedido} faltam={['Aliado']} />);
    };
    it('mostra desviar (3 Nervos) e mover o aliado', () => {
        montar([]);
        expect(screen.getByRole('button', { name: /Desviar/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Esquivar/ })).toBeTruthy();
    });
    it('[privacidade] atacante com token oculto: o painel do jogador não mostra o nome', () => {
        const { container } = montar(['Vilao']);
        expect(tudoVisivel(container)).not.toContain('Vilao');
    });
});

describe('InstintoEditor (Grimório)', () => {
    const atual = () => useStore.getState().minhaFicha.poderes[0];
    function Editor() { const p = useStore(s => s.minhaFicha.poderes[0]); return <InstintoEditor poder={p} />; }
    it('marca, troca e desmarca', () => {
        useStore.setState({ meuNome: 'Heroi', minhaFicha: ficha({ poderes: [{ id: 1, nome: 'P' }] }) });
        render(<Editor />);
        fireEvent.click(screen.getByRole('button', { name: /É um Instinto\?/ }));
        const sel = screen.getByRole('combobox');
        fireEvent.change(sel, { target: { value: 'superior' } });
        expect(atual().tipoInstinto).toBe('superior');
        fireEvent.change(sel, { target: { value: 'bestial' } });
        expect(atual().tipoInstinto).toBe('bestial');
        expect(screen.getByRole('button', { name: /Instinto Bestial/ })).toBeTruthy();
        fireEvent.change(sel, { target: { value: '' } });
        expect('tipoInstinto' in atual()).toBe(false);
        expect(salvar).toHaveBeenCalledTimes(3);
    });
    it('poder nulo ou de uso direto não mostra nada', () => {
        expect(render(<InstintoEditor poder={null} />).container.innerHTML).toBe('');
        expect(render(<InstintoEditor poder={{ id: 1, uso: 'direto' }} />).container.innerHTML).toBe('');
    });
});

describe('começo do turno', () => {
    it('as Ações cortadas continuam cortadas depois da restauração do turno, uma vez só', () => {
        useStore.setState({ personagens: {}, cenario: cenario([]) });
        const f = ficha({ combate: { acoesCortadas: { bonus: true, reacao: true } } });
        const r = aplicarInicioDeTurno(f, 'Vilao');
        expect(f.acoes.bonus.atual).toBe(0);
        expect(f.acoes.reacao.atual).toBe(0);
        expect(r.gatilhos.caminhos).toContain('combate/acoesCortadas');
        aplicarInicioDeTurno(f, 'Vilao');
        expect(f.acoes.bonus.atual).toBeGreaterThan(0);
    });
    it('dono paga a Aura no turno dele; sem Aura marca para soltar', () => {
        useStore.setState({ cenario: cenario([]), personagens: { Vilao: ficha({ combate: { nervos: { Heroi: lig(3) } } }) } });
        const f = { ...heroi(), aura: { base: 1000000, atual: 0 } };
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.combate.sistemaNervoso.semAura).toBe(true);
        expect(r.gatilhos.caminhos).toContain('combate/sistemaNervoso');
    });
});
