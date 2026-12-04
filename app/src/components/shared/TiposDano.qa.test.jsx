import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import TiposDanoSelecao from './TiposDanoSelecao';
import TiposDanoEditor from './TiposDanoEditor';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso, salvarFichaAlvoSilencioso } from '../../services/firebase-sync';
import { TIPOS_DANO } from '../../core/tiposDano';

vi.mock('../../services/firebase-sync', async (importOriginal) => ({
    ...(await importOriginal()),
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

const base = useStore.getState();
beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());
const chip = (n) => screen.getByRole('button', { name: new RegExp(n) });

describe('TiposDanoSelecao', () => {
    it('mostra os 7 tipos; botoes nao submetem formulario', () => {
        render(<TiposDanoSelecao valor={undefined} aoMudar={() => {}} />);
        const b = screen.getAllByRole('button');
        expect(b).toHaveLength(TIPOS_DANO.length);
        b.forEach(x => { expect(x.type).toBe('button'); expect(x.getAttribute('aria-pressed')).toBe('false'); });
        expect(screen.getByRole('group', { name: 'Tipo de Dano' })).toBeTruthy();
    });
    it('marcar devolve na ordem oficial; desmarcar remove; lixo e ignorado', () => {
        const aoMudar = vi.fn();
        render(<TiposDanoSelecao valor={['necrotico', 'lixo', 'NECROTICO']} aoMudar={aoMudar} />);
        fireEvent.click(chip('Perfurante'));
        expect(aoMudar).toHaveBeenLastCalledWith(['perfurante', 'necrotico']);
        fireEvent.click(chip('Necrótico'));
        expect(aoMudar).toHaveBeenLastCalledWith([]);
    });
});

describe('TiposDanoEditor', () => {
    const preparar = () => useStore.setState({
        meuNome: 'Ana',
        minhaFicha: { ...base.minhaFicha, poderes: [{ id: 7, nome: 'Lamina' }], inventario: [], ataquesElementais: [] },
        personagens: { Bia: { poderes: [{ id: 7, nome: 'Outra' }] } },
    });
    it('grava no item (id comparado como texto), salva e apaga o campo ao desmarcar tudo', () => {
        preparar();
        render(<TiposDanoEditor colecao="poderes" itemId="7" />);
        fireEvent.click(chip('Cortante'));
        expect(useStore.getState().minhaFicha.poderes[0].tiposDano).toEqual(['cortante']);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        fireEvent.click(chip('Cortante'));
        expect('tiposDano' in useStore.getState().minhaFicha.poderes[0]).toBe(false);
    });
    it('item inexistente ou colecao ausente: nao renderiza', () => {
        preparar();
        const { container } = render(<><TiposDanoEditor colecao="poderes" itemId={99} /><TiposDanoEditor colecao="nada" itemId={7} /></>);
        expect(container.textContent).toBe('');
    });
    it('dentro de FichaAlvoProvider grava na ficha do alvo e usa o save do alvo', () => {
        preparar();
        render(<FichaAlvoProvider nome="Bia"><TiposDanoEditor colecao="poderes" itemId={7} /></FichaAlvoProvider>);
        fireEvent.click(chip('Mágico'));
        expect(useStore.getState().personagens.Bia.poderes[0].tiposDano).toEqual(['magico']);
        expect(useStore.getState().minhaFicha.poderes[0].tiposDano).toBeUndefined();
        expect(salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Bia');
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});
