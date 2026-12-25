import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import DominioRacialFicha from './DominioRacialFicha';

vi.mock('../../services/firebase-sync', () => ({
    salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)), salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
}));

const RACAS = [
    { id: 'saiyajin', nome: 'Saiyajin', icone: '🐒', apelidos: [], herdaDe: '' },
    { id: 'humano', nome: 'Humano', icone: '', apelidos: [], herdaDe: '' },
];
const composta = (vis) => ({
    bio: { raca: 'Saiyajin', racaId: 'saiyajin', composicaoRacial: [{ racaId: 'saiyajin', percentual: 70, origem: 'nativa' }, { racaId: 'humano', percentual: 30, origem: 'adquirida' }], ...(vis ? { racaVisibilidade: vis } : {}) },
    poderes: [],
});
function montar(ficha, isMestre = false) {
    useStore.setState({ isMestre, souMestreReal: isMestre, meuNome: 'Kai', cenario: { racas: RACAS }, minhaFicha: ficha, personagens: {} });
    const r = render(<DominioRacialFicha />);
    const det = r.container.querySelector('details.composicao-ficha');
    const resumo = () => r.container.querySelector('summary .composicao-ficha-resumo');
    return { ...r, det, resumo };
}
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, cenario: {}, personagens: {} }); });

describe('Composição Racial recolhida', () => {
    it.each([['jogador', false], ['mestre', true]])('começa fechada, com título e resumo no summary (%s)', (_, isMestre) => {
        const { det, resumo, container } = montar(composta(), isMestre);
        expect(det.open).toBe(false);
        expect(det.hasAttribute('open')).toBe(false);
        expect(container.querySelector('summary h4').textContent).toBe('🧬 Composição Racial e Domínio');
        // Raça sem ícone próprio recebe o ícone padrão
        expect(resumo().textContent).toBe('🐒 Saiyajin 70% · 🧬 Humano 30%');
    });

    it('abre ao clicar no título e continua aberta depois de mudar a visibilidade', () => {
        const { det, container } = montar(composta());
        fireEvent.click(container.querySelector('summary'));
        expect(det.open).toBe(true);
        fireEvent.change(screen.getByLabelText('Visibilidade de Humano'), { target: { value: 'privada' } });
        expect(det.open).toBe(true);
    });

    it('Raça secreta não vaza no resumo do dono; o Mestre a vê', () => {
        const jogador = montar(composta({ humano: 'secreta' }));
        expect(jogador.resumo().textContent).toBe('🐒 Saiyajin 70%');
        expect(jogador.det.querySelector('summary').textContent).not.toMatch(/Humano|30%/);
        cleanup();
        expect(montar(composta({ humano: 'secreta' }), true).resumo().textContent).toContain('Humano 30%');
    });

    it('resumo acompanha a mudança de percentual', () => {
        const { resumo } = montar(composta());
        const nova = composta();
        nova.bio.composicaoRacial[0].percentual = 0;
        act(() => { useStore.setState({ minhaFicha: nova }); });
        expect(resumo().textContent).toContain('Saiyajin 0%');
    });

    it('raça em texto livre, sem composição: o resumo mostra a raça principal', () => {
        const { resumo, det } = montar({ bio: { raca: 'Ser das Brumas & <Éter>' }, poderes: [] });
        expect(det.open).toBe(false);
        expect(resumo().textContent).toBe('Ser das Brumas & <Éter>');
    });

    it('Mestre em ficha sem raça nenhuma: título sem resumo vazio', () => {
        const { resumo, det } = montar({ bio: {}, poderes: [] }, true);
        expect(det).not.toBeNull();
        expect(resumo()).toBeNull();
    });
});
