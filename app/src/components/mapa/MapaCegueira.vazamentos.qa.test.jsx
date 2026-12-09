import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider } from './MapaFormContext';
import { MapaDadoAnimado, MapaHologramaAcao, MapaTecnicasRapidas } from './MapaCombate';
import { PoderesFormProvider } from '../poderes/PoderesFormContext';
import ReacaoPrompt from '../combate/ReacaoPrompt';
import DefesaEscolhaBarra from '../combate/DefesaEscolhaBarra';
import { abrirPedidoDeDefesa } from '../../services/escolhaDefesa';
import { enviarParaFeed } from '../../services/firebase-sync';
import useStore from '../../stores/useStore';

// 🕶️ Cego sem distinguir (nível 0/1): nenhuma tela por cima do Mapa pode dizer QUEM é o outro personagem.

vi.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('../../services/firebase-sync');

const ficha = (extra = {}) => ({ iniciativa: 10, posicoes: { default: { x: 1, y: 1, z: 0 } }, poderes: [], passivas: [], inventario: [], condicoes: [], acoes: { padrao: { max: 1, atual: 1 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } }, ...extra });
const alice = (extra = {}) => ficha({ condicoes: [{ id: 'cego', stacks: 1 }], ...extra });
function preparar(over = {}) {
    useStore.setState({
        meuNome: 'Alice', fichaDono: 'Alice', isMestre: false, mesaId: 'mesa-teste', abaAtiva: 'aba-mapa', alvoSelecionado: null, entidadeInspecionada: null,
        minhaFicha: alice(), personagens: { Bruno: ficha({ iniciativa: 1 }) }, feedCombate: [], divisorPoderMesa: 1,
        cenario: { ativa: 'default', percepcaoCegos: { Alice: 'vultos' } }, ...over,
    });
}
const texto = () => document.body.textContent;

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); window.alert = vi.fn(); preparar(); });
afterEach(() => cleanup());

describe('vazamentos de identidade para o personagem cego', () => {
    it('animação do dado de outro personagem não diz o nome dele', () => {
        render(<MapaFormProvider><MapaDadoAnimado /></MapaFormProvider>);
        act(() => useStore.setState({ feedCombate: [{ tipo: 'acerto', ts: Date.now(), nome: 'Bruno', rolagem: '<strong>15</strong>' }] }));
        expect(texto()).not.toContain('Bruno');
    });

    it('aviso de Reação não diz quem atacou', () => {
        render(<ReacaoPrompt />);
        act(() => useStore.setState({ feedCombate: [{ tipo: 'acerto', ts: Date.now(), nome: 'Bruno', alvosArea: [{ nome: 'Alice', acertou: true }] }] }));
        expect(screen.getByRole('dialog', { name: 'Usar Reação' })).toBeTruthy();
        expect(texto()).not.toContain('Bruno');
    });

    it('pedido de defesa (Esquiva/Bloqueio) não diz quem atacou', () => {
        preparar({ feedCombate: [{ tipo: 'sistema', nome: 'Bruno', ts: 1, defesaPedido: { id: 'p1', alvos: ['Alice'] } }] });
        render(<DefesaEscolhaBarra />);
        expect(screen.getByRole('region', { name: 'Escolha de defesa' })).toBeTruthy();
        expect(texto()).not.toContain('Bruno');
    });

    it('depois de atacar um vulto, a espera pela defesa não revela o alvo', () => {
        abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 5, nome: 'Alice', acertoTotal: 20 }, itens: [{ nome: 'Bruno' }], fichaAtacante: alice(), poderAtacante: null });
        preparar({ feedCombate: [enviarParaFeed.mock.calls[0][0]] });
        render(<DefesaEscolhaBarra />);
        expect(screen.getByRole('region', { name: 'Escolha de defesa' })).toBeTruthy();
        expect(texto()).not.toContain('Bruno');
    });

    it('lista de alvos de Habilidade no Livro de Combate não mostra nomes', () => {
        const poder = { id: 1, nome: 'Dom', categoria: 'habilidade', ativa: true, efeitos: [], efeitosPassivos: [], habilidades: [{ id: 'a', nome: 'Laço', tipo: 'livre', alvo: 'um', estados: [{ id: 'lento', stacks: 1 }] }] };
        preparar({ minhaFicha: alice({ poderes: [poder] }) });
        render(<PoderesFormProvider><MapaTecnicasRapidas /></PoderesFormProvider>);
        fireEvent.click(screen.getByRole('button', { name: 'Usar Laço' }));
        expect(screen.getByRole('button', { name: /Alice \(eu\)/ })).toBeTruthy();
        expect(texto()).not.toContain('Bruno');
    });

    it('moldura: aviso de sistema em meu nome não cita o outro (ex.: Deflexão)', () => {
        preparar({ feedCombate: [{ tipo: 'sistema', nome: 'Alice', ts: Date.now(), texto: '🔁 Deflexão de Alice: re-rolou o ataque de Bruno: ERROU.' }] });
        render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        expect(texto()).not.toContain('Bruno');
    });
});
