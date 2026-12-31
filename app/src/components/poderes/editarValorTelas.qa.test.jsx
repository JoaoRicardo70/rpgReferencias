import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import { PoderesFormEditor } from './PoderesSubComponents';
import { ArsenalFormProvider, useArsenalForm } from '../arsenal/ArsenalFormContext';
import { ArsenalEfeitosAtivos, ArsenalEfeitosPassivos } from '../arsenal/ArsenalSubComponents';
import FormasEditor from '../shared/FormasEditor';
import EditorBuffs from '../combos/EditorBuffs';
import useStore from '../../stores/useStore';

// QA - editar o valor de um efeito nas telas.
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    enviarParaFeed: vi.fn(),
}));

let alerta; let base; let probe;
beforeEach(() => {
    base = structuredClone(useStore.getState().minhaFicha);
    alerta = vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const resetar = (extra) => useStore.setState({
    minhaFicha: { ...structuredClone(base), ...extra }, meuNome: 'Heroi', isMestre: false, personagens: {},
    efeitosTemp: [], efeitosTempPassivos: [], poderEditandoId: null, rascunhosPoder: {},
    efeitosTempArsenal: [], efeitosTempPassivosArsenal: [], itemEditandoId: null,
});
const campo = (nome) => screen.getByLabelText(`Valor de ${nome}`);
const trocar = (nome, v) => {
    const el = campo(nome);
    act(() => { el.focus(); });
    fireEvent.change(el, { target: { value: v } });
    act(() => { fireEvent.blur(el); });
};
const ativo = { nome: 'Forte', atributo: 'evasiva', propriedade: 'base', valor: '10', quando: 'em_combate' };
const passivo = { nome: 'Pele', atributo: 'resistencia', propriedade: 'base', valor: '3' };

describe('Grimorio (formulario de Poderes)', () => {
    function PH() { probe = usePoderesForm(); return null; }
    const poder = { id: 5, nome: 'Barreira', descricao: 'd', categoria: 'habilidade', ativa: false, efeitos: [ativo], efeitosPassivos: [passivo], formas: [], dadosQtd: 0, dadosFaces: 20 };
    const abrir = () => {
        resetar({ poderes: [structuredClone(poder)] });
        render(<PoderesFormProvider><PH /><PoderesFormEditor /></PoderesFormProvider>);
        act(() => { probe.editarPoder(5); });
        if (!document.querySelector('.grimorio-form-efeito-lista')) fireEvent.click(screen.getByText(/➕ Efeitos$/));
    };

    it('edita ativo e passivo, salva e nada mais muda', async () => {
        abrir();
        trocar('Forte', '25');
        trocar('Pele', '7,5');
        await act(async () => { await probe.salvarNovoPoder(); });
        const salvos = useStore.getState().minhaFicha.poderes;
        expect(salvos).toHaveLength(1);
        expect(salvos[0].nome).toBe('Barreira');
        expect(salvos[0].efeitos).toEqual([{ ...ativo, valor: '25' }]);
        expect(salvos[0].efeitosPassivos).toEqual([{ ...passivo, valor: '7.5' }]);
    });

    it('valor invalido: alert e o salvo mantem o anterior', async () => {
        abrir();
        trocar('Forte', 'xyz');
        expect(alerta).toHaveBeenCalled();
        expect(campo('Forte').value).toBe('10');
        await act(async () => { await probe.salvarNovoPoder(); });
        expect(useStore.getState().minhaFicha.poderes[0].efeitos[0].valor).toBe('10');
    });

    it('a opcao CA aparece nos seletores; criar ca com "2,5" grava 2.5 base', () => {
        abrir();
        const seletores = [...document.querySelectorAll('select')].filter(s => [...s.options].some(o => o.value === 'ca'));
        expect(seletores.length).toBeGreaterThanOrEqual(2);
        act(() => { probe.setNovoAtr('ca'); });
        act(() => { probe.setNovoProp('base'); });
        act(() => { probe.setNomeEfeito('Guarda'); });
        act(() => { probe.setNovoVal('2,5'); });
        act(() => { probe.addEfeitoTemp(); });
        expect(useStore.getState().efeitosTemp.at(-1)).toMatchObject({ atributo: 'ca', propriedade: 'base', valor: '2.5' });
    });
});

describe('FormasEditor', () => {
    const formas = [{ id: 'f1', nome: 'Gelida', acumulaFormaBase: true, configs: [{ id: 'c1', nome: 'Padrão', efeitos: [ativo], efeitosPassivos: [passivo] }] }];
    it('edita ativo e passivo da Config e salva sem mutar o original', () => {
        const copia = structuredClone(formas);
        const onSalvar = vi.fn();
        render(<FormasEditor formas={formas} onSalvarForma={onSalvar} onAtivarForma={() => {}} onDeletarForma={() => {}} />);
        fireEvent.click(screen.getByRole('button', { name: /FORMAS MÍSTICAS/ }));
        fireEvent.click(screen.getByRole('button', { name: 'EDITAR' }));
        trocar('Forte', '40');
        trocar('Pele', '8');
        expect([...document.querySelectorAll('option[value="ca"]')].length).toBeGreaterThanOrEqual(2);
        fireEvent.click(screen.getByRole('button', { name: /SALVAR|FORJAR FORMA|GRAVAR/i }));
        const cfg = onSalvar.mock.calls[0][0].configs[0];
        expect(cfg.efeitos).toEqual([{ ...ativo, valor: '40' }]);
        expect(cfg.efeitosPassivos).toEqual([{ ...passivo, valor: '8' }]);
        expect(formas).toEqual(copia);
    });
});

describe('Arsenal', () => {
    function AH() { probe = useArsenalForm(); return null; }
    it('edita ativo e passivo do item e salva', async () => {
        const item = { id: 1, nome: 'Elmo', tipo: 'armadura', equipado: false, efeitos: [ativo], efeitosPassivos: [passivo] };
        resetar({ inventario: [structuredClone(item)] });
        render(<ArsenalFormProvider><AH /><ArsenalEfeitosAtivos /><ArsenalEfeitosPassivos /></ArsenalFormProvider>);
        act(() => { probe.editarItem(1); });
        trocar('Forte', '12');
        trocar('Pele', '6');
        expect(document.querySelectorAll('option[value="ca"]').length).toBeGreaterThanOrEqual(2);
        await act(async () => { await probe.salvarNovoItem(); });
        const salvo = useStore.getState().minhaFicha.inventario;
        expect(salvo).toHaveLength(1);
        expect(salvo[0].efeitos).toEqual([{ ...ativo, valor: '12' }]);
        expect(salvo[0].efeitosPassivos).toEqual([{ ...passivo, valor: '6' }]);
    });
});

describe('EditorBuffs', () => {
    let atual;
    function Caixa({ inicial, ...props }) {
        const [buffs, setBuffs] = useState(inicial);
        atual = buffs;
        return <EditorBuffs buffs={buffs} onChange={setBuffs} {...props} />;
    }
    const num = { nome: 'N', atributo: 'dano', propriedade: 'base', valor: 5 };
    const dado = { nome: 'D', atributo: 'dano_dados', propriedade: 'base', valor: '2d6', quando: 'em_combate' };
    const direto = { nome: 'M', atributo: 'poder_direto', propriedade: 'munico', valor: 3 };

    it('numero continua numero; "2,5" vale 2.5', () => {
        render(<Caixa inicial={[num]} />);
        trocar('N', '2,5');
        expect(atual).toEqual([{ ...num, valor: 2.5 }]);
    });
    it('dado de dano: troca preservando a condicao; invalido recusado', () => {
        render(<Caixa inicial={[dado]} />);
        trocar('D', '20d6');
        expect(atual).toEqual([{ ...dado, valor: '20d6' }]);
        trocar('D', '20');
        expect(atual[0].valor).toBe('20d6');
        expect(campo('D').value).toBe('20d6');
        expect(alerta).toHaveBeenCalledTimes(1);
    });
    it.each(['0', '-1'])('poder_direto munico %s recusado com alert', (v) => {
        render(<Caixa inicial={[direto]} comPoderDireto />);
        trocar('M', v);
        expect(atual).toEqual([direto]);
        expect(campo('M').value).toBe('3');
        expect(alerta).toHaveBeenCalled();
    });
    it('poder_direto valido e gravado', () => {
        render(<Caixa inicial={[direto]} comPoderDireto />);
        trocar('M', '4');
        expect(atual).toEqual([{ ...direto, valor: 4 }]);
    });
    it('o campo mostra o que ficou guardado (arredondado a 3 casas)', () => {
        render(<Caixa inicial={[{ ...num, valor: 2 }]} />);
        trocar('N', '1,23456');
        expect(atual[0].valor).toBe(1.235);
        expect(campo('N').value).toBe('1.235');
    });
    it('o campo mostra o guardado mesmo quando o arredondamento da o valor que ja havia', () => {
        render(<Caixa inicial={[{ ...num, valor: 1.235 }]} />);
        trocar('N', '1,2351');
        expect(atual[0].valor).toBe(1.235);
        expect(campo('N').value).toBe('1.235');
    });
});
