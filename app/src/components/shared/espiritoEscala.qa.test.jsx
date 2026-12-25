import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', async (importOriginal) => ({
    ...(await importOriginal()),
    salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
}));

import useStore from '../../stores/useStore';
import EscalaCura from './EscalaCura';
import AlvoDaReducao from './AlvoDaReducao';
import SuporteEditor from './SuporteEditor';
import EspiritoInvocado from '../poderes/EspiritoInvocado';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from '../poderes/EfeitosHabilidadeCampos';
import { normalizarHabilidade } from '../../core/habilidadesPoder';

const base = useStore.getState();
const contadores = [{ id: 'c1', nome: 'Almas', valor: 2, min: 0, max: 5 }];
const preparar = (extra = {}, ficha = {}) => useStore.setState({ meuNome: 'Heroi', isMestre: false, personagens: {}, cenario: {}, adicionarAviso: vi.fn(), minhaFicha: { ...base.minhaFicha, contadores, ...ficha }, ...extra });
beforeEach(() => { useStore.setState(base, true); });
afterEach(() => cleanup());

const rotuloSelect = 'Contador que aumenta a cura';
const rotuloPerc = 'Quanto a cura cresce por ponto do contador (%)';

describe('EscalaCura', () => {
    it('sem contadores e sem escala não aparece', () => {
        preparar({}, { contadores: [] });
        expect(render(<EscalaCura onChange={() => {}} />).container.innerHTML).toBe('');
    });
    it('escolher usa 100; nenhum devolve null', () => {
        preparar();
        const onChange = vi.fn();
        const { rerender } = render(<EscalaCura onChange={onChange} />);
        fireEvent.change(screen.getByLabelText(rotuloSelect), { target: { value: 'c1' } });
        expect(onChange).toHaveBeenLastCalledWith({ contadorId: 'c1', perc: 100 });
        rerender(<EscalaCura escala={{ contadorId: 'c1', perc: 100 }} onChange={onChange} />);
        fireEvent.change(screen.getByLabelText(rotuloSelect), { target: { value: '' } });
        expect(onChange).toHaveBeenLastCalledWith(null);
    });
    it('contador apagado aparece como tal', () => {
        preparar({}, { contadores: [] });
        render(<EscalaCura escala={{ contadorId: 'velho', perc: 50 }} onChange={() => {}} />);
        expect(screen.getByText('(contador que não existe mais)')).toBeTruthy();
    });
});

describe('EspiritoInvocado', () => {
    const personagens = {
        Goblin: { isNPC: true, bio: { mesa: 'npc' } }, Aliado: { bio: {} },
        'Sombra 1 de Heroi': { isNPC: true, bio: { mesa: 'npc' }, invocacao: { dono: 'Heroi' } },
    };
    const invoca = { quantidade: '1d4', nome: 'Sombra', imunidade: 'nenhuma' };
    it('jogador sem quem não vê nada; com quem vê só o nome', () => {
        preparar({ personagens });
        expect(render(<EspiritoInvocado invoca={invoca} onChange={() => {}} />).container.innerHTML).toBe('');
        cleanup();
        const { container } = render(<EspiritoInvocado invoca={{ ...invoca, quem: 'Espirito' }} onChange={() => {}} />);
        expect(container.textContent).toContain('Espirito');
        expect(container.textContent).not.toContain('Goblin');
        expect(screen.queryByRole('combobox')).toBeNull();
    });
    it('Mestre vê NPCs sem jogadores nem invocações; escolher e voltar', () => {
        preparar({ personagens, isMestre: true });
        const onChange = vi.fn();
        const { rerender } = render(<EspiritoInvocado invoca={invoca} onChange={onChange} />);
        const sel = screen.getByLabelText('Quem é invocado');
        expect([...sel.options].map(o => o.value)).toEqual(['', 'Goblin']);
        fireEvent.change(sel, { target: { value: 'Goblin' } });
        expect(onChange).toHaveBeenLastCalledWith({ quantidade: 1, nome: 'Goblin', quem: 'Goblin', imunidade: 'nenhuma' });
        rerender(<EspiritoInvocado invoca={{ ...invoca, quem: 'Sumido' }} onChange={onChange} />);
        expect(screen.getByText('Sumido (não está na mesa)')).toBeTruthy();
        fireEvent.change(screen.getByLabelText('Quem é invocado'), { target: { value: '' } });
        expect(onChange.mock.lastCall[0].quem).toBeUndefined();
        expect(onChange.mock.lastCall[0].nome).toBe('Sombra');
    });
});

describe('AlvoDaReducao', () => {
    it('modo Vira só com elementos', () => {
        render(<AlvoDaReducao atributo="converter_elemento" valor="" onChange={() => {}} />);
        expect(screen.getByText('Vira')).toBeTruthy();
        const v = [...screen.getByRole('combobox').options].map(o => o.value);
        expect(v).toContain('agua');
        expect(v.filter(x => x === 'fisico' || x.includes(':'))).toEqual([]);
        expect(screen.getByRole('combobox').options[0].textContent).toBe('Escolha o elemento');
    });
    it('redução segue com Contra/Todo dano', () => {
        render(<AlvoDaReducao atributo="reducao_dano" valor="" onChange={() => {}} />);
        expect(screen.getByText('Contra')).toBeTruthy();
        expect(screen.getByRole('combobox').options[0].textContent).toBe('Todo dano');
    });
});

describe('round-trip', () => {
    const abrirSuporte = () => fireEvent.click(screen.getByRole('button', { name: /Cura e Buffs/ }));
    const item = () => useStore.getState().minhaFicha.inventario[0];
    it('SuporteEditor salva e reabre a escala', () => {
        preparar({}, { inventario: [{ id: 'i1', nome: 'Anel', tipo: 'arma', suporte: { cura: { fixo: 10 }, alvos: 'si' } }] });
        render(<SuporteEditor colecao="inventario" itemId="i1" />);
        abrirSuporte();
        fireEvent.change(screen.getByLabelText(rotuloSelect), { target: { value: 'c1' } });
        fireEvent.change(screen.getByLabelText(rotuloPerc), { target: { value: '50' } });
        fireEvent.click(screen.getByRole('button', { name: /Salvar Cura/ }));
        expect(item().suporte.cura.escala).toEqual({ contadorId: 'c1', perc: 50 });
        cleanup();
        render(<SuporteEditor colecao="inventario" itemId="i1" />);
        abrirSuporte();
        expect(screen.getByLabelText(rotuloSelect).value).toBe('c1');
        expect(screen.getByLabelText(rotuloPerc).value).toBe('50');
    });
    it('EfeitosHabilidadeCampos: escala e quem sobrevivem a salvar e reabrir', () => {
        preparar({ isMestre: true, personagens: { Goblin: { isNPC: true, bio: { mesa: 'npc' } } } });
        let ultimo;
        const H = ({ inicial }) => {
            const [f, setF] = useState(() => efeitosParaFormulario(inicial));
            ultimo = f;
            return <EfeitosHabilidadeCampos f={f} mudar={(k, v) => setF(a => ({ ...a, [k]: v }))} comAnulaInvoca />;
        };
        render(<H inicial={{ suporte: { cura: { fixo: 5 } } }} />);
        fireEvent.change(screen.getByLabelText(rotuloSelect), { target: { value: 'c1' } });
        fireEvent.click(screen.getByLabelText(/Invoca/));
        fireEvent.change(screen.getByLabelText('Quem é invocado'), { target: { value: 'Goblin' } });
        expect(screen.queryByLabelText('Quantas cópias')).toBeNull();
        const h = normalizarHabilidade({ id: 'h', nome: 'X', tipo: 'acao', suporte: ultimo.suporte, invoca: ultimo.invoca });
        expect(h.suporte.cura.escala).toEqual({ contadorId: 'c1', perc: 100 });
        expect(h.invoca).toEqual({ quantidade: 1, nome: 'Goblin', quem: 'Goblin', imunidade: 'nenhuma' });
        cleanup();
        render(<H inicial={h} />);
        expect(screen.getByLabelText(rotuloSelect).value).toBe('c1');
        expect(screen.getByLabelText('Quem é invocado').value).toBe('Goblin');
    });
});
