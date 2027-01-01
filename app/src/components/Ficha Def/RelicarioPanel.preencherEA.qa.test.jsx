import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import RelicarioPanel from './RelicarioPanel';
import useStore from '../../stores/useStore';
import { EA_LV20 } from '../../core/relicarioEA';
import { salvarFichaSilencioso } from '../../services/firebase-sync';
import { irParaCapitulo } from './testeNavegacaoFicha';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

let estado;
function montar(arma, isMestre = true) {
    estado = {
        minhaFicha: { inventario: [], notas: [], armaEspiritual: arma }, meuNome: 'Heroi', isMestre,
        updateFicha: vi.fn((cb) => cb(estado.minhaFicha)),
        itemEditandoId: null, setItemEditandoId: vi.fn(), efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(), efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
    };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(estado) : estado));
    const r = render(<RelicarioPanel />);
    irParaCapitulo('altar', r.container);
    return r;
}
const botao = () => screen.queryByRole('button', { name: /Preencher com a EA LV20/ });

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('RelicarioPanel — Preencher com a EA LV20', () => {
    it('Mestre confirma: preenche só o vazio e salva (debounce)', () => {
        vi.useFakeTimers();
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        montar({ nome: 'EA', cantico: 'meu' });
        fireEvent.click(botao());
        vi.advanceTimersByTime(2000);
        const arma = estado.minhaFicha.armaEspiritual;
        expect(arma.cantico).toBe('meu');
        expect(arma.formas).toHaveLength(15);
        expect(arma.formasVerdadeiras).toHaveLength(16);
        expect(window.confirm.mock.calls[0][0]).not.toContain('Cântico,');
        expect(salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('cancelar não muda nada', () => {
        vi.spyOn(window, 'confirm').mockReturnValue(false);
        montar({ nome: 'EA' });
        fireEvent.click(botao());
        expect(Object.keys(estado.minhaFicha.armaEspiritual).filter(k => ['cantico', 'passivas', 'runas', 'formas', 'formasVerdadeiras'].includes(k))).toEqual([]);
    });
    it('jogador não vê o botão', () => { montar({ nome: 'EA' }, false); expect(botao()).toBeNull(); });
    it('outra arma não mostra o botão', () => { montar({ nome: 'Excalibur' }); expect(botao()).toBeNull(); });
    const listas = () => ({ nome: 'EA', cantico: 'a', passivas: [{ id: 1, texto: 'x' }], runas: [{ id: 2, texto: 'x' }], formas: [{ id: 3, configs: [] }], formasVerdadeiras: [{ id: 4, configs: [] }] });
    // Estágio completo = todos os Buffs da EA e algum estado ao acertar (cópia do documento).
    const buff = (est) => JSON.parse(JSON.stringify(EA_LV20.efeitosEstados[est]));
    it('EA já completa não mostra o botão', () => {
        montar({ ...listas(), efeitosEstados: { base: buff('base'), verdadeira: buff('verdadeira'), fantasma: buff('fantasma') } });
        expect(botao()).toBeNull();
    });
    it('Arma Espiritual com Base e Verdadeira preenchidas já está completa (o Fantasma não conta nela)', () => {
        montar({ ...listas(), efeitosEstados: { base: buff('base'), verdadeira: buff('verdadeira') } });
        expect(botao()).toBeNull();
    });
    it('falta o Buff de um estágio: o botão continua aparecendo', () => {
        // Na Arma Espiritual o estágio Fantasma não entra; falta o Buff da Verdadeira.
        montar({ ...listas(), efeitosEstados: { base: buff('base') } });
        expect(botao()).not.toBeNull();
    });
});
