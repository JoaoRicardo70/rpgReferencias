import React from 'react';
import { render, screen, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider } from './MapaFormContext';
import { MapaDadoAnimado } from './MapaCombate';
import ReacaoPrompt from '../combate/ReacaoPrompt';
import DefesaEscolhaBarra from '../combate/DefesaEscolhaBarra';
import useStore from '../../stores/useStore';

// Sondas de vazamento: o enganado NAO pode saber que Bruno (escondido por ilusao) agiu.
vi.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('../../services/firebase-sync');

const ficha = (extra = {}) => ({ iniciativa: 10, posicoes: { default: { x: 1, y: 1, z: 0 } }, poderes: [], passivas: [], inventario: [], condicoes: [], acoes: { padrao: { max: 1, atual: 1 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } }, ...extra });
const ilusao = { id: 'i1', usuario: 'Mestre1', poderId: 'p1', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }], mapa: { e1: { id: 'e1', tipo: 'esconder', quem: 'Bruno', cena: 'default' } } };
const texto = () => document.body.textContent;
beforeEach(() => {
    localStorage.clear(); vi.clearAllMocks(); window.alert = vi.fn();
    useStore.setState({ meuNome: 'Alice', fichaDono: 'Alice', isMestre: false, mesaId: 'm', abaAtiva: 'aba-mapa', minhaFicha: ficha(), divisorPoderMesa: 1, feedCombate: [], entidadeInspecionada: null,
        personagens: { Alice: ficha(), Bruno: ficha({ iniciativa: 20 }), Mestre1: ficha({ poderes: [{ id: 'p1', ativa: true }] }) }, cenario: { ativa: 'default', ilusoes: { i1: ilusao } } });
});
afterEach(() => cleanup());

describe('vazamentos para o enganado', () => {
    it('BUG (baixo): animacao do dado de Bruno mostra "alguem esta rolando..."', () => {
        render(<MapaFormProvider><MapaDadoAnimado /></MapaFormProvider>);
        act(() => useStore.setState({ feedCombate: [{ tipo: 'acerto', ts: Date.now(), nome: 'Bruno', rolagem: '<strong>15</strong>', alvoNome: 'Alice' }] }));
        expect(texto()).not.toContain('Bruno');
        expect(document.querySelector('.dado-quem')).toBeNull();
    });
    it('aviso de Reacao nao diz Bruno', () => {
        render(<ReacaoPrompt />);
        act(() => useStore.setState({ feedCombate: [{ tipo: 'acerto', ts: Date.now(), nome: 'Bruno', alvosArea: [{ nome: 'Alice', acertou: true }] }] }));
        expect(texto()).not.toContain('Bruno');
    });
    it('pedido de defesa nao diz Bruno', () => {
        useStore.setState({ feedCombate: [{ tipo: 'sistema', nome: 'Bruno', ts: 1, defesaPedido: { id: 'p1', alvos: ['Alice'] } }] });
        render(<DefesaEscolhaBarra />);
        expect(screen.getByRole('region', { name: 'Escolha de defesa' })).toBeTruthy();
        expect(texto()).not.toContain('Bruno');
    });
});
