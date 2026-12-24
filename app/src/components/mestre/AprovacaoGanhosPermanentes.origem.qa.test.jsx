import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import AprovacaoGanhosPermanentes from './AprovacaoGanhosPermanentes';

afterEach(cleanup);
const item = (nome, origem) => ({ nome, pendencias: { temPendencia: true, adaptacao: { pct: 15, turnos: 2, soma: 30, ...(origem ? { origem } : {}) }, derivados: null } });

describe('AprovacaoGanhosPermanentes: origem da Adaptação', () => {
    it('mostra "Vem de ..." só em quem tem origem', () => {
        render(<AprovacaoGanhosPermanentes itens={[item('Heroi', 'Poder A (Infinity)'), item('Aliado')]} aoConfirmar={() => {}} aoCancelar={() => {}} />);
        expect(screen.getByTestId('aprovacao-secao-Heroi-adaptacao').textContent).toContain('Vem de Poder A (Infinity)');
        expect(screen.getByTestId('aprovacao-item-Aliado').textContent).not.toContain('Vem de');
    });
});
