import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import useStore from '../../stores/useStore';
import AuraTurnoEditor from './AuraTurnoEditor';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from './EfeitosHabilidadeCampos';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(),
    salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

const item = (extra = {}) => ({ id: 'h1', nome: 'Aura Relampago', categoria: 'habilidade', ...extra });
const Envoltorio = () => { const poder = useStore(s => s.minhaFicha.poderes[0]); return <AuraTurnoEditor poder={poder} />; };
const montar = (poder) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, poderes: [poder] }, personagens: {}, cenario: { ativa: 'c1' } });
    return render(<Envoltorio />);
};
const salvo = () => useStore.getState().minhaFicha.poderes[0].auraTurno;
const abrir = () => fireEvent.click(screen.getByRole('button', { name: /aura por turno/i }));
const abrirEfeitos = () => fireEvent.click(screen.getByRole('button', { name: /Efeitos automáticos/ }));
const digitarDano = (v) => fireEvent.change(screen.getByLabelText('Dano da Habilidade'), { target: { value: v } });

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('AuraTurnoEditor: criar', () => {
    it('botao de criar aparece fechado, sem selo', () => {
        montar(item());
        expect(screen.getByRole('button', { name: /Criar uma aura por turno/ }).getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByText('Salvar aura')).toBeNull();
    });
    it('dano valido: grava { raio, alvos, efeitos.dano }, salva a ficha e mostra o selo', () => {
        montar(item());
        abrir();
        fireEvent.change(screen.getByLabelText(/Área em volta de você/), { target: { value: '5' } });
        fireEvent.change(screen.getByLabelText(/Quem é afetado/), { target: { value: 'todos' } });
        abrirEfeitos();
        digitarDano('7d10+20');
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo()).toMatchObject({ raio: 5, alvos: 'todos' });
        expect(salvo().efeitos.dano.valor).toMatch(/7d10/);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(screen.getByText(/aura de 5 casa\(s\), por turno: .* de dano/)).toBeTruthy();
        expect(screen.queryByText('Salvar aura')).toBeNull(); // fecha depois de salvar
    });
    it('padroes: raio 3 e inimigos', () => {
        montar(item());
        abrir();
        expect(screen.getByLabelText(/Área em volta de você/).value).toBe('3');
        expect(screen.getByLabelText(/Quem é afetado/).value).toBe('inimigos');
        abrirEfeitos();
        digitarDano('300');
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo()).toEqual({ raio: 3, alvos: 'inimigos', efeitos: { dano: { valor: '300' } } });
    });
    it('raio acima de 30 e limitado a 30; zero/negativo vira o padrao 3', () => {
        montar(item());
        abrir(); abrirEfeitos(); digitarDano('10');
        fireEvent.change(screen.getByLabelText(/Área em volta de você/), { target: { value: '99' } });
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo().raio).toBe(30);
        abrir();
        fireEvent.change(screen.getByLabelText(/Área em volta de você/), { target: { value: '-4' } });
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo().raio).toBe(3);
    });
    it('dano invalido: mostra o erro e nao grava nem salva', () => {
        montar(item());
        abrir(); abrirEfeitos();
        digitarDano('abc');
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(screen.getByRole('alert').textContent).toContain('Dano inválido');
        expect(salvo()).toBeUndefined();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(screen.getByText('Salvar aura')).toBeTruthy(); // continua aberto
    });
    it('dano zero tambem e invalido', () => {
        montar(item());
        abrir(); abrirEfeitos();
        digitarDano('0');
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(screen.getByRole('alert').textContent).toContain('Dano inválido');
        expect(salvo()).toBeUndefined();
    });
    it('aura vazia: pede para escolher o que ela faz e nao grava', () => {
        montar(item());
        abrir();
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(screen.getByRole('alert').textContent).toContain('Escolha o que a aura faz');
        expect(salvo()).toBeUndefined();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('o erro some ao fechar e reabrir', () => {
        montar(item());
        abrir();
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(screen.getByRole('alert')).toBeTruthy();
        fireEvent.click(screen.getByText('Cancelar'));
        abrir();
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it('dreno com roubo: grava energia, pct e roubar', () => {
        montar(item());
        abrir();
        expect(screen.queryByLabelText(/% do máximo do alvo/)).toBeNull(); // so aparece com energia escolhida
        fireEvent.change(screen.getByLabelText(/Drena energia/), { target: { value: 'mana' } });
        fireEvent.change(screen.getByLabelText(/% do máximo do alvo/), { target: { value: '15' } });
        fireEvent.click(screen.getByLabelText(/A energia tirada vem para mim/));
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo()).toEqual({ raio: 3, alvos: 'inimigos', dreno: { energia: 'mana', pct: 15, roubar: true } });
        expect(screen.getByText(/rouba 15% de mana/)).toBeTruthy();
    });
    it('dreno sem roubo: nao grava a chave roubar', () => {
        montar(item());
        abrir();
        fireEvent.change(screen.getByLabelText(/Drena energia/), { target: { value: 'chakra' } });
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo().dreno).toEqual({ energia: 'chakra', pct: 10 });
        expect(screen.getByText(/tira 10% de chakra/)).toBeTruthy();
    });
    it('dreno com pct acima de 100 e limitado a 100', () => {
        montar(item());
        abrir();
        fireEvent.change(screen.getByLabelText(/Drena energia/), { target: { value: 'corpo' } });
        fireEvent.change(screen.getByLabelText(/% do máximo do alvo/), { target: { value: '250' } });
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo().dreno.pct).toBe(100);
    });
    it('dano e dreno juntos', () => {
        montar(item());
        abrir(); abrirEfeitos(); digitarDano('50');
        fireEvent.change(screen.getByLabelText(/Drena energia/), { target: { value: 'aura' } });
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo().efeitos.dano.valor).toBe('50');
        expect(salvo().dreno.energia).toBe('aura');
    });
});

describe('AuraTurnoEditor: editar, remover, cancelar', () => {
    const existente = { raio: 4, alvos: 'aliados', efeitos: { dano: { valor: '100' } }, dreno: { energia: 'mana', pct: 20, roubar: true } };
    it('com aura existente mostra o selo e o titulo "Aura por turno"', () => {
        montar(item({ auraTurno: existente }));
        expect(screen.getByRole('button', { name: /^▶ 🌩️ Aura por turno/ })).toBeTruthy();
        expect(screen.getByText(/aura de 4 casa\(s\)/)).toBeTruthy();
    });
    it('selo "Ativa" so quando o item esta ligado', () => {
        montar(item({ auraTurno: existente, ativa: true }));
        expect(screen.getByText('Ativa')).toBeTruthy();
        cleanup();
        montar(item({ auraTurno: existente }));
        expect(screen.queryByText('Ativa')).toBeNull();
    });
    it('abrir carrega os valores gravados', () => {
        montar(item({ auraTurno: existente }));
        abrir();
        expect(screen.getByLabelText(/Área em volta de você/).value).toBe('4');
        expect(screen.getByLabelText(/Quem é afetado/).value).toBe('aliados');
        expect(screen.getByLabelText(/Drena energia/).value).toBe('mana');
        expect(screen.getByLabelText(/% do máximo do alvo/).value).toBe('20');
        expect(screen.getByLabelText(/A energia tirada vem para mim/).checked).toBe(true);
        expect(screen.getByLabelText('Dano da Habilidade').value).toBe('100'); // efeitos abrem sozinhos quando configurados
    });
    it('remover apaga a chave auraTurno e salva', () => {
        montar(item({ auraTurno: existente }));
        abrir();
        fireEvent.click(screen.getByText('Remover aura'));
        expect(salvo()).toBeUndefined();
        expect('auraTurno' in useStore.getState().minhaFicha.poderes[0]).toBe(false);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(screen.getByRole('button', { name: /Criar uma aura por turno/ })).toBeTruthy();
    });
    it('Remover so existe quando ja ha aura', () => {
        montar(item());
        abrir();
        expect(screen.queryByText('Remover aura')).toBeNull();
    });
    it('cancelar fecha sem alterar nem salvar', () => {
        montar(item({ auraTurno: existente }));
        abrir();
        fireEvent.change(screen.getByLabelText(/Área em volta de você/), { target: { value: '9' } });
        fireEvent.click(screen.getByText('Cancelar'));
        expect(salvo()).toEqual(existente);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(screen.queryByText('Salvar aura')).toBeNull();
    });
    it('clicar no titulo de novo fecha o formulario', () => {
        montar(item());
        abrir();
        expect(screen.getByText('Salvar aura')).toBeTruthy();
        abrir();
        expect(screen.queryByText('Salvar aura')).toBeNull();
    });
    it('editar o raio e salvar atualiza so o que mudou', () => {
        montar(item({ auraTurno: existente }));
        abrir();
        fireEvent.change(screen.getByLabelText(/Área em volta de você/), { target: { value: '8' } });
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo()).toMatchObject({ raio: 8, alvos: 'aliados', dreno: { energia: 'mana', pct: 20, roubar: true } });
    });
    it('aura gravada invalida (lixo) e tratada como sem aura', () => {
        montar(item({ auraTurno: { raio: 3 } }));
        expect(screen.getByRole('button', { name: /Criar uma aura por turno/ })).toBeTruthy();
    });
    it('gravar mexe so no item certo (outro Poder com o mesmo prefixo de id fica intacto)', () => {
        useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, poderes: [item({ id: 'h10', nome: 'Outro' }), item()] }, personagens: {}, cenario: {} });
        const Dois = () => { const p = useStore(s => s.minhaFicha.poderes[1]); return <AuraTurnoEditor poder={p} />; };
        render(<Dois />);
        abrir(); abrirEfeitos(); digitarDano('12');
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(useStore.getState().minhaFicha.poderes[1].auraTurno.efeitos.dano.valor).toBe('12');
        expect(useStore.getState().minhaFicha.poderes[0].auraTurno).toBeUndefined();
    });
    it('id numerico no item funciona (comparacao por String)', () => {
        useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, poderes: [item({ id: 7 })] }, personagens: {}, cenario: {} });
        render(<Envoltorio />);
        abrir();
        fireEvent.change(screen.getByLabelText(/Drena energia/), { target: { value: 'mana' } });
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo().dreno.energia).toBe('mana');
    });
});

describe('AuraTurnoEditor: onde nao aparece', () => {
    it('some no uso direto (com ou sem aura gravada)', () => {
        let r = montar(item({ uso: 'direto' }));
        expect(r.container.innerHTML).toBe('');
        cleanup();
        r = montar(item({ uso: 'direto', auraTurno: { raio: 3, efeitos: { dano: { valor: '10' } } } }));
        expect(r.container.innerHTML).toBe('');
    });
    it('poder nulo: nada', () => {
        const { container } = render(<AuraTurnoEditor poder={null} />);
        expect(container.innerHTML).toBe('');
    });
});

describe('AuraTurnoEditor: sem campos de alvo nem empurrao', () => {
    it('nao mostra "Quem recebe", empurrao, arremesso nem "vao em mim"; mostra dano, estados e cura', () => {
        montar(item());
        abrir(); abrirEfeitos();
        expect(screen.queryByText('Quem recebe')).toBeNull();
        expect(screen.queryByLabelText('Empurrão em casas')).toBeNull();
        expect(screen.queryByText(/Empurra \/ Puxa/)).toBeNull();
        expect(screen.queryByText(/vão em mim/)).toBeNull();
        expect(screen.getByLabelText('Dano da Habilidade')).toBeTruthy();
        expect(screen.getByText(/Estados no alvo/)).toBeTruthy();
    });
    it('Anular e Invocar tambem nao aparecem (editor nao passa comAnulaInvoca)', () => {
        montar(item());
        abrir(); abrirEfeitos();
        expect(screen.queryByText(/Anula/i)).toBeNull();
        expect(screen.queryByText(/Invoca/i)).toBeNull();
    });
    it('empurrao que ja estivesse gravado no item nunca vai para a aura', () => {
        montar(item({ auraTurno: { raio: 3, efeitos: { dano: { valor: '10' }, empurrao: 4 } } }));
        expect(salvo().efeitos.empurrao).toBe(4); // dado velho, so no item
        abrir();
        fireEvent.click(screen.getByText('Salvar aura'));
        expect(salvo().efeitos.empurrao).toBeUndefined();
        expect(salvo().efeitos.dano.valor).toBe('10');
    });
});

describe('EfeitosHabilidadeCampos sem soEmQuemRecebe continua mostrando tudo', () => {
    const Harness = (props) => {
        const [f, setF] = useState(() => ({ ...efeitosParaFormulario({ dano: { valor: '10' }, empurrao: 2, suporte: { buffs: [{ atributo: 'forca', propriedade: 'base', valor: 3 }] } }) }));
        return <EfeitosHabilidadeCampos f={f} mudar={(k, v) => setF(a => ({ ...a, [k]: v }))} {...props} />;
    };
    it('padrao: Quem recebe, Empurra/Puxa e "vao em mim" visiveis', () => {
        render(<Harness />);
        expect(screen.getByText('Quem recebe')).toBeTruthy();
        expect(screen.getByLabelText('Empurrão em casas')).toBeTruthy();
        expect(screen.getByText(/vão em mim/)).toBeTruthy();
        expect(screen.getByLabelText('Dano da Habilidade')).toBeTruthy();
    });
    it('soEmQuemRecebe={false} explicito equivale ao padrao', () => {
        render(<Harness soEmQuemRecebe={false} />);
        expect(screen.getByText('Quem recebe')).toBeTruthy();
        expect(screen.getByLabelText('Empurrão em casas')).toBeTruthy();
    });
    it('com empurrao > 0 o bloco de arremesso aparece; em soEmQuemRecebe nao', () => {
        const { container } = render(<Harness />);
        const comEmpurrao = container.innerHTML;
        cleanup();
        const { container: c2 } = render(<Harness soEmQuemRecebe />);
        expect(c2.innerHTML.length).toBeLessThan(comEmpurrao.length);
        expect(screen.queryByLabelText('Empurrão em casas')).toBeNull();
        expect(screen.queryByText('Quem recebe')).toBeNull();
        expect(screen.queryByText(/vão em mim/)).toBeNull();
    });
    it('Anular/Invocar continuam controlados so por comAnulaInvoca', () => {
        render(<Harness comAnulaInvoca />);
        expect(screen.getAllByText(/Anula/i).length).toBeGreaterThan(0);
    });
});
