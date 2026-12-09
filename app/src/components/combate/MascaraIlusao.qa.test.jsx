import React from 'react';
import { render, cleanup, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider } from './DefesaFormContext';
import { DefesaSofrerDanoBox } from './DefesaSubComponents';
import IdentificacaoAtaque from './IdentificacaoAtaque';
import useStore from '../../stores/useStore';

vi.mock('../../services/firebase-sync');

const ficha = (extra = {}) => ({ iniciativa: 10, posicoes: { default: { x: 1, y: 1 } }, poderes: [], passivas: [], inventario: [], condicoes: [], ...extra });
const olho = { id: 7, nome: 'Olho', ativa: false, efeitosPassivos: [{ atributo: 'identificar_tipo_ataque', propriedade: 'base', valor: 1 }], efeitos: [] };
const ilusao = { id: 'i1', usuario: 'Mestre1', poderId: 'p1', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }], mapa: { e1: { id: 'e1', tipo: 'esconder', quem: 'Bruno', cena: 'default' } } };
function preparar(over = {}) {
    useStore.setState({
        meuNome: 'Alice', fichaDono: 'Alice', isMestre: false, mesaId: 'm', divisorPoderMesa: 1, adicionarAviso: vi.fn(), avisosAcao: [],
        minhaFicha: ficha({ poderes: [olho] }),
        personagens: { Alice: ficha(), Bruno: ficha(), Carla: ficha(), Mestre1: ficha({ poderes: [{ id: 'p1', ativa: true }] }) },
        feedCombate: [{ tipo: 'dano', nome: 'Bruno', ts: Date.now() + 10, dano: 10, tipoAtaque: 'Fisico', energiasUsadas: [] }],
        cenario: { ativa: 'default', ilusoes: { i1: ilusao } }, ...over,
    });
}
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, cenario: {}, feedCombate: [] }); });

describe('Quem atacou? (DefesaSubComponents)', () => {
    const montar = () => render(<DefesaFormProvider><DefesaSofrerDanoBox /></DefesaFormProvider>);
    it('enganado: nem a opcao de ultimo ataque nem a lista citam o escondido', () => {
        preparar();
        montar();
        const sel = screen.getByLabelText('Quem atacou?');
        const textos = [...sel.querySelectorAll('option')].map(o => o.textContent);
        expect(textos.join('|')).not.toContain('Bruno');
        expect(textos.some(t => t.includes('alguém'))).toBe(true);
        expect(textos.join('|')).toContain('Carla');
        expect(document.body.textContent).not.toContain('Bruno');
    });
    it('jogador nao enganado ve o nome', () => {
        preparar({ meuNome: 'Carla', fichaDono: 'Carla', minhaFicha: ficha(), cenario: { ativa: 'default', ilusoes: { i1: ilusao } } });
        montar();
        expect(document.body.textContent).toContain('Bruno');
    });
    it('Mestre ve o nome', () => {
        preparar({ isMestre: true });
        montar();
        expect(document.body.textContent).toContain('Bruno');
    });
});

describe('IdentificacaoAtaque (toast)', () => {
    const feed = () => [{ tipo: 'dano', nome: 'Bruno', ts: Date.now() + 5, alvoNome: 'Alice', tipoAtaque: 'Elemental (Fogo)', energiasUsadas: [] }];
    it('enganado: o toast diz "alguem", nao Bruno', () => {
        preparar({ feedCombate: [] });
        render(<IdentificacaoAtaque />);
        act_(() => useStore.setState({ feedCombate: feed() }));
        const textos = useStore.getState().adicionarAviso.mock.calls.map(c => c[0]);
        expect(textos).toHaveLength(1);
        expect(textos[0]).not.toContain('Bruno');
        expect(textos[0]).toContain('alguém');
    });
    it('nao enganado: o toast cita Bruno', () => {
        preparar({ feedCombate: [], meuNome: 'Carla', fichaDono: 'Carla', minhaFicha: ficha({ poderes: [olho] }) });
        render(<IdentificacaoAtaque />);
        act_(() => useStore.setState({ feedCombate: [{ ...feed()[0], alvoNome: 'Carla' }] }));
        const textos = useStore.getState().adicionarAviso.mock.calls.map(c => c[0]);
        expect(textos[0]).toContain('Bruno');
    });
});
import { act } from '@testing-library/react';
function act_(fn) { act(fn); }
