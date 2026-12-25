import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
}));

import RelicarioPanel from './RelicarioPanel';
import useStore from '../../stores/useStore';
import { irParaCapitulo } from './testeNavegacaoFicha';

const vital = (base, atual) => ({ base, nome: 'v', atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const montar = (inventario) => {
    useStore.setState({
        meuNome: 'Heroi', isMestre: false, personagens: {}, cenario: {}, adicionarAviso: vi.fn(),
        minhaFicha: {
            vida: vital(1e9, 1e6), mana: vital(1e8, 0), aura: vital(1e8, 0), chakra: vital(1e8, 0), corpo: vital(1e8, 0),
            poderes: [], ataquesElementais: [], inventario, notas: [],
            armaEspiritual: { nome: '', acessoArma: false, estadoAtivo: 'base', passivas: [], runas: [], formas: [], formasVerdadeiras: [] },
        },
    });
};
const irParaSuprimentos = (container) => irParaCapitulo('suprimentos', container);

afterEach(() => cleanup());
beforeEach(() => vi.clearAllMocks());

describe('RelicarioPanel > Suprimentos: Suporte do Consumivel', () => {
    it('consumivel mostra o editor de Cura/Energia/Buffs; mundano nao', () => {
        montar([{ id: 'c1', nome: 'Pocao', tipo: 'consumivel', quantidade: 1 }, { id: 'm1', nome: 'Corda', tipo: 'mundano', quantidade: 1 }]);
        const { container } = render(<RelicarioPanel />);
        irParaSuprimentos(container);
        expect(container.textContent).toContain('Mochila & Suprimentos');
        const editores = container.querySelectorAll('.descricoes-ataque-corpo, [aria-expanded]');
        expect(container.textContent.match(/Cura e Buffs|Cura\/Buffs|✨/g) || []).not.toHaveLength(0);
        // exatamente um editor (so o consumivel)
        expect(container.querySelectorAll('button[aria-expanded]').length).toBe(1);
        expect(editores.length).toBeGreaterThan(0);
    });
    it('so mundano: nenhum editor', () => {
        montar([{ id: 'm1', nome: 'Corda', tipo: 'mundano', quantidade: 1 }]);
        const { container } = render(<RelicarioPanel />);
        irParaSuprimentos(container);
        expect(container.querySelectorAll('button[aria-expanded]').length).toBe(0);
    });
    it('dois consumiveis: um editor para cada', () => {
        montar([{ id: 'c1', nome: 'A', tipo: 'consumivel' }, { id: 'c2', nome: 'B', tipo: 'consumivel' }]);
        const { container } = render(<RelicarioPanel />);
        irParaSuprimentos(container);
        expect(container.querySelectorAll('button[aria-expanded]').length).toBe(2);
    });
    it('abrir o editor mostra energia e usar gasta 1 (item com suporte salvo)', () => {
        montar([{ id: 'c1', nome: 'Pocao', tipo: 'consumivel', quantidade: 1, suporte: { restaura: { fixo: 50, energias: ['aura'] }, alvos: 'si', acao: 'nenhuma' } }]);
        const { container, getByText, getByLabelText, queryByLabelText } = render(<RelicarioPanel />);
        irParaSuprimentos(container);
        fireEvent.click(container.querySelector('button[aria-expanded]'));
        expect(getByLabelText('Energia fixa').value).toBe('50');
        expect(queryByLabelText('Como funciona')).toBeNull();
        fireEvent.click(getByText(/Usar Pocao/));
        expect(useStore.getState().minhaFicha.inventario[0].quantidade).toBe(0);
        expect(useStore.getState().minhaFicha.aura.atual).toBe(50000);
        expect(getByText(/Usar Pocao/).disabled).toBe(true);
    });
});
