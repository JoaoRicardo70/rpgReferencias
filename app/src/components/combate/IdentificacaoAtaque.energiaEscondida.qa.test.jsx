import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import IdentificacaoAtaque from './IdentificacaoAtaque';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', async (importOriginal) => ({ ...(await importOriginal()), default: vi.fn() }));

let state;
const passivo = (...atributos) => ({ id: 1, nome: 'Olho', ativa: false, efeitosPassivos: atributos.map(atributo => ({ atributo, propriedade: 'base', valor: 1 })), efeitos: [] });
const dano = () => ({ tipo: 'dano', nome: 'Vilao', ts: Date.now(), alvoNome: 'Heroi', tipoAtaque: 'Físico', energiasUsadas: [], energiasEscondidas: ['aura'] });
function avisos(...atributos) {
    state = { feedCombate: [dano()], meuNome: 'Heroi', minhaFicha: { poderes: atributos.length ? [passivo(...atributos)] : [] }, adicionarAviso: vi.fn() };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    render(<IdentificacaoAtaque />);
    return state.adicionarAviso.mock.calls.map(c => c[0]);
}
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('IdentificacaoAtaque com energia escondida', () => {
    it('sem ver_energia_escondida: identifica como se nao houvesse energia', () => {
        const [t] = avisos('identificar_tipo_ataque', 'identificar_energia');
        expect(t).toContain('sem Energia');
        expect(t).toContain('ataque Físico');
        expect(t).not.toMatch(/aura/i);
    });
    it('sem nenhum efeito: nenhum aviso', () => {
        expect(avisos()).toEqual([]);
    });
    it('com ver_energia_escondida ja enxerga a Aura, sem precisar de outro efeito', () => {
        const [t] = avisos('ver_energia_escondida');
        expect(t).toContain('Aura (escondida)');
    });
});
