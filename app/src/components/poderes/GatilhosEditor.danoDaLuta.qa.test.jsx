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
const clicar = (nome) => fireEvent.click(screen.getByText(nome));
const mudar = (rotulo, value) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });

describe('curar com % do dano sofrido na luta', () => {
    it('cria e salva; reabrir e salvar mantem', () => {
        render(<Host />);
        clicar('+ Novo gatilho');
        mudar('Nome do gatilho', 'Recompor');
        mudar('Evento do gatilho', 'fimDeLuta');
        mudar('Tipo da ação', 'curar');
        mudar('Porcentagem de quê', 'percDanoDaLuta');
        mudar('Valor da ação', '40');
        clicar('+ Ação');
        clicar('Salvar gatilho');
        expect(ultima[0].acoes).toEqual([{ tipo: 'curar', modo: 'percDanoDaLuta', valor: 40 }]);
        expect(screen.getByText(/curar 40% do dano sofrido na luta/)).toBeTruthy();
        fireEvent.click(screen.getByLabelText('Editar gatilho Recompor'));
        clicar('Salvar gatilho');
        expect(ultima[0].acoes[0].modo).toBe('percDanoDaLuta');
    });
    it('padrao continua sendo % da Vida maxima', () => {
        render(<Host />);
        clicar('+ Novo gatilho');
        mudar('Tipo da ação', 'curar');
        mudar('Valor da ação', '10');
        clicar('+ Ação');
        clicar('Salvar gatilho');
        expect(ultima[0].acoes[0]).toEqual({ tipo: 'curar', modo: 'percMax', valor: 10 });
    });
    it.each(['fixo', 'percAtual', 'percMax'])('editar gatilho antigo de curar %s nao altera a acao', (modo) => {
        const g = normalizarGatilhos([{ id: 'a', nome: 'Velho', evento: { tipo: 'fimDeLuta' }, acoes: [{ tipo: 'curar', modo, valor: 25 }] }]).gatilhos;
        render(<Host inicial={g} />);
        fireEvent.click(screen.getByLabelText('Editar gatilho Velho'));
        mudar('Nome do gatilho', 'Novo');
        clicar('Salvar gatilho');
        expect(ultima[0].acoes).toEqual([{ tipo: 'curar', modo, valor: 25 }]);
    });
});
