import React, { useState } from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import GatilhosEditor from './GatilhosEditor';

let ultima;
function Host({ inicial = [] }) {
    const [lista, setLista] = useState(inicial);
    ultima = lista;
    return <GatilhosEditor gatilhos={lista} onChange={setLista} />;
}
afterEach(() => cleanup());
const clicar = (nome) => fireEvent.click(screen.getByText(nome));
const mudar = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

describe('GatilhosEditor: perder Acoes', () => {
    it('cria, salva, reabre e salva de novo sem perder qual Acao e quantas', () => {
        render(<Host />);
        clicar('+ Novo gatilho');
        mudar('Nome do gatilho', 'Tontura');
        mudar('Evento do gatilho', 'turnoInicio');
        mudar('Tipo da ação', 'perderAcoes');
        mudar('Valor da ação', '2');
        mudar('Qual Ação se perde', 'todas');
        clicar('+ Ação');
        clicar('Salvar gatilho');
        expect(ultima[0].acoes).toEqual([{ tipo: 'perderAcoes', acao: 'todas', valor: 2 }]);
        expect(screen.getByText(/perder 2 de cada tipo de Ação/)).toBeTruthy();
        fireEvent.click(screen.getByLabelText('Editar gatilho Tontura'));
        clicar('Salvar gatilho');
        expect(ultima[0].acoes).toEqual([{ tipo: 'perderAcoes', acao: 'todas', valor: 2 }]);
    });
    it('sem valor digitado vira 1 Acao', () => {
        render(<Host />);
        clicar('+ Novo gatilho');
        mudar('Evento do gatilho', 'turnoInicio');
        mudar('Tipo da ação', 'perderAcoes');
        clicar('+ Ação');
        clicar('Salvar gatilho');
        expect(ultima[0].acoes).toEqual([{ tipo: 'perderAcoes', acao: 'padrao', valor: 1 }]);
    });
});
