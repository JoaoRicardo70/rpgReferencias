import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
}));

import * as sync from '../../services/firebase-sync';
import useStore from '../../stores/useStore';
import EstadosGolpeEditor, { ListaAplicaEstados, EstadosAtaqueLivre } from './EstadosGolpeEditor';
import { SAVES, SKILLS } from '../../core/listaDeTestes';

const vital = (base, atual) => ({ base, nome: 'v', atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const fichaBase = (extra = {}) => ({
    vida: vital(1e9, 1e6), mana: vital(1e8, 0), aura: vital(1e8, 0), chakra: vital(1e8, 0), corpo: vital(1e8, 0),
    forca: vital(100), poderes: [], ataquesElementais: [], inventario: [], bio: {}, combate: {}, ...extra,
});
const montar = (extra) => useStore.setState({ minhaFicha: fichaBase(extra), meuNome: 'Heroi', personagens: {}, cenario: {}, isMestre: false });
const poderes = () => useStore.getState().minhaFicha.poderes;

// Wrapper controlado para a lista pura
let ultimo = null;
function Controlado({ inicial }) {
    const [lista, setLista] = useState(inicial);
    return <ListaAplicaEstados lista={lista} onChange={(l) => { ultimo = l; setLista(l); }} />;
}

beforeEach(() => { vi.clearAllMocks(); ultimo = null; });
afterEach(() => cleanup());

describe('ListaAplicaEstados: teste resistido', () => {
    it('sem teste: só o seletor de teste; sem "Contra o quê" nem CD', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1 }]} />);
        expect(screen.getByLabelText('Teste de resistência').value).toBe('');
        expect(screen.queryByLabelText('Contra o quê')).toBeNull();
        expect(screen.queryByLabelText('CD do teste')).toBeNull();
    });
    it('escolher um teste cria CD 15 e mostra o campo de CD e "contra a CD"', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1 }]} />);
        fireEvent.change(screen.getByLabelText('Teste de resistência'), { target: { value: 'forca' } });
        expect(ultimo[0].teste).toEqual({ atributo: 'forca', cd: 15 });
        expect(screen.getByLabelText('Contra o quê').value).toBe('');
        expect(screen.getByLabelText('CD do teste').value).toBe('15');
    });
    it('trocar CD -> contra: some o campo de CD e a CD sai do objeto', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 22 } }]} />);
        fireEvent.change(screen.getByLabelText('Contra o quê'), { target: { value: 'atletismo' } });
        expect(ultimo[0].teste).toEqual({ atributo: 'forca', contra: 'atletismo' });
        expect(screen.queryByLabelText('CD do teste')).toBeNull();
        expect(screen.getByLabelText('Contra o quê').value).toBe('atletismo');
    });
    it('trocar contra -> CD: volta para CD 15 e mostra o campo de CD', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'atletismo' } }]} />);
        expect(screen.queryByLabelText('CD do teste')).toBeNull();
        fireEvent.change(screen.getByLabelText('Contra o quê'), { target: { value: '' } });
        expect(ultimo[0].teste).toEqual({ atributo: 'forca', cd: 15 });
        expect(screen.getByLabelText('CD do teste').value).toBe('15');
    });
    it('trocar o teste do alvo mantém o contra', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'atletismo' } }]} />);
        fireEvent.change(screen.getByLabelText('Teste de resistência'), { target: { value: 'percepcao' } });
        expect(ultimo[0].teste).toEqual({ atributo: 'percepcao', contra: 'atletismo' });
    });
    it('trocar o teste do alvo mantém a CD digitada', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 33 } }]} />);
        fireEvent.change(screen.getByLabelText('Teste de resistência'), { target: { value: 'acrobacia' } });
        expect(ultimo[0].teste).toEqual({ atributo: 'acrobacia', cd: 33 });
    });
    it('"Sem teste" remove o teste (teste undefined) e os campos extras somem', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'forca' } }]} />);
        fireEvent.change(screen.getByLabelText('Teste de resistência'), { target: { value: '' } });
        expect(ultimo[0].teste).toBeUndefined();
        expect(screen.queryByLabelText('Contra o quê')).toBeNull();
    });
    it('os dois seletores oferecem todos os atributos e todas as perícias', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 15 } }]} />);
        ['Teste de resistência', 'Contra o quê'].forEach((rotulo) => {
            const valores = [...screen.getByLabelText(rotulo).querySelectorAll('option')].map(o => o.value);
            SAVES.forEach(t => expect(valores).toContain(t.id));
            SKILLS.forEach(t => expect(valores).toContain(t.id));
            expect(screen.getByLabelText(rotulo).querySelectorAll('optgroup').length).toBe(2);
        });
        const vals = [...screen.getByLabelText('Contra o quê').querySelectorAll('option')].map(o => o.value);
        expect(vals[0]).toBe(''); // "contra a CD"
    });
    it('CD é editável e nunca fica abaixo de 1', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 15 } }]} />);
        fireEvent.change(screen.getByLabelText('CD do teste'), { target: { value: '0' } });
        expect(ultimo[0].teste.cd).toBe(1);
        fireEvent.change(screen.getByLabelText('CD do teste'), { target: { value: '27' } });
        expect(ultimo[0].teste.cd).toBe(27);
    });
    it('lista nula/indefinida renderiza só o botão "+ Estado"', () => {
        render(<ListaAplicaEstados lista={null} onChange={() => {}} />);
        expect(screen.getByText('+ Estado')).toBeTruthy();
        cleanup();
        render(<ListaAplicaEstados lista={undefined} onChange={() => {}} />);
        expect(screen.getByText('+ Estado')).toBeTruthy();
    });
    it('vários estados: alterar um não mexe nos outros', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1 }, { id: 'sangrando', stacks: 2, teste: { atributo: 'forca', cd: 10 } }]} />);
        const selects = screen.getAllByLabelText('Teste de resistência');
        fireEvent.change(selects[0], { target: { value: 'destreza' } });
        expect(ultimo[0].teste).toEqual({ atributo: 'destreza', cd: 15 });
        expect(ultimo[1].teste).toEqual({ atributo: 'forca', cd: 10 });
        expect(ultimo[1].stacks).toBe(2);
    });
    it('remover estado e adicionar estado', () => {
        render(<Controlado inicial={[{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'forca' } }]} />);
        fireEvent.click(screen.getByText('+ Estado'));
        expect(ultimo).toHaveLength(2);
        fireEvent.click(screen.getAllByLabelText('Remover estado')[0]);
        expect(ultimo).toHaveLength(1);
        expect(ultimo[0].id).toBe('sangrando');
    });
});

describe('EstadosGolpeEditor: gravação na ficha', () => {
    const abrir = () => fireEvent.click(screen.getByRole('button', { name: /Estados e Reflexo/ }));
    const poderComEstado = (teste) => ({ id: 'p1', nome: 'Poder', aplicaEstados: [{ id: 'lento', stacks: 1, ...(teste ? { teste } : {}) }] });

    it('grava contra normalizado no Poder e salva (debounce do app)', () => {
        montar({ poderes: [poderComEstado({ atributo: 'forca', cd: 15 })] });
        render(<EstadosGolpeEditor colecao="poderes" itemId="p1" />);
        abrir();
        fireEvent.change(screen.getByLabelText('Contra o quê'), { target: { value: 'atletismo' } });
        expect(poderes()[0].aplicaEstados[0].teste).toEqual({ atributo: 'forca', contra: 'atletismo' });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('volta para CD e grava a CD 15', () => {
        montar({ poderes: [poderComEstado({ atributo: 'forca', contra: 'atletismo' })] });
        render(<EstadosGolpeEditor colecao="poderes" itemId="p1" />);
        abrir();
        fireEvent.change(screen.getByLabelText('Contra o quê'), { target: { value: '' } });
        expect(poderes()[0].aplicaEstados[0].teste).toEqual({ atributo: 'forca', cd: 15 });
    });
    it('perícia do alvo gravada no estado', () => {
        montar({ poderes: [poderComEstado()] });
        render(<EstadosGolpeEditor colecao="poderes" itemId="p1" />);
        abrir();
        fireEvent.change(screen.getByLabelText('Teste de resistência'), { target: { value: 'percepcao' } });
        expect(poderes()[0].aplicaEstados[0].teste).toEqual({ atributo: 'percepcao', cd: 15 });
    });
    it('CD é limitada a 60 ao gravar (a normalização corta), mas o contra não tem limite', () => {
        montar({ poderes: [poderComEstado({ atributo: 'forca', cd: 15 })] });
        render(<EstadosGolpeEditor colecao="poderes" itemId="p1" />);
        abrir();
        fireEvent.change(screen.getByLabelText('CD do teste'), { target: { value: '500' } });
        expect(poderes()[0].aplicaEstados[0].teste.cd).toBe(60);
    });
    it('item inexistente: nada renderizado', () => {
        montar({ poderes: [] });
        const { container } = render(<EstadosGolpeEditor colecao="poderes" itemId="nao" />);
        expect(container.firstChild).toBeNull();
    });
    it('ficha sem a lista: não quebra', () => {
        useStore.setState({ minhaFicha: { ...fichaBase(), poderes: undefined }, meuNome: 'Heroi', personagens: {} });
        const { container } = render(<EstadosGolpeEditor colecao="poderes" itemId="p1" />);
        expect(container.firstChild).toBeNull();
    });
    it('Ataque livre grava contra em ataqueConfig.estadosGolpe', () => {
        montar({ ataqueConfig: { estadosGolpe: [{ id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 15 } }] } });
        render(<EstadosAtaqueLivre />);
        fireEvent.click(screen.getByRole('button', { name: /Estados que meus golpes aplicam/ }));
        fireEvent.change(screen.getByLabelText('Contra o quê'), { target: { value: 'forca' } });
        expect(useStore.getState().minhaFicha.ataqueConfig.estadosGolpe[0].teste).toEqual({ atributo: 'forca', contra: 'forca' });
    });
});
