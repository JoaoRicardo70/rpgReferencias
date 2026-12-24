import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach, vi } from 'vitest';

vi.mock('firebase/database', () => ({ ref: vi.fn(), get: vi.fn(), set: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {} }));
vi.mock('../../services/firebase-sync', () => ({ carregarFichaDoFirebase: vi.fn(), salvarFirebaseImediato: vi.fn() }));

import SessaoInfo from './SessaoInfo';
import useStore from '../../stores/useStore';

afterEach(() => cleanup());

describe('SessaoInfo: modo ausente', () => {
    it.each([[false], [true]])('mostra o botão do modo ausente (isMestre=%s), antes do Sair', (isMestre) => {
        useStore.setState({ jogadoresOnline: [], mesaId: 's', meuNome: 'Ana', isMestre, souMestreReal: isMestre, modoAusente: false, mesaMestres: {}, personagens: {} });
        render(<SessaoInfo aoTrocarPersonagem={() => {}} />);
        const botao = document.querySelector('.barra-sessao .sessao-botao-ausente');
        expect(botao).toBeTruthy();
        const sair = document.querySelector('.sessao-botao-sair');
        expect(botao.compareDocumentPosition(sair) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
});
