import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { produce } from 'immer';
import AdaptacaoOrigem from './AdaptacaoOrigem';

afterEach(cleanup);

const poderes = () => [
    { id: 'p1', nome: 'Poder A', categoria: 'poder', ativa: false },
    { id: 'p2', nome: 'Poder B', categoria: 'infinity', ativa: true },
    { id: 's1', nome: 'Segredo X', categoria: 'poder', secreta: true, ativa: true },
    { id: 'd1', nome: 'Direto D', categoria: 'habilidade', uso: 'direto' },
];
const fichaBase = (origem) => ({ poderes: poderes(), combate: origem ? { adaptacaoOrigem: origem } : {} });

const api = {};
function Palco({ inicial, salvar }) {
    const [ficha, setFicha] = useState(inicial);
    api.ficha = ficha; api.trocar = setFicha;
    return <AdaptacaoOrigem ficha={ficha} salvar={salvar} updateFicha={(cb) => setFicha((f) => produce(f, (d) => { cb(d); }))} />;
}
function montar(origem) {
    const salvar = vi.fn();
    render(<Palco inicial={fichaBase(origem)} salvar={salvar} />);
    return salvar;
}
const gravada = () => api.ficha.combate.adaptacaoOrigem;
const origemSel = () => screen.getByLabelText('De onde vem esta Adaptação');
const quando = () => screen.queryByLabelText('Quando ela age');
const nomeLivre = () => screen.queryByLabelText('Nome da origem (aparece no Feed para todos)');
const como = () => screen.queryByLabelText('Como ela funciona neste personagem (opcional)');
const escolher = (v) => fireEvent.change(origemSel(), { target: { value: v } });
const digitar = (el, v) => { fireEvent.change(el, { target: { value: v } }); fireEvent.blur(el); };

describe('AdaptacaoOrigem', () => {
    it('sem origem: "Não definida" e nenhum campo extra; ficha nula não quebra', () => {
        montar();
        expect(origemSel().value).toBe('');
        expect(quando()).toBeNull(); expect(como()).toBeNull(); expect(nomeLivre()).toBeNull();
        cleanup();
        expect(() => render(<AdaptacaoOrigem ficha={undefined} updateFicha={() => {}} salvar={() => {}} />)).not.toThrow();
    });
    it('escolher item grava e salva; trocar de item mantém "como" e exige', () => {
        const salvar = montar();
        escolher('p1');
        expect(gravada()).toStrictEqual({ tipo: 'poder', id: 'p1', nome: 'Poder A' });
        expect(salvar).toHaveBeenCalledTimes(1);
        digitar(como(), '  converte dano  ');
        fireEvent.change(quando(), { target: { value: 'ativa' } });
        escolher('p2');
        expect(gravada()).toStrictEqual({ tipo: 'poder', id: 'p2', nome: 'Poder B', exige: true, como: 'converte dano' });
        expect(screen.getByText('Poder B', { selector: 'strong' }).closest('p').textContent).toContain('(Infinity)');
    });
    it('"Outra" grava o nome padrão; "Não definida" apaga', () => {
        montar();
        escolher('__livre__');
        expect(gravada()).toStrictEqual({ tipo: 'livre', nome: 'Outra origem' });
        expect(nomeLivre().value).toBe('Outra origem');
        expect(quando()).toBeNull();
        escolher('');
        expect(gravada()).toBeUndefined();
    });
    it('trocar de item secreto para "Outra" NÃO copia o nome', () => {
        montar({ tipo: 'poder', id: 's1', nome: 'Segredo X', exige: true });
        escolher('__livre__');
        expect(gravada()).toStrictEqual({ tipo: 'livre', nome: 'Outra origem' });
        expect(nomeLivre().value).not.toContain('Segredo');
    });
    it('Passiva/Ativa grava e retira exige, com aviso de parada', () => {
        const salvar = montar({ tipo: 'poder', id: 'p1', nome: 'Poder A' });
        expect(quando().value).toBe('passiva');
        expect(screen.queryByRole('status')).toBeNull();
        fireEvent.change(quando(), { target: { value: 'ativa' } });
        expect(gravada().exige).toBe(true);
        expect(screen.getByRole('status').textContent).toContain('Poder A está desligado(a) ou anulado(a)');
        fireEvent.change(quando(), { target: { value: 'passiva' } });
        expect('exige' in gravada()).toBe(false);
        expect(screen.queryByRole('status')).toBeNull();
        expect(salvar).toHaveBeenCalledTimes(2);
    });
    it('item de uso direto não tem Passiva/Ativa nem aviso, mesmo com exige gravado', () => {
        montar({ tipo: 'poder', id: 'd1', nome: 'Direto D', exige: true });
        expect(quando()).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('item fora da ficha: opção marcada como ausente e aviso quando ativa', () => {
        montar({ tipo: 'poder', id: 'zz', nome: 'Sumido', exige: true });
        expect(origemSel().value).toBe('zz');
        expect(origemSel().selectedOptions[0].textContent).toBe('Sumido (não está mais na ficha)');
        expect(screen.getByRole('status').textContent).toContain('não está mais na ficha');
    });
    it('id mudou: a seleção aponta para o item achado pelo nome', () => {
        montar({ tipo: 'poder', id: 'antigo', nome: 'Poder B' });
        expect(origemSel().value).toBe('p2');
    });
    it('origem automática do modelo: aparece no selo, seleção continua "Não definida"', () => {
        const f = fichaBase();
        f.poderes[0].modelo = { adaptacao: { ligou: true } };
        render(<Palco inicial={f} salvar={() => {}} />);
        expect(origemSel().value).toBe('');
        expect(screen.getByText('Poder A', { selector: 'strong' }).closest('p').textContent).toContain('o modelo que a ligou');
    });
    it('texto só grava ao sair do campo, e não grava sem mudança', () => {
        const salvar = montar({ tipo: 'livre', nome: 'Treino' });
        fireEvent.change(nomeLivre(), { target: { value: 'Mutação' } });
        fireEvent.change(como(), { target: { value: 'sangue' } });
        expect(salvar).not.toHaveBeenCalled();
        expect(gravada()).toStrictEqual({ tipo: 'livre', nome: 'Treino' });
        fireEvent.blur(nomeLivre());
        expect(gravada().nome).toBe('Mutação');
        expect(salvar).toHaveBeenCalledTimes(1);
        fireEvent.blur(nomeLivre());
        expect(salvar).toHaveBeenCalledTimes(1);
    });
    it('limites de tamanho nos campos', () => {
        montar({ tipo: 'livre', nome: 'Treino' });
        expect(nomeLivre().maxLength).toBe(60); expect(como().maxLength).toBe(300);
    });
    it('apagar o nome livre volta ao padrão (gravado e na tela)', () => {
        montar({ tipo: 'livre', nome: 'Treino' });
        digitar(nomeLivre(), '   ');
        expect(gravada().nome).toBe('Outra origem');
        expect(nomeLivre().value).toBe('Outra origem');
    });
    it('apagar o nome quando ele JÁ é o padrão: o campo continua mostrando o padrão', () => {
        montar({ tipo: 'livre', nome: 'Outra origem' });
        digitar(nomeLivre(), '');
        expect(gravada().nome).toBe('Outra origem');
        expect(nomeLivre().value).toBe('Outra origem');
    });
    it('trocar a ficha mostra os valores da outra', () => {
        montar({ tipo: 'livre', nome: 'Treino', como: 'um' });
        act(() => api.trocar(fichaBase({ tipo: 'livre', nome: 'Herança', como: 'dois' })));
        expect(nomeLivre().value).toBe('Herança'); expect(como().value).toBe('dois');
        act(() => api.trocar(fichaBase({ tipo: 'poder', id: 'p2', nome: 'Poder B' })));
        expect(origemSel().value).toBe('p2'); expect(como().value).toBe(''); expect(nomeLivre()).toBeNull();
        act(() => api.trocar(fichaBase()));
        expect(origemSel().value).toBe('');
    });
});
