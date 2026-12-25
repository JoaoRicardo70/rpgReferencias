import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClassificacaoPanel from './ClassificacaoPanel';
import useStore from '../../stores/useStore';
import { irParaCapitulo } from './testeNavegacaoFicha';

// ---------------------------------------------------------------------------
// QA — Regressão: os campos de texto da "Hierarquia da Alma" (Nome/Descrição de
// Poder, Infinity e Singularidade) ficavam presos num useState local (hTextos),
// só propagando pra minhaFicha.hierarquia quando o usuário clicava no botão
// dedicado "💾 SALVAR CLASSIFICAÇÃO NA ALMA". O botão "💾 Guardar Ficha" (na tela
// principal da Ficha) e o onBlur dos próprios campos (que chama
// salvarFichaSilencioso) nunca capturavam essas edições, porque a ficha em si
// nunca tinha sido alterada — dando a impressão de "nunca salva".
//
// Agora cada onChange já propaga direto pra minhaFicha.hierarquia (via
// atualizarTextoHierarquia -> updateFicha), no mesmo padrão usado pelo resto da
// Ficha — então tanto o onBlur quanto o "Guardar Ficha" da tela principal
// funcionam corretamente sem depender do botão dedicado.
// ---------------------------------------------------------------------------

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
}));

function montarMockUseStore(ficha, extra = {}) {
    const mockState = {
        minhaFicha: ficha,
        updateFicha: vi.fn((callback) => callback(ficha)),
        isMestre: true,
        ...extra,
    };
    useStore.mockImplementation((selector) => (selector ? selector(mockState) : mockState));
    return mockState;
}

describe('ClassificacaoPanel — persistência dos textos de Hierarquia (Poder/Infinity/Singularidade)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        cleanup();
    });

    it('editar o Nome da Singularidade já propaga pra minhaFicha.hierarquia.singularidadeNome imediatamente (não só ao clicar em Salvar)', () => {
        const ficha = { hierarquia: { singularidade: '3' } };
        const mockState = montarMockUseStore(ficha);
        render(<ClassificacaoPanel />);
        irParaCapitulo('singularidade');

        const inputNome = screen.getByPlaceholderText('Nome da Singularidade (Ex: All For One)');
        fireEvent.change(inputNome, { target: { value: 'Domínio das Sombras' } });

        expect(mockState.updateFicha).toHaveBeenCalled();
        expect(ficha.hierarquia.singularidadeNome).toBe('Domínio das Sombras');
    });

    it('editar a Descrição da Singularidade também propaga imediatamente pra ficha', () => {
        const ficha = { hierarquia: { singularidade: '3' } };
        montarMockUseStore(ficha);
        render(<ClassificacaoPanel />);
        irParaCapitulo('singularidade');

        const textarea = screen.getByPlaceholderText('Descreva como essa anomalia cósmica quebra as regras do universo...');
        fireEvent.change(textarea, { target: { value: 'Consome a luz de tudo ao redor.' } });

        expect(ficha.hierarquia.singularidadeDesc).toBe('Consome a luz de tudo ao redor.');
    });

    it('editar o Nome do Poder (Categoria 1) propaga pra minhaFicha.hierarquia.poderNome', () => {
        const ficha = { hierarquia: { poder: true } };
        montarMockUseStore(ficha);
        render(<ClassificacaoPanel />);

        const inputNome = screen.getByPlaceholderText('Nome do seu Poder (Ex: Chamas do Purgatório)');
        fireEvent.change(inputNome, { target: { value: 'Chamas da Alma' } });

        expect(ficha.hierarquia.poderNome).toBe('Chamas da Alma');
    });

    it('editar o Nome do Infinity (Categoria 2) propaga pra minhaFicha.hierarquia.infinityNome', () => {
        const ficha = { hierarquia: { infinity: true } };
        montarMockUseStore(ficha);
        render(<ClassificacaoPanel />);
        irParaCapitulo('infinity');

        const inputNome = screen.getByPlaceholderText('Nome do seu Infinity (Ex: Frio Zero Absoluto)');
        fireEvent.change(inputNome, { target: { value: 'Vazio Eterno' } });

        expect(ficha.hierarquia.infinityNome).toBe('Vazio Eterno');
    });

    // Nota: f.hierarquia em si nunca chega vazio/ausente na prática quando um campo de texto
    // está visível — salvarHierarquia() (o toggle de checkbox que liga Poder/Infinity/
    // Singularidade) já garante `if (!f.hierarquia) f.hierarquia = {}` antes de qualquer campo
    // de texto poder aparecer. O cenário real e alcançável é: hierarquia JÁ existe, mas ainda
    // não tem o campo específico sendo editado agora (ex.: acabou de ligar "Poder", ainda não
    // preencheu poderDesc) — exatamente o que este teste cobre.
    it('preenche um campo de texto ainda ausente numa ficha.hierarquia já existente, sem lançar erro', () => {
        const ficha = { hierarquia: { poder: true } }; // hierarquia existe, mas sem poderDesc ainda
        montarMockUseStore(ficha);
        render(<ClassificacaoPanel />);

        const textarea = screen.getByPlaceholderText('Descreva como a ressonância da sua habilidade se manifesta na realidade...');
        expect(() => fireEvent.change(textarea, { target: { value: 'Teste' } })).not.toThrow();
        expect(ficha.hierarquia.poderDesc).toBe('Teste');
    });

    it('jogador comum (isMestre=false) vê os campos de texto desabilitados', () => {
        const ficha = { hierarquia: { singularidade: '3', singularidadeNome: 'Original' } };
        montarMockUseStore(ficha, { isMestre: false });
        render(<ClassificacaoPanel />);
        irParaCapitulo('singularidade');

        const inputNome = screen.getByPlaceholderText('Nome da Singularidade (Ex: All For One)');
        expect(inputNome.disabled).toBe(true);
    });

    // Selar uma parte só esconde a parte do jogador: o texto já digitado continua na ficha e volta ao liberar de novo.
    it('selar "Poder" esconde a parte do jogador mas preserva o texto na ficha; liberar de novo reexibe o texto', () => {
        const ficha = { hierarquia: { poder: true } };
        montarMockUseStore(ficha);
        const { rerender } = render(<ClassificacaoPanel />);

        const descPlaceholder = 'Descreva como a ressonância da sua habilidade se manifesta na realidade...';
        fireEvent.change(screen.getByPlaceholderText(descPlaceholder), { target: { value: 'Chamas Eternas' } });
        expect(ficha.hierarquia.poderDesc).toBe('Chamas Eternas');

        // Sela o Poder pelo selo da faixa do topo.
        const seloPoder = [...document.querySelectorAll('.classif-selos label')].find(l => /Poder$|Poder\s*(liberado|selado)/.test(l.textContent.trim()) && !/Oculares/.test(l.textContent)).querySelector('input');
        fireEvent.click(seloPoder);
        expect(ficha.hierarquia.poder).toBe(false);
        expect(ficha.hierarquia.poderDesc).toBe('Chamas Eternas');

        // O jogador não vê mais a parte.
        montarMockUseStore(ficha, { isMestre: false });
        rerender(<ClassificacaoPanel />);
        expect(screen.queryByPlaceholderText(descPlaceholder)).toBeNull();

        // Liberado de novo (nova referência, como via Immer/Firebase): o texto volta.
        ficha.hierarquia = { ...ficha.hierarquia, poder: true };
        montarMockUseStore(ficha, { isMestre: false });
        rerender(<ClassificacaoPanel />);
        irParaCapitulo('poder');
        expect(screen.getByPlaceholderText(descPlaceholder).value).toBe('Chamas Eternas');
    });

    it('o botão dedicado "SALVAR CLASSIFICAÇÃO NA ALMA" continua funcionando normalmente (redundante, mas não quebra)', () => {
        const ficha = { hierarquia: { singularidade: '3' } };
        const mockState = montarMockUseStore(ficha);
        render(<ClassificacaoPanel />);
        irParaCapitulo('singularidade');

        const botao = screen.getByText(/SALVAR CLASSIFICAÇÃO NA ALMA/i);
        fireEvent.click(botao);

        expect(mockState.updateFicha).toHaveBeenCalled();
    });
});
