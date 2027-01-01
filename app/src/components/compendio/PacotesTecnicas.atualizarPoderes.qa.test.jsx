import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-config', () => ({ db: {} }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));
vi.mock('../../services/registro-sync', () => ({ salvarModelo: vi.fn() }));
vi.mock('../../core/pacotesTecnicas', async (importar) => ({ ...(await importar()), PACOTES_TECNICAS: [] }));

import PacotesTecnicas from './PacotesTecnicas';
import useStore from '../../stores/useStore';
import { salvarFichaAlvoSilencioso } from '../../services/firebase-sync';
import { PACOTES_PODERES, poderesDoPacote } from '../../core/pacotesPoderes';

const FENIX = 'Fênix do Natsu';
const pacote = () => poderesDoPacote(PACOTES_PODERES.find(p => p.id === 'natsu-fenix'));
// A ficha tem o pacote inteiro, menos as Reduções de Custo da Fênix Negra.
const semCusto = () => pacote().map((p, i) => ({ ...p, id: i + 1, ...(p.nome === 'Fênix Negra' ? { efeitosPassivos: p.efeitosPassivos.filter(e => e.propriedade !== 'reducaocusto') } : {}) }));
const seletor = () => screen.getByLabelText(`Entregar ${FENIX} para`);
const botao = (re) => Array.from(seletor().closest('.pacote-tecnicas').querySelectorAll('button')).find(b => re.test(b.textContent));
const original = useStore.getState().updateFichaAlvo;
const fichaDoAluno = () => useStore.getState().personagens.Aluno;

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ isMestre: true, meuNome: 'Narrador', minhaFicha: { poderes: [] }, updateFichaAlvo: original, personagens: { Aluno: { poderes: semCusto() } } });
    render(<PacotesTecnicas modelos={{}} carregado />);
    fireEvent.change(seletor(), { target: { value: 'Aluno' } });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('PacotesTecnicas: atualização de poderes', () => {
    it('o botão conta o poder a atualizar', () => expect(botao(/Entregar/).textContent).toBe('🎁 Entregar 1'));
    it('a confirmação lista as passivas novas; cancelar não muda nada', () => {
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
        const antes = JSON.stringify(fichaDoAluno());
        fireEvent.click(botao(/Entregar/));
        const texto = confirmar.mock.calls[0][0];
        expect(texto).toContain('ou ser atualizados');
        expect(texto).toContain('Fênix Negra');
        expect(texto).toContain('Custo das habilidades Yin -1/4');
        expect(JSON.stringify(fichaDoAluno())).toBe(antes);
        expect(salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
    });
    it('confirmar acrescenta, salva, avisa e o botão vira "Já tem todos"', () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        fireEvent.click(botao(/Entregar/));
        expect(fichaDoAluno().poderes[0].efeitosPassivos.filter(e => e.propriedade === 'reducaocusto')).toHaveLength(2);
        expect(salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Aluno');
        expect(screen.getByRole('status').textContent).toBe('✔ No Grimório de Aluno: 1 que já existia ganhou os efeitos novos do pacote. Os efeitos que já estavam na ficha não mudaram.');
        expect(botao(/Já tem todos/).disabled).toBe(true);
    });
});
