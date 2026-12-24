import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import useStore from '../../stores/useStore';
import TesteAtivarEditor from './TesteAtivarEditor';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(),
    salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

const item = (extra = {}) => ({ id: 'h1', nome: 'Postura', categoria: 'habilidade', ...extra });
const montar = (poder, id = 'h1') => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, poderes: [poder] }, personagens: {} });
    return render(<TesteAtivarEditor itemId={id} />);
};
const salvo = () => useStore.getState().minhaFicha.poderes[0].testeAtivar;
const select = () => screen.getByLabelText('Teste para ligar', { selector: 'select' });
const cd = () => screen.queryByLabelText('Total mínimo para ligar');

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('TesteAtivarEditor', () => {
    it('sem teste: mostra "Sem teste" e esconde o campo de CD', () => {
        montar(item());
        expect(select().value).toBe('');
        expect(cd()).toBeNull();
    });

    it('escolher d20 puro grava com CD 10 padrao, mostra o campo e salva', () => {
        montar(item());
        fireEvent.change(select(), { target: { value: 'puro' } });
        expect(salvo()).toEqual({ teste: 'puro', cd: 10 });
        expect(cd().value).toBe('10');
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });

    it('escolher atributo e pericia', () => {
        montar(item());
        fireEvent.change(select(), { target: { value: 'forca' } });
        expect(salvo().teste).toBe('forca');
        fireEvent.change(select(), { target: { value: 'atletismo' } });
        expect(salvo()).toEqual({ teste: 'atletismo', cd: 10 });
    });

    it('lista oferece d20 puro, atributos e pericias', () => {
        montar(item());
        const valores = [...select().querySelectorAll('option')].map(o => o.value);
        expect(valores).toContain('puro');
        expect(valores).toContain('forca');
        expect(valores).toContain('atletismo');
        expect(valores[0]).toBe('');
    });

    it('mostra o teste ja salvo', () => {
        montar(item({ testeAtivar: { teste: 'atletismo', cd: 14 } }));
        expect(select().value).toBe('atletismo');
        expect(cd().value).toBe('14');
    });

    it('mudar a CD e confirmar (blur) grava; Enter tambem', () => {
        montar(item({ testeAtivar: { teste: 'puro', cd: 6 } }));
        fireEvent.change(cd(), { target: { value: '15' } });
        expect(salvo().cd).toBe(6); // ainda nao confirmou
        fireEvent.blur(cd());
        expect(salvo().cd).toBe(15);
        fireEvent.change(cd(), { target: { value: '18' } });
        fireEvent.keyDown(cd(), { key: 'Enter' });
        expect(salvo().cd).toBe(18);
    });

    it('CD vazia ao confirmar volta ao valor salvo e nao apaga o teste', () => {
        montar(item({ testeAtivar: { teste: 'puro', cd: 6 } }));
        fireEvent.change(cd(), { target: { value: '' } });
        fireEvent.blur(cd());
        expect(salvo()).toEqual({ teste: 'puro', cd: 6 });
        expect(cd().value).toBe('6');
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });

    it('CD zero ou negativa volta ao salvo', () => {
        montar(item({ testeAtivar: { teste: 'puro', cd: 6 } }));
        fireEvent.change(cd(), { target: { value: '0' } });
        fireEvent.blur(cd());
        expect(cd().value).toBe('6');
        fireEvent.change(cd(), { target: { value: '-4' } });
        fireEvent.blur(cd());
        expect(cd().value).toBe('6');
        expect(salvo().cd).toBe(6);
    });

    it('CD acima de 999 e limitada a 999', () => {
        montar(item({ testeAtivar: { teste: 'puro', cd: 6 } }));
        fireEvent.change(cd(), { target: { value: '5000' } });
        fireEvent.blur(cd());
        expect(salvo().cd).toBe(999);
    });

    it('confirmar sem mudar nao salva de novo', () => {
        montar(item({ testeAtivar: { teste: 'puro', cd: 6 } }));
        fireEvent.blur(cd());
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });

    it('trocar o teste mantem a CD salva', () => {
        montar(item({ testeAtivar: { teste: 'puro', cd: 9 } }));
        fireEvent.change(select(), { target: { value: 'forca' } });
        expect(salvo()).toEqual({ teste: 'forca', cd: 9 });
    });

    it('"Sem teste" remove a chave do poder e salva', () => {
        montar(item({ testeAtivar: { teste: 'puro', cd: 6 } }));
        fireEvent.change(select(), { target: { value: '' } });
        expect('testeAtivar' in useStore.getState().minhaFicha.poderes[0]).toBe(false);
        expect(cd()).toBeNull();
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });

    it('uso direto: o editor some', () => {
        const { container } = montar(item({ uso: 'direto', testeAtivar: { teste: 'puro', cd: 6 } }));
        expect(container.firstChild).toBeNull();
    });

    it('uso "ligar" aparece', () => {
        montar(item({ uso: 'ligar' }));
        expect(select()).toBeTruthy();
    });

    it('item inexistente nao renderiza nem quebra', () => {
        const { container } = montar(item(), 'nao-existe');
        expect(container.firstChild).toBeNull();
    });

    it('id numerico casa com id em texto', () => {
        montar(item({ id: 7 }), '7');
        expect(select()).toBeTruthy();
        fireEvent.change(select(), { target: { value: 'puro' } });
        expect(salvo().teste).toBe('puro');
    });

    it('so mexe no poder do itemId, os outros ficam intactos', () => {
        useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, poderes: [item(), item({ id: 'h2', nome: 'Outro', testeAtivar: { teste: 'puro', cd: 3 } })] }, personagens: {} });
        render(<TesteAtivarEditor itemId="h1" />);
        fireEvent.change(select(), { target: { value: 'forca' } });
        const ps = useStore.getState().minhaFicha.poderes;
        expect(ps[0].testeAtivar.teste).toBe('forca');
        expect(ps[1].testeAtivar).toEqual({ teste: 'puro', cd: 3 });
    });

    it('mudanca externa do valor salvo atualiza o formulario', () => {
        montar(item({ testeAtivar: { teste: 'puro', cd: 6 } }));
        act_setState(() => useStore.getState().updateFicha((f) => { f.poderes[0].testeAtivar = { teste: 'forca', cd: 20 }; }));
        expect(select().value).toBe('forca');
        expect(cd().value).toBe('20');
    });
});

import { act } from '@testing-library/react';
function act_setState(fn) { act(() => { fn(); }); }
