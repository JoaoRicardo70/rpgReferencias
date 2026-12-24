import React, { useState } from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import GatilhosEditor from './GatilhosEditor';
import { normalizarGatilhos } from '../../core/gatilhos';

let ultima;
function Host({ inicial = [] }) {
    const [lista, setLista] = useState(inicial);
    ultima = lista;
    return <GatilhosEditor gatilhos={lista} onChange={setLista} />;
}
afterEach(() => cleanup());
const clicar = (n) => fireEvent.click(screen.getByText(n));
const mudar = (r, v) => fireEvent.change(screen.getByLabelText(r), { target: { value: v } });

describe('GatilhosEditor: acoes no atacante e falha critica', () => {
    it('cria inimigoErrou falha_critica + debuff + estado', () => {
        render(<Host />);
        clicar('+ Novo gatilho');
        mudar('Evento do gatilho', 'inimigoErrou');
        fireEvent.click(screen.getByLabelText('Só em falha crítica'));
        mudar('Tipo da ação', 'debuffNoAtacante');
        mudar('Valor da ação', '5');
        mudar('O que o atacante perde', 'resistencia');
        mudar('Turnos do atacante', '2');
        clicar('+ Ação');
        mudar('Tipo da ação', 'estadoNoAtacante');
        mudar('Estado', 'membroinutil');
        mudar('Duração do estado (turnos, vazio = até remover)', '3');
        clicar('+ Ação');
        clicar('Salvar gatilho');
        expect(ultima[0].evento).toEqual({ tipo: 'inimigoErrou', nivel: 'falha_critica' });
        expect(ultima[0].acoes).toEqual([
            { tipo: 'debuffNoAtacante', atributo: 'resistencia', valor: 5, duracao: 2 },
            { tipo: 'estadoNoAtacante', estado: 'membroinutil', stacks: 1, duracao: 3 },
        ]);
    });
    it('debuff sem valor nao entra', () => {
        render(<Host />);
        clicar('+ Novo gatilho');
        mudar('Tipo da ação', 'debuffNoAtacante');
        clicar('+ Ação');
        expect(screen.getByRole('alert').textContent).toContain('incompleta');
    });
    it('editar preserva o nivel; desmarcar remove', () => {
        const inicial = normalizarGatilhos([{ id: 'x', nome: 'Aparar', evento: { tipo: 'errou', nivel: 'falha_critica' }, acoes: [{ tipo: 'mensagem', texto: 'm' }] }]).gatilhos;
        render(<Host inicial={inicial} />);
        fireEvent.click(screen.getByLabelText('Editar gatilho Aparar'));
        expect(screen.getByLabelText('Só em falha crítica').checked).toBe(true);
        clicar('Salvar gatilho');
        expect(ultima[0].evento).toEqual({ tipo: 'errou', nivel: 'falha_critica' });
        fireEvent.click(screen.getByLabelText('Editar gatilho Aparar'));
        fireEvent.click(screen.getByLabelText('Só em falha crítica'));
        clicar('Salvar gatilho');
        expect(ultima[0].evento).toEqual({ tipo: 'errou' });
    });
});
