import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import CampoPercCusto from './CampoPercCusto';
import DadoPorCustoEditor from './DadoPorCustoEditor';
import { MapaOpcoesElemental } from '../mapa/MapaOpcoesGolpe';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', async (importOriginal) => ({
    ...(await importOriginal()),
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

const base = useStore.getState();
beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());

describe('CampoPercCusto', () => {
    const hab = { custoPercentual: 10, custoPercentualMax: 30 };
    const montar = (valor, aoMudar = vi.fn()) => { render(<CampoPercCusto hab={hab} valor={valor} aoMudar={aoMudar} rotulo="Energia" />); return { aoMudar, campo: screen.getByLabelText('Energia') }; };

    it('mostra o minimo quando nao ha valor e o valor salvo quando ha', () => {
        expect(montar(undefined).campo.value).toBe('10');
        cleanup();
        expect(montar(22).campo.value).toBe('22');
    });
    it('valor salvo fora da margem aparece limitado', () => {
        expect(montar(500).campo.value).toBe('30');
    });
    it('digitar e sair do campo confirma o valor na margem', () => {
        const { aoMudar, campo } = montar(undefined);
        fireEvent.change(campo, { target: { value: '25' } });
        fireEvent.blur(campo);
        expect(aoMudar).toHaveBeenCalledWith(25);
    });
    it('valor acima do maximo vira o maximo; abaixo vira o minimo', () => {
        const { aoMudar, campo } = montar(15);
        fireEvent.change(campo, { target: { value: '999' } });
        fireEvent.blur(campo);
        expect(aoMudar).toHaveBeenLastCalledWith(30);
        expect(campo.value).toBe('30');
    });
    it('Enter confirma; digitar sem sair nao grava ainda', () => {
        const { aoMudar, campo } = montar(15);
        fireEvent.change(campo, { target: { value: '18' } });
        expect(aoMudar).not.toHaveBeenCalled();
        fireEvent.keyDown(campo, { key: 'Enter' });
        expect(aoMudar).toHaveBeenCalledWith(18);
    });
    it('esvaziar o campo (com valor salvo) chama aoMudar(undefined); sem valor salvo nao chama nada', () => {
        const a = montar(20);
        fireEvent.change(a.campo, { target: { value: '' } });
        fireEvent.blur(a.campo);
        expect(a.aoMudar).toHaveBeenCalledWith(undefined);
        cleanup();
        const b = montar(undefined);
        fireEvent.change(b.campo, { target: { value: '' } });
        fireEvent.blur(b.campo);
        expect(b.aoMudar).not.toHaveBeenCalled();
        expect(b.campo.value).toBe('10');
    });
    it('texto invalido volta ao minimo e nunca envia NaN', () => {
        const { aoMudar, campo } = montar(20);
        fireEvent.change(campo, { target: { value: 'abc' } });
        fireEvent.blur(campo);
        aoMudar.mock.calls.forEach(([v]) => { if (v !== undefined) expect(Number.isFinite(v)).toBe(true); });
    });
    it('mesmo valor ao sair do campo nao dispara gravacao', () => {
        const { aoMudar, campo } = montar(20);
        fireEvent.blur(campo);
        expect(aoMudar).not.toHaveBeenCalled();
    });
});

describe('DadoPorCustoEditor', () => {
    const preparar = (item = {}) => useStore.setState({
        meuNome: 'Heroi',
        minhaFicha: { ...base.minhaFicha, poderes: [{ id: 7, nome: 'Onda', custoPercentual: 10, custoPercentualMax: 30, ...item }], ataquesElementais: [{ id: 8, nome: 'Tec', custoValor: 5, custoValorMax: 20, ...item }] },
        personagens: { Vilao: { poderes: [{ id: 7, nome: 'Outra' }] } },
    });
    const poder = () => useStore.getState().minhaFicha.poderes[0];
    const tec = () => useStore.getState().minhaFicha.ataquesElementais[0];
    const dado = () => screen.getByLabelText('Dado extra por energia gasta acima do mínimo');
    const cada = () => screen.getByLabelText('A cada quantos % acima do mínimo');

    it('mostra vazio e passo 1 quando nao ha campo', () => {
        preparar();
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        expect(dado().value).toBe('');
        expect(cada().value).toBe('1');
    });
    it('mostra o valor salvo', () => {
        preparar({ dadoPorCusto: { qtd: 2, faces: 6, cada: 5 } });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        expect(dado().value).toBe('2d6');
        expect(cada().value).toBe('5');
    });
    it('digitar o dado e sair grava no Poder, normalizado, e salva uma vez', () => {
        preparar();
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(dado(), { target: { value: ' 1 D 10 ' } });
        fireEvent.blur(dado());
        expect(poder().dadoPorCusto).toEqual({ qtd: 1, faces: 10, cada: 1 });
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(tec().dadoPorCusto).toBeUndefined();
    });
    it('grava na Tecnica (colecao ataquesElementais) e nao toca outras fichas', () => {
        preparar();
        render(<DadoPorCustoEditor colecao="ataquesElementais" itemId={8} />);
        fireEvent.change(dado(), { target: { value: '2d4' } });
        fireEvent.change(cada(), { target: { value: '2.5' } });
        fireEvent.blur(cada());
        expect(tec().dadoPorCusto).toEqual({ qtd: 2, faces: 4, cada: 2.5 });
        expect(poder().dadoPorCusto).toBeUndefined();
        expect(useStore.getState().personagens.Vilao.poderes[0].dadoPorCusto).toBeUndefined();
    });
    it('mudar so o passo mantem o dado', () => {
        preparar({ dadoPorCusto: { qtd: 1, faces: 10, cada: 1 } });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(cada(), { target: { value: '4' } });
        fireEvent.blur(cada());
        expect(poder().dadoPorCusto).toEqual({ qtd: 1, faces: 10, cada: 4 });
    });
    it('Enter grava', () => {
        preparar();
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(dado(), { target: { value: '3d6' } });
        fireEvent.keyDown(dado(), { key: 'Enter' });
        expect(poder().dadoPorCusto).toEqual({ qtd: 3, faces: 6, cada: 1 });
    });
    it('dado vazio remove o campo (delete, nada de undefined gravado)', () => {
        preparar({ dadoPorCusto: { qtd: 1, faces: 10, cada: 1 } });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(dado(), { target: { value: '' } });
        fireEvent.blur(dado());
        expect('dadoPorCusto' in poder()).toBe(false);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('texto invalido volta ao salvo e nao grava nem salva', () => {
        preparar({ dadoPorCusto: { qtd: 1, faces: 10, cada: 1 } });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(dado(), { target: { value: 'lixo' } });
        fireEvent.blur(dado());
        expect(dado().value).toBe('1d10');
        expect(poder().dadoPorCusto).toEqual({ qtd: 1, faces: 10, cada: 1 });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('passo invalido (0, 500, texto) volta ao salvo e nao grava', () => {
        preparar({ dadoPorCusto: { qtd: 1, faces: 10, cada: 2 } });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        ['0', '500', '-3'].forEach((v) => {
            fireEvent.change(cada(), { target: { value: v } });
            fireEvent.blur(cada());
            expect(cada().value).toBe('2');
        });
        expect(poder().dadoPorCusto).toEqual({ qtd: 1, faces: 10, cada: 2 });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    // Achado: esvaziar o campo 'a cada' (ou digitar texto, que o input number zera) vale passo 1 e GRAVA, mesmo com passo 2 salvo.
    it('esvaziar o passo nao deveria sobrescrever o passo salvo com 1', () => {
        preparar({ dadoPorCusto: { qtd: 1, faces: 10, cada: 2 } });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(cada(), { target: { value: '' } });
        fireEvent.blur(cada());
        expect(poder().dadoPorCusto.cada).toBe(2);
    });
    it('sem mudanca nao salva', () => {
        preparar({ dadoPorCusto: { qtd: 1, faces: 10, cada: 1 } });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        fireEvent.blur(dado());
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('item inexistente nao renderiza nada', () => {
        preparar();
        const { container } = render(<DadoPorCustoEditor colecao="poderes" itemId={999} />);
        expect(container.firstChild).toBeNull();
    });
    it('avisa quando ha dado mas nao ha Custo maximo', () => {
        preparar({ custoPercentualMax: 0, dadoPorCusto: { qtd: 1, faces: 10, cada: 1 } });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        expect(screen.getByText(/Custo máximo/)).toBeTruthy();
    });
    it('sem dado nao mostra o aviso; com margem tambem nao', () => {
        preparar({ custoPercentualMax: 0 });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        expect(screen.queryByText(/Custo máximo/)).toBeNull();
        cleanup();
        preparar({ dadoPorCusto: { qtd: 1, faces: 10, cada: 1 } });
        render(<DadoPorCustoEditor colecao="poderes" itemId={7} />);
        expect(screen.queryByText(/Custo máximo/)).toBeNull();
    });
    it('mesma colecao dentro de FichaAlvoProvider grava na ficha do alvo, nao na minha', () => {
        preparar();
        useStore.setState({ personagens: { Vilao: { poderes: [{ id: 7, nome: 'Outra', custoPercentual: 5, custoPercentualMax: 9 }] } } });
        render(<FichaAlvoProvider nome="Vilao"><DadoPorCustoEditor colecao="poderes" itemId={7} /></FichaAlvoProvider>);
        expect(dado().value).toBe('');
        fireEvent.change(dado(), { target: { value: '1d4' } });
        fireEvent.blur(dado());
        expect(poder().dadoPorCusto).toBeUndefined();
    });
});

describe('MapaOpcoesElemental: campo Energia gasta', () => {
    const tecnica = (extra = {}) => ({ id: 't1', nome: 'Bola', custoValor: 10, custoValorMax: 30, energiaCombustao: 'mana', ...extra });
    const ficha = { mana: { atual: 10 }, combate: {} };
    const campo = () => screen.queryByLabelText('Energia gasta (%)');

    it('aparece com margem e energia na ficha', () => {
        render(<MapaOpcoesElemental tecnica={tecnica()} ficha={ficha} aoAjustar={vi.fn()} aoFechar={vi.fn()} />);
        expect(campo()).toBeTruthy();
        expect(campo().value).toBe('10');
    });
    it('nao aparece sem margem (custo max = custo ou vazio)', () => {
        render(<MapaOpcoesElemental tecnica={tecnica({ custoValorMax: 0 })} ficha={ficha} aoAjustar={vi.fn()} aoFechar={vi.fn()} />);
        expect(campo()).toBeNull();
        cleanup();
        render(<MapaOpcoesElemental tecnica={tecnica({ custoValorMax: 10 })} ficha={ficha} aoAjustar={vi.fn()} aoFechar={vi.fn()} />);
        expect(campo()).toBeNull();
    });
    it('nao aparece quando a ficha nao tem a energia da tecnica', () => {
        render(<MapaOpcoesElemental tecnica={tecnica({ energiaCombustao: 'aura' })} ficha={ficha} aoAjustar={vi.fn()} aoFechar={vi.fn()} />);
        expect(campo()).toBeNull();
    });
    it('nao aparece quando a Tecnica esta como Poder (e a ficha pode), mas aparece se a ficha nao pode', () => {
        const fichaPoder = { ...ficha, combate: { conjuraComoPoder: true } };
        render(<MapaOpcoesElemental tecnica={tecnica({ comoPoder: true })} ficha={fichaPoder} aoAjustar={vi.fn()} aoFechar={vi.fn()} />);
        expect(campo()).toBeNull();
        cleanup();
        render(<MapaOpcoesElemental tecnica={tecnica({ comoPoder: true })} ficha={ficha} aoAjustar={vi.fn()} aoFechar={vi.fn()} />);
        expect(campo()).toBeTruthy();
    });
    it('digitar e sair chama aoAjustar com { percCusto } e o id da tecnica', () => {
        const aoAjustar = vi.fn();
        render(<MapaOpcoesElemental tecnica={tecnica()} ficha={ficha} aoAjustar={aoAjustar} aoFechar={vi.fn()} />);
        fireEvent.change(campo(), { target: { value: '22' } });
        fireEvent.blur(campo());
        expect(aoAjustar).toHaveBeenCalledWith('t1', { percCusto: 22 });
    });
    it('esvaziar um valor salvo envia o minimo (nunca undefined)', () => {
        const aoAjustar = vi.fn();
        render(<MapaOpcoesElemental tecnica={tecnica({ percCusto: 25 })} ficha={ficha} aoAjustar={aoAjustar} aoFechar={vi.fn()} />);
        fireEvent.change(campo(), { target: { value: '' } });
        fireEvent.blur(campo());
        expect(aoAjustar).toHaveBeenCalledWith('t1', { percCusto: 10 });
    });
    it('sem tocar no campo, nada e ajustado', () => {
        const aoAjustar = vi.fn();
        render(<MapaOpcoesElemental tecnica={tecnica()} ficha={ficha} aoAjustar={aoAjustar} aoFechar={vi.fn()} />);
        fireEvent.blur(campo());
        expect(aoAjustar).not.toHaveBeenCalled();
    });
});
