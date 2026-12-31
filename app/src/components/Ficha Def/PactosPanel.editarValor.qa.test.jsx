import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import PactosPanel from './PactosPanel';
import useStore from '../../stores/useStore';

// QA: editar o valor de um efeito de Pacto na própria linha (shared/ValorDoEfeito.jsx + core/editarEfeito.js).

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
}));

const efeitoAtivo = () => ({ nome: 'Garra', atributo: 'forca', propriedade: 'base', valor: '5', escopo: 'teste', quando: { tipo: 'x' } });
const efeitoPassivo = () => ({ nome: 'Casca', atributo: 'constituicao', propriedade: 'mult', valor: 3, marca: true });

function fichaComPacto(overrides = {}) {
    return {
        vida: { base: 100 }, mana: { base: 100 }, aura: { base: 100 }, chakra: { base: 100 }, corpo: { base: 100 },
        divisores: {}, bio: {}, estetica: {}, labels: {},
        seresSelados: [{
            id: '1', nome: 'Espirito', descricao: 'antigo', elemento: 'Vento', classe: '', zeraCusto: true, ativo: false,
            efeitos: [efeitoAtivo()], efeitosPassivos: [efeitoPassivo()], formas: [], formaAtivaId: null, configAtivaId: null,
        }],
        ...overrides,
    };
}

let estado;
function montar(ficha) {
    estado = { minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), meuNome: 'Heroi' };
    useStore.mockImplementation((selector) => (selector ? selector(estado) : estado));
    return render(<PactosPanel />);
}

const clicar = (nome) => fireEvent.click(screen.getByRole('button', { name: nome }));
const abrirEdicao = () => clicar('Editar Espirito');
const salvar = () => clicar(/SALVAR MUDANÇAS/);
const campo = (nome) => screen.getByLabelText(`Valor de ${nome}`);

function digitar(el, texto) {
    act(() => el.focus());
    fireEvent.change(el, { target: { value: texto } });
}
function editar(el, texto) {
    digitar(el, texto);
    act(() => el.blur());
}

function criarEfeito(tipo, nome, atributo, valor) {
    fireEvent.change(screen.getByLabelText(`Nome do efeito (${tipo})`), { target: { value: nome } });
    fireEvent.change(screen.getByLabelText(`Atributo do efeito (${tipo})`), { target: { value: atributo } });
    fireEvent.change(screen.getByLabelText(`Valor do efeito (${tipo})`), { target: { value: valor } });
    clicar(`Adicionar efeito ${tipo}`);
}

beforeEach(() => {
    vi.clearAllMocks();
    window.alert = vi.fn();
    window.confirm = vi.fn(() => true);
});
afterEach(() => cleanup());

describe('Pacto existente: editar valor', () => {
    it.each([
        ['ativo', 'Garra', 'efeitos', '12', '12'],
        ['passivo', 'Casca', 'efeitosPassivos', '7', 7],
    ])('buff %s: salvar grava só o valor novo, sem mutar a ficha antes', (_t, nome, chave, digitado, gravado) => {
        const ficha = fichaComPacto();
        const original = structuredClone(ficha.seresSelados[0]);
        const objetoEfeito = ficha.seresSelados[0][chave][0];
        const copiaEfeito = structuredClone(objetoEfeito);
        montar(ficha);
        abrirEdicao();
        editar(campo(nome), digitado);

        expect(campo(nome).value).toBe(digitado);
        expect(ficha.seresSelados[0]).toEqual(original);
        expect(objetoEfeito).toEqual(copiaEfeito);
        expect(estado.updateFicha).not.toHaveBeenCalled();

        salvar();
        const esperado = structuredClone(original);
        esperado[chave][0].valor = gravado;
        expect(ficha.seresSelados).toHaveLength(1);
        expect(ficha.seresSelados[0]).toEqual(esperado);
    });

    it('cancelar descarta o valor editado e reabrir mostra o antigo', () => {
        const ficha = fichaComPacto();
        const original = structuredClone(ficha.seresSelados);
        montar(ficha);
        abrirEdicao();
        editar(campo('Garra'), '99');
        editar(campo('Casca'), '98');
        clicar('CANCELAR');
        expect(ficha.seresSelados).toEqual(original);
        expect(estado.updateFicha).not.toHaveBeenCalled();
        abrirEdicao();
        expect(campo('Garra').value).toBe('5');
        expect(campo('Casca').value).toBe('3');
    });

    it('Enter confirma o valor', () => {
        const ficha = fichaComPacto();
        montar(ficha);
        abrirEdicao();
        digitar(campo('Garra'), '15');
        fireEvent.keyDown(campo('Garra'), { key: 'Enter' });
        salvar();
        expect(ficha.seresSelados[0].efeitos[0].valor).toBe('15');
    });

    it('Esc desfaz, sem alert, e o salvar grava o antigo', () => {
        const ficha = fichaComPacto();
        montar(ficha);
        abrirEdicao();
        digitar(campo('Garra'), '50');
        fireEvent.keyDown(campo('Garra'), { key: 'Escape' });
        expect(campo('Garra').value).toBe('5');
        expect(window.alert).not.toHaveBeenCalled();
        editar(campo('Garra'), '6');
        expect(campo('Garra').value).toBe('6');
        digitar(campo('Garra'), '77');
        fireEvent.keyDown(campo('Garra'), { key: 'Escape' });
        salvar();
        expect(ficha.seresSelados[0].efeitos[0].valor).toBe('6');
    });

    it.each(['abc', '', '   ', 'Infinity', '1,2,3'])('valor inválido %j volta ao antigo com alert', (ruim) => {
        const ficha = fichaComPacto();
        montar(ficha);
        abrirEdicao();
        editar(campo('Garra'), ruim);
        expect(campo('Garra').value).toBe('5');
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(window.alert.mock.calls[0][0]).toContain('O valor continua 5');
        salvar();
        expect(ficha.seresSelados[0].efeitos[0].valor).toBe('5');
    });

    it.each([['2,5', '2.5'], ['-2,5', '-2.5'], ['0', '0'], ['-1', '-1']])('editar para %s grava %s', (digitado, gravado) => {
        const ficha = fichaComPacto();
        montar(ficha);
        abrirEdicao();
        editar(campo('Garra'), digitado);
        expect(campo('Garra').value).toBe(gravado);
        salvar();
        expect(ficha.seresSelados[0].efeitos[0].valor).toBe(gravado);
    });

    it('valor numérico guardado continua número ao editar com "2,5"', () => {
        const ficha = fichaComPacto();
        montar(ficha);
        abrirEdicao();
        editar(campo('Casca'), '2,5');
        salvar();
        expect(ficha.seresSelados[0].efeitosPassivos[0].valor).toBe(2.5);
    });

    it('o cartão de leitura mostra os valores novos após salvar', () => {
        montar(fichaComPacto());
        expect(screen.getByText('Garra: forca base +5')).toBeDefined();
        abrirEdicao();
        editar(campo('Garra'), '-4');
        editar(campo('Casca'), '8');
        expect(screen.getByText('Garra: forca base +5')).toBeDefined();
        salvar();
        expect(screen.getByText('Garra: forca base -4')).toBeDefined();
        expect(screen.getByText('Passivo · Casca: constituicao mult +8')).toBeDefined();
        expect(screen.queryByText('Garra: forca base +5')).toBeNull();
    });
});

describe('Pacto: dano_dados, poder_direto, chips e ca', () => {
    const comEfeitos = (efeitos) => {
        const f = fichaComPacto();
        f.seresSelados[0].efeitos = efeitos;
        f.seresSelados[0].efeitosPassivos = [];
        return f;
    };

    it('dano_dados: edita para 20d6 e recusa inválido', () => {
        const ficha = comEfeitos([{ nome: 'Chama', atributo: 'dano_dados', propriedade: 'base', valor: '2d6' }]);
        montar(ficha);
        abrirEdicao();
        editar(campo('Chama'), '20d6');
        expect(campo('Chama').value).toBe('20d6');
        editar(campo('Chama'), '50');
        expect(campo('Chama').value).toBe('20d6');
        editar(campo('Chama'), 'xd6');
        expect(campo('Chama').value).toBe('20d6');
        expect(window.alert).toHaveBeenCalledTimes(2);
        salvar();
        expect(ficha.seresSelados[0].efeitos[0]).toEqual({ nome: 'Chama', atributo: 'dano_dados', propriedade: 'base', valor: '20d6' });
    });

    it('poder_direto: está no seletor, é criado e editado', () => {
        const ficha = comEfeitos([{ nome: 'Aurea', atributo: 'poder_direto', propriedade: 'base', valor: '10' }]);
        montar(ficha);
        abrirEdicao();
        const opcoes = [...screen.getByLabelText('Atributo do efeito (ativo)').options].map(o => o.value);
        expect(opcoes).toContain('poder_direto');
        editar(campo('Aurea'), '1,5');
        criarEfeito('passivo', 'Brilho', 'poder_direto', '3');
        editar(campo('Brilho'), '4');
        salvar();
        expect(ficha.seresSelados[0].efeitos[0]).toMatchObject({ atributo: 'poder_direto', valor: '1.5' });
        expect(ficha.seresSelados[0].efeitosPassivos[0]).toMatchObject({ atributo: 'poder_direto', valor: '4' });
    });

    it('remover o primeiro chip mantém o valor do segundo (mesmo após editar os dois)', () => {
        const ficha = comEfeitos([
            { nome: 'Um', atributo: 'forca', propriedade: 'base', valor: '1' },
            { nome: 'Dois', atributo: 'destreza', propriedade: 'base', valor: '2' },
        ]);
        montar(ficha);
        abrirEdicao();
        editar(campo('Um'), '11');
        editar(campo('Dois'), '22');
        clicar('Remover Um');
        expect(screen.queryByLabelText('Valor de Um')).toBeNull();
        expect(campo('Dois').value).toBe('22');
        salvar();
        expect(ficha.seresSelados[0].efeitos).toEqual([{ nome: 'Dois', atributo: 'destreza', propriedade: 'base', valor: '22' }]);
    });

    it('o efeito ca aparece nos dois seletores e é gravado', () => {
        const ficha = comEfeitos([]);
        montar(ficha);
        abrirEdicao();
        for (const tipo of ['ativo', 'passivo']) {
            const opcoes = [...screen.getByLabelText(`Atributo do efeito (${tipo})`).options].map(o => o.value);
            expect(opcoes).toContain('ca');
        }
        criarEfeito('ativo', 'Escama', 'ca', '2');
        editar(campo('Escama'), '4');
        salvar();
        expect(ficha.seresSelados[0].efeitos).toEqual([{ nome: 'Escama', atributo: 'ca', propriedade: 'base', valor: '4' }]);
    });
});

describe('Pacto novo (rascunho)', () => {
    const vazia = () => fichaComPacto({ seresSelados: [] });

    it('cria com "2,5", edita no rascunho (ativo e passivo) e forja com os valores novos', () => {
        const ficha = vazia();
        montar(ficha);
        fireEvent.change(screen.getByLabelText('Nome da Entidade'), { target: { value: 'Espirito' } });
        criarEfeito('ativo', 'Garra', 'forca', '2,5');
        criarEfeito('passivo', 'Casca', 'constituicao', '2,5');
        expect(campo('Garra').value).toBe('2.5');
        expect(campo('Casca').value).toBe('2.5');
        editar(campo('Garra'), '3,5');
        editar(campo('Casca'), '9');
        expect(ficha.seresSelados).toHaveLength(0);
        clicar('+ FORJAR PACTO');
        expect(ficha.seresSelados[0].efeitos).toEqual([{ nome: 'Garra', atributo: 'forca', propriedade: 'base', valor: '3.5' }]);
        expect(ficha.seresSelados[0].efeitosPassivos).toEqual([{ nome: 'Casca', atributo: 'constituicao', propriedade: 'base', valor: '9' }]);
        expect(screen.getByText('Garra: forca base +3.5')).toBeDefined();
    });

    it('rascunho: inválido volta com alert e Esc desfaz', () => {
        montar(vazia());
        criarEfeito('ativo', 'Garra', 'forca', '5');
        editar(campo('Garra'), 'muito');
        expect(campo('Garra').value).toBe('5');
        expect(window.alert).toHaveBeenCalledTimes(1);
        digitar(campo('Garra'), '8');
        fireEvent.keyDown(campo('Garra'), { key: 'Escape' });
        expect(campo('Garra').value).toBe('5');
    });

    it('dano_dados: criação inválida é recusada; 20d6 entra e o inválido na edição volta', () => {
        montar(vazia());
        criarEfeito('ativo', 'Chama', 'dano_dados', '20');
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(screen.queryByLabelText('Valor de Chama')).toBeNull();
        criarEfeito('ativo', 'Chama', 'dano_dados', '20d6');
        expect(campo('Chama').value).toBe('20d6');
        editar(campo('Chama'), '2,5');
        expect(campo('Chama').value).toBe('20d6');
        expect(window.alert).toHaveBeenCalledTimes(2);
    });
});
