import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
    salvarCamposPersonagem: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), salvarCenarioCompleto: vi.fn(),
}));

import { UsoDiretoEditor } from './UsoDireto';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import { aplicarEfeitosDaHabilidade } from '../../services/habilidadesEfeitos';
import { habilidadeDoItem } from '../../core/usoDireto';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import { getFatorVida, getVidaMaxExibidaFicha, getPontosVidaTotal } from '../../core/danoProporcional';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const ficha = (poderes, extra = {}) => ({
    vida: stat(50000 * F), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes: poderes || [], inventario: [], passivas: [], combate: {}, ...extra,
});
const item = (dano) => ({ id: 'i1', nome: 'Rajada', categoria: 'habilidade', uso: 'direto', ativa: false, efeitos: [], efeitosPassivos: [], tipoAcao: 'livre', direto: { alvo: 'um', dano } });
const preparar = (dano) => {
    const minha = ficha([item(dano)]);
    useStore.setState({ minhaFicha: minha, meuNome: 'Heroi', personagens: { Heroi: minha, Goblin: ficha(null, { isNPC: true }) }, cenario: {}, isMestre: false, divisorPoderMesa: undefined });
};
const goblin = () => useStore.getState().personagens.Goblin;
const poder = () => useStore.getState().minhaFicha.poderes[0];
function aplicar(dano, rng = () => 0) {
    preparar(dano);
    const s = useStore.getState();
    const r = aplicarEfeitosDaHabilidade({ hab: habilidadeDoItem(poder()), poder: poder(), alvos: ['Goblin'], usuario: { nome: 'Heroi', souEuMesmo: true, updateFicha: s.updateFicha, salvar: vi.fn() }, rng });
    const [, novo] = sync.aplicarDanoDireto.mock.calls.at(-1);
    return { r, perda: (50000 * F - novo) / F };
}
const fator = () => getFatorVida(getVidaMaxExibidaFicha(goblin()), getPontosVidaTotal({}));

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); useStore.setState({ personagens: {}, cenario: {} }); });

describe('uso direto: o numero rolado e o dano', () => {
    it('300 fixo', () => expect(aplicar({ valor: '300' }).perda).toBe(300));
    it('4d10 sem a caixa: 4 no minimo, e o numero aparece no aviso', () => {
        const { r, perda } = aplicar({ valor: '4d10' });
        expect(perda).toBe(4);
        expect(r.textos.join()).toContain('4d10 = 4');
        expect(r.textosMestre.join()).toContain('Goblin: 4'); // com Disputa de Poder o numero vai para o Mestre
    });
    it('4d10 com a caixa: proporcional e o numero so para o Mestre', () => {
        const { r, perda } = aplicar({ valor: '4d10', proporcional: true });
        expect(fator()).toBeGreaterThan(1);
        expect(perda).toBe(Math.floor(4 * fator()));
        expect(r.textos.join()).toContain('Goblin sofreu o golpe');
    });
    it('500d6 (maximo) tira 3000', () => expect(aplicar({ valor: '500d6' }, () => 0.999999).perda).toBe(3000));
    it('300 fixo com a marca gravada continua 300', () => expect(aplicar({ valor: '300', proporcional: true }).perda).toBe(300));
});

describe('formulario do uso direto', () => {
    function Vivo() { const p = useStore(s => s.minhaFicha.poderes[0]); return <UsoDiretoEditor poder={p} />; }
    const abrir = () => fireEvent.click(screen.getByRole('button', { name: /Efeitos do uso direto/ }));
    const salvar = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar efeitos' }));
    const caixa = () => screen.queryByRole('checkbox', { name: /Proporcional à Vida do alvo/ });
    const campo = (v) => fireEvent.change(screen.getByDisplayValue(v), { target: { value: '4d10' } });
    it('caixa so aparece com dado; grava, reabre marcada e desmarca', () => {
        preparar({ valor: '300' });
        render(<Vivo />);
        abrir();
        expect(caixa()).toBeNull();
        campo('300');
        expect(caixa().checked).toBe(false);
        fireEvent.click(caixa());
        salvar();
        expect(poder().direto.dano).toEqual({ valor: '4d10', proporcional: true });
        abrir();
        expect(caixa().checked).toBe(true);
        fireEvent.click(caixa());
        salvar();
        expect(poder().direto.dano).toEqual({ valor: '4d10' });
    });
    it('trocar o dado por numero fixo descarta a marca; 500d6 e aceito', () => {
        preparar({ valor: '4d10', proporcional: true });
        render(<Vivo />);
        abrir();
        fireEvent.change(screen.getByDisplayValue('4d10'), { target: { value: '300' } });
        salvar();
        expect(poder().direto.dano).toEqual({ valor: '300' });
        abrir();
        fireEvent.change(screen.getByDisplayValue('300'), { target: { value: '500d6' } });
        salvar();
        expect(poder().direto.dano).toEqual({ valor: '500d6' });
    });
});
