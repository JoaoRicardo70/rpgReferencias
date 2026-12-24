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
const campo = (r) => screen.getByLabelText(r);
const mudar = (r, v) => fireEvent.change(campo(r), { target: { value: v } });
const COND = 'Só se o golpe for de';
const msg = { tipo: 'mensagem', texto: 'm' };
const montarCom = (extra) => normalizarGatilhos([{ id: 'x', nome: 'Aura', evento: { tipo: 'atingido' }, acoes: [msg], ...extra }]).gatilhos;
const editar = () => fireEvent.click(screen.getByLabelText('Editar gatilho Aura'));

describe('GatilhosEditor: golpe recebido e recuperar energia', () => {
    it('cria atingido + golpe_recebido + restaurarEnergia', () => {
        render(<Host />);
        clicar('+ Novo gatilho');
        mudar('Evento do gatilho', 'atingido');
        mudar(COND, 'fogo');
        mudar('Tipo da ação', 'restaurarEnergia');
        mudar('Como recupera a energia', 'percDanoRecebido');
        mudar('Energia recuperada', 'todas');
        mudar('Valor da ação', '30');
        clicar('+ Ação');
        clicar('Salvar gatilho');
        expect(ultima[0].condicoes).toEqual(['golpe_recebido:fogo']);
        expect(ultima[0].acoes).toEqual([{ tipo: 'restaurarEnergia', energia: 'todas', modo: 'percDanoRecebido', valor: 30 }]);
    });
    it('acao sem valor e recusada', () => {
        render(<Host />);
        clicar('+ Novo gatilho');
        mudar('Tipo da ação', 'restaurarEnergia');
        clicar('+ Ação');
        expect(screen.getByRole('alert').textContent).toContain('incompleta');
    });
    it('o campo so aparece em eventos de golpe', () => {
        render(<Host />);
        clicar('+ Novo gatilho');
        for (const ev of ['atingido', 'danoQueZeraria', 'vidaAbaixoDe']) { mudar('Evento do gatilho', ev); expect(screen.queryByLabelText(COND)).toBeTruthy(); }
        for (const ev of ['acertou', 'poderLigou']) { mudar('Evento do gatilho', ev); expect(screen.queryByLabelText(COND)).toBeNull(); }
    });
    it('reabrir e salvar nao perde condicoes, inclusive a segunda golpe_recebido', () => {
        const condicoes = ['golpe_recebido:fogo', 'em_combate', 'golpe_recebido:dano:energetico', 'vida_maior_que:10'];
        render(<Host inicial={montarCom({ condicoes })} />);
        editar();
        expect(campo(COND).value).toBe('fogo');
        clicar('Salvar gatilho');
        expect([...ultima[0].condicoes].sort()).toEqual([...condicoes].sort());
        editar();
        clicar('Salvar gatilho');
        expect(ultima[0].condicoes).toHaveLength(4);
    });
    it('trocar para "qualquer tipo" remove so a primeira', () => {
        render(<Host inicial={montarCom({ condicoes: ['golpe_recebido:fogo', 'golpe_recebido:dano:energetico'] })} />);
        editar();
        mudar(COND, '');
        clicar('Salvar gatilho');
        expect(ultima[0].condicoes).toEqual(['golpe_recebido:dano:energetico']);
    });
    it('evento que nao vem de golpe preserva a condicao intacta', () => {
        render(<Host inicial={montarCom({ evento: { tipo: 'acertou' }, condicoes: ['golpe_recebido:fogo'] })} />);
        editar();
        clicar('Salvar gatilho');
        expect(ultima[0].condicoes).toEqual(['golpe_recebido:fogo']);
    });
    it('mudar o evento para um sem golpe descarta a condicao do seletor', () => {
        render(<Host inicial={montarCom({ condicoes: ['golpe_recebido:fogo', 'em_combate'] })} />);
        editar();
        mudar('Evento do gatilho', 'acertou');
        clicar('Salvar gatilho');
        expect(ultima[0].condicoes).toEqual(['em_combate']);
    });
});
