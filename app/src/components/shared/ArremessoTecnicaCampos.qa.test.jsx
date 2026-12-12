import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()), uploadImagem: vi.fn(), enviarParaFeed: vi.fn() }));

import useStore from '../../stores/useStore';
import ArremessoTecnicaCampos from './ArremessoTecnicaCampos';
import { normalizarTecnica } from '../../core/empurrao';
import { PoderesFormProvider, usePoderesForm } from '../poderes/PoderesFormContext';

afterEach(cleanup);

let atual;
function Controlado({ inicial = null }) {
    const [v, setV] = useState(inicial);
    atual = v;
    return <ArremessoTecnicaCampos valor={v} aoMudar={setV} />;
}
const mudar = (rotulo, value) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });

describe('ArremessoTecnicaCampos', () => {
    it('vazio mostra os padrões', () => {
        render(<Controlado />);
        expect(screen.getByLabelText('Sentido do arremesso').value).toBe('empurra');
        expect(screen.getByLabelText('Atributo de quem arremessa').value).toBe('');
        expect(screen.queryByLabelText('Valor mínimo exigido')).toBeNull();
    });
    it('preenche sentido, atributos, dificuldade e requisito de atributo', () => {
        render(<Controlado />);
        mudar('Sentido do arremesso', 'puxa');
        mudar('Atributo de quem arremessa', 'destreza');
        mudar('Atributo de quem resiste', 'sabedoria');
        mudar('Dificuldade extra para resistir', '7');
        mudar('Exigência para resistir', 'atributo');
        mudar('Qual atributo é exigido', 'forca');
        mudar('Valor mínimo exigido', '20');
        expect(normalizarTecnica(atual)).toEqual({ puxa: true, atq: 'destreza', def: 'sabedoria', dif: 7, req: { tipo: 'atributo', nome: 'forca', valor: 20 } });
    });
    it('trocar o tipo de requisito limpa o anterior; "Nada" remove', () => {
        render(<Controlado inicial={{ req: { tipo: 'atributo', nome: 'forca', valor: 5 } }} />);
        mudar('Exigência para resistir', 'tecnica');
        expect(atual.req).toEqual({ tipo: 'tecnica', nome: '', valor: '' });
        mudar('Nome da Técnica exigida', 'Âncora');
        expect(screen.queryByLabelText('Valor mínimo exigido')).toBeNull();
        mudar('Exigência para resistir', 'dominio');
        expect(screen.getByLabelText('Nome do Domínio exigido').value).toBe('');
        mudar('Exigência para resistir', '');
        expect(atual.req).toBeNull();
    });
});

describe('salvar o Poder com a técnica', () => {
    let state; let probe;
    function Harness() { probe = usePoderesForm(); return null; }
    function editor(poderes, extra = {}) {
        state = {
            minhaFicha: { poderes }, meuNome: 'Alice', isMestre: true, updateFicha: vi.fn((cb) => cb(state.minhaFicha)),
            efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(), poderEditandoId: null, setPoderEditandoId: vi.fn(), ...extra,
        };
        useStore.mockImplementation((s) => (typeof s === 'function' ? s(state) : state));
        useStore.getState = () => state;
        window.alert = vi.fn();
        render(<PoderesFormProvider><Harness /></PoderesFormProvider>);
    }
    const salvar = () => act(async () => { await probe.salvarNovoPoder(); });
    const preencher = () => act(() => { probe.setNomePoder('Gancho'); probe.setDescricaoPoder('texto'); });
    const poder = { id: 5, nome: 'Gancho', categoria: 'habilidade', descricao: 'd', efeitos: [], efeitosPassivos: [], empurrao: 3, arremesso: { puxa: true, dif: 4 } };

    it('Poder novo grava a técnica normalizada', async () => {
        editor([]);
        preencher();
        act(() => { probe.setPoderEmpurrao('3'); probe.setPoderArremesso({ puxa: true, dif: '4' }); });
        await salvar();
        expect(state.minhaFicha.poderes[0]).toMatchObject({ empurrao: 3, arremesso: { puxa: true, dif: 4 } });
    });
    it('sem empurrão não grava a técnica', async () => {
        editor([]);
        preencher();
        act(() => { probe.setPoderArremesso({ puxa: true }); });
        await salvar();
        expect(state.minhaFicha.poderes[0]).not.toHaveProperty('arremesso');
    });
    it('editar carrega, salvar mantém; zerar o empurrão remove', async () => {
        editor([{ ...poder }], { poderEditandoId: 5 });
        act(() => { probe.editarPoder(5); });
        expect(probe.poderArremesso).toEqual(poder.arremesso);
        await salvar();
        expect(state.minhaFicha.poderes[0].arremesso).toEqual(poder.arremesso);
        act(() => { probe.editarPoder(5); });
        act(() => { probe.setPoderEmpurrao(''); });
        await salvar();
        expect(state.minhaFicha.poderes[0]).not.toHaveProperty('arremesso');
    });
});
