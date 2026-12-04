import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import SugerirHpPainel from './SugerirHpPainel';
import useStore from '../../stores/useStore';
import { salvarCamposPersonagem } from '../../services/firebase-sync';
import { simularDanoMedio, contarAtaques, combinarAtacantes, sugerirVida } from '../../core/sugerirHp';

vi.mock('../../services/firebase-sync', () => ({ salvarCamposPersonagem: vi.fn() }));

const stat = (base) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000000), atual: 1000000 }, forca: stat(100000), poderes: [], inventario: [], passivas: [], ataquesElementais: [], combate: {}, dominios: {}, ataqueConfig: {}, ...extra });
const arma = { id: 'a1', nome: 'Espada', tipo: 'arma', equipado: true, dadosQtd: 1000, dadosFaces: 1 };
const lutador = (extra = {}) => ficha({ inventario: [arma], ...extra });
const fraco = () => ficha({ vida: { ...stat(10), atual: 10 }, forca: stat(10), inventario: [arma] });
const cincoAcoes = { padrao: { extra: 3 } };
const aviso = vi.fn();
let confirmar;

function montar(extra = {}, { npc = {}, nomeNpc = 'Chefe' } = {}) {
    const personagens = { Ana: lutador(), Bia: lutador(), Caio: lutador(), Chefe: ficha({ isNPC: true, ...npc }), Lacaio: lutador({ isNPC: true }), ...extra };
    useStore.setState({ isMestre: true, personagens, divisorPoderMesa: 1, cenario: {}, adicionarAviso: aviso });
    const tela = render(<SugerirHpPainel />);
    if (nomeNpc) mudar(/^NPC \/ Boss/, nomeNpc);
    return tela;
}
const campo = (re) => screen.getByLabelText(re);
const mudar = (re, valor) => fireEvent.change(campo(re), { target: { value: valor } });
const doMembro = (rotulo, nome) => screen.getByLabelText(`${rotulo} (${nome})`);
const mudarMembro = (rotulo, nome, valor) => fireEvent.change(doMembro(rotulo, nome), { target: { value: valor } });
const marcarMembro = (rotulo, nome) => fireEvent.click(doMembro(rotulo, nome));
const grupoCom = (...nomes) => { mudar(/^Tipo de luta/, 'grupo'); nomes.forEach(n => mudar(/^Adicionar ao grupo/, n)); };
const botaoCalcular = () => screen.getByRole('button', { name: 'Calcular' });
const calcular = () => fireEvent.click(botaoCalcular());
const botaoAplicar = () => screen.queryByRole('button', { name: 'Aplicar como Vida máxima' });
const valorHp = () => document.querySelector('.sugerir-hp-valor');
const hpSugerido = () => Number(valorHp().textContent.replace(/\./g, ''));
const linhas = () => [...screen.getByLabelText('Quanto cada atacante contribui').children].map(li => li.textContent);
const ataquesDaLinha = (texto) => Number(/· ([\d.]+) ataques/.exec(texto)[1]);
const percentual = (texto) => Number(/\((\d+)%\)/.exec(texto)[1]);
const membros = () => [...document.querySelectorAll('.sugerir-hp-atacante strong')].map(e => e.textContent);
const opcoes = (el) => [...el.options].map(o => o.value).filter(Boolean);
const fmt = (v) => Math.round(v).toLocaleString('pt-BR');
const alterarFicha = (nome, mudanca) => act(() => {
    const atuais = useStore.getState().personagens;
    useStore.setState({ personagens: { ...atuais, [nome]: { ...atuais[nome], ...mudanca } } });
});
const apagarFicha = (nome) => act(() => {
    const copia = { ...useStore.getState().personagens };
    delete copia[nome];
    useStore.setState({ personagens: copia });
});

beforeEach(() => {
    vi.clearAllMocks();
    salvarCamposPersonagem.mockResolvedValue(true);
    confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => { cleanup(); confirmar.mockRestore(); useStore.setState({ isMestre: false, personagens: {} }); });

describe('grupo: configurações por atacante', () => {
    it('padrões de um membro novo vêm da ficha dele', () => {
        montar({ Dani: lutador({ acoes: cincoAcoes, ataqueConfig: { vantagens: 1, desvantagens: 4 } }) });
        grupoCom('Dani');
        expect(doMembro('Ações no início', 'Dani').value).toBe('5');
        expect(doMembro('Ações no fim', 'Dani').value).toBe('5');
        expect(doMembro('Vantagens no Acerto', 'Dani').value).toBe('-3');
        expect(doMembro('Acerta (%)', 'Dani').value).toBe('75');
        expect(doMembro('Usa Ações Bônus', 'Dani').checked).toBe(true);
        expect(doMembro('Contra-ataca (Reações)', 'Dani').checked).toBe(false);
        expect(screen.queryByLabelText('Vezes atacado por round (Dani)')).toBeNull();
    });

    it('mudar um membro não muda os outros', () => {
        montar();
        grupoCom('Ana', 'Bia');
        mudarMembro('Acerta (%)', 'Ana', '10');
        marcarMembro('Usa Ações Bônus', 'Ana');
        expect(doMembro('Acerta (%)', 'Bia').value).toBe('75');
        expect(doMembro('Usa Ações Bônus', 'Bia').checked).toBe(true);
    });

    it('cada um com ataque salvo, Ações, acerto, vantagens, bônus e contra-ataque próprios: a tela bate com o núcleo', () => {
        const salvo = { id: 9, nome: 'Combo', config: { poderesIds: ['sumido'], magiasIds: [] } };
        montar({ Bia: lutador({ ataqueConfig: { ataquesSalvos: { 0: salvo } } }) });
        grupoCom('Ana', 'Bia');
        mudar(/^Rounds/, '4');
        mudarMembro('Ações no início', 'Ana', '1');
        mudarMembro('Ações no fim', 'Ana', '4');
        mudarMembro('Vantagens no Acerto', 'Ana', '3');
        mudarMembro('Acerta (%)', 'Ana', '90');
        mudarMembro('Ataque simulado', 'Bia', '9');
        mudarMembro('Vantagens no Acerto', 'Bia', '-2');
        mudarMembro('Acerta (%)', 'Bia', '30');
        marcarMembro('Usa Ações Bônus', 'Bia');
        marcarMembro('Contra-ataca (Reações)', 'Bia');
        mudarMembro('Vezes atacado por round', 'Bia', '1');
        calcular();

        const p = useStore.getState().personagens;
        const sim = (nome, extra) => simularDanoMedio({ atacante: p[nome], nomeNpc: 'Chefe', npc: p.Chefe, usarReducoes: true, divisorPoderMesa: 1, cenarioRacas: {}, ...extra });
        const lista = [
            { nome: 'Ana', dano: sim('Ana', { vantagens: 3 }), taxaAcertoPct: '90', ataques: contarAtaques({ rounds: 4, acoesInicio: 1, acoesFim: 4, atacaComBonus: true }) },
            { nome: 'Bia', dano: sim('Bia', { salvoId: '9', vantagens: -2 }), taxaAcertoPct: '30', ataques: contarAtaques({ rounds: 4, acoesInicio: 2, acoesFim: 2, atacaComBonus: false, contraAtaca: true, vezesAtacadoPorRound: 1 }) },
        ];
        expect(lista.map(x => x.ataques)).toEqual([20, 12]);
        const vida = sugerirVida({ dano: combinarAtacantes(lista, p.Chefe), npc: p.Chefe, ataques: 1, taxaAcertoPct: 100 });
        expect(vida.erro).toBeUndefined();
        expect(hpSugerido()).toBe(vida.hp);
        const textos = linhas();
        vida.danoNovo.partes.forEach((parte, i) => {
            expect(textos[i]).toContain(`${parte.nome}: ${fmt(parte.total)} na luta`);
            expect(textos[i]).toContain(`${fmt(parte.esperado)} por acerto`);
            expect(textos[i]).toContain(`${parte.ataques} ataques`);
        });
        expect(screen.getByText(/habilidades do ataque salvo que não estão ativas/).textContent).toMatch(/em: Bia\.$/);
        expect(screen.queryByText(/habilidade\(s\)\/magia\(s\)/)).toBeNull();
    });

    it('ataque salvo apagado depois de escolhido: o erro aponta o dono', () => {
        montar({ Bia: lutador({ ataqueConfig: { ataquesSalvos: { 0: { id: 9, nome: 'Combo', config: { poderesIds: [] } } } } }) });
        grupoCom('Ana', 'Bia');
        mudarMembro('Ataque simulado', 'Bia', '9');
        alterarFicha('Bia', { ataqueConfig: {} });
        calcular();
        expect(screen.getByRole('alert').textContent).toBe('Bia: Ataque salvo não encontrado.');
        expect(botaoAplicar()).toBeNull();
    });

    it('membro cuja ficha foi apagada: erro com o nome e sem Aplicar', () => {
        montar();
        grupoCom('Ana', 'Bia');
        apagarFicha('Bia');
        calcular();
        expect(screen.getByRole('alert').textContent).toMatch(/^Bia: /);
        expect(botaoAplicar()).toBeNull();
    });
});

describe('grupo: contra-ataque automático (Ações do NPC divididas pelo grupo, para cima)', () => {
    function preparar(nomes) {
        montar({ Ana: lutador({ acoes: cincoAcoes }), Bia: lutador({ acoes: cincoAcoes }), Caio: lutador({ acoes: cincoAcoes }) }, { npc: { acoes: cincoAcoes } });
        grupoCom(...nomes);
        mudar(/^Rounds/, '2');
        marcarMembro('Usa Ações Bônus', 'Ana');
        marcarMembro('Contra-ataca (Reações)', 'Ana');
    }
    it.each([
        [['Ana'], 5, 20],
        [['Ana', 'Bia'], 3, 16],
        [['Ana', 'Bia', 'Caio'], 2, 14],
    ])('grupo %j: %i vezes por round', (nomes, vezes, ataques) => {
        preparar(nomes);
        const input = doMembro('Vezes atacado por round', 'Ana');
        expect(input.value).toBe('');
        expect(input.placeholder).toBe(`automático: ${vezes}`);
        calcular();
        expect(ataquesDaLinha(linhas()[0])).toBe(ataques);
    });
    it('valor digitado vence o automático; 0 é zero e apagar volta ao automático', () => {
        preparar(['Ana', 'Bia']);
        const com = (v) => { mudarMembro('Vezes atacado por round', 'Ana', v); calcular(); return ataquesDaLinha(linhas()[0]); };
        expect(com('1')).toBe(12);
        expect(com('0')).toBe(10);
        expect(com('')).toBe(16);
    });
    it('tirar um membro recalcula o automático', () => {
        preparar(['Ana', 'Bia', 'Caio']);
        fireEvent.click(screen.getByLabelText('Tirar Caio do grupo'));
        expect(doMembro('Vezes atacado por round', 'Ana').placeholder).toBe('automático: 3');
    });
});

describe('grupo: contribuições e porcentagens', () => {
    it('atacantes iguais dividem 50/50 e o HP cobre a soma', () => {
        montar();
        grupoCom('Ana', 'Bia');
        calcular();
        expect(linhas().map(percentual)).toEqual([50, 50]);
        const soma = linhas().reduce((s, t) => s + Number(/: ([\d.]+) na luta/.exec(t)[1].replace(/\./g, '')), 0);
        expect(hpSugerido()).toBeGreaterThanOrEqual(soma);
    });
    it('acerto 80% contra 20% divide 80/20', () => {
        montar();
        grupoCom('Ana', 'Bia');
        mudarMembro('Acerta (%)', 'Ana', '80');
        mudarMembro('Acerta (%)', 'Bia', '20');
        calcular();
        expect(linhas().map(percentual)).toEqual([80, 20]);
    });
    it('quem tem 0% de acerto aparece com 0% e o motivo certo', () => {
        montar();
        grupoCom('Ana', 'Bia');
        mudarMembro('Acerta (%)', 'Bia', '0');
        calcular();
        expect(linhas().map(percentual)).toEqual([100, 0]);
        expect(linhas()[1]).toContain('sem ataques ou acertos nesta luta');
        expect(linhas()[1]).not.toContain('não causa dano');
        expect(linhas()[0]).not.toContain('sem ataques');
        expect(botaoAplicar()).not.toBeNull();
    });
    it('quem não causa dano neste NPC é marcado e não pesa no HP', () => {
        montar({ Fraco: fraco() });
        grupoCom('Ana');
        calcular();
        const so = hpSugerido();
        mudar(/^Adicionar ao grupo/, 'Fraco');
        calcular();
        expect(hpSugerido()).toBe(so);
        expect(linhas()[1]).toContain('Fraco: 0 na luta (0%)');
        expect(linhas()[1]).toContain('não causa dano neste NPC');
    });
    it('grupo todo sem dano: HP 0, explicação, sem Aplicar', () => {
        montar({ Fraco: fraco() });
        grupoCom('Fraco');
        calcular();
        expect(hpSugerido()).toBe(0);
        expect(screen.getByText(/Nada a sugerir/)).toBeTruthy();
        expect(botaoAplicar()).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('todos com 0% de acerto: HP 0, 0% em cada um, sem NaN e sem Aplicar', () => {
        montar();
        grupoCom('Ana', 'Bia');
        mudarMembro('Acerta (%)', 'Ana', '0');
        mudarMembro('Acerta (%)', 'Bia', '0');
        calcular();
        expect(hpSugerido()).toBe(0);
        expect(linhas().map(percentual)).toEqual([0, 0]);
        expect(document.body.textContent).not.toMatch(/NaN|undefined|Infinity/);
        expect(botaoAplicar()).toBeNull();
    });
    it('Rounds vazio: HP 0 sem quebrar', () => {
        montar();
        grupoCom('Ana');
        mudar(/^Rounds/, '');
        calcular();
        expect(hpSugerido()).toBe(0);
        expect(botaoAplicar()).toBeNull();
    });
});

describe('grupo: aviso de queda pelo Poder (role=status)', () => {
    it('mostra a porcentagem coerente com o total de hoje e o total com a Vida nova', () => {
        montar();
        grupoCom('Ana', 'Bia');
        calcular();
        const p = useStore.getState().personagens;
        const lista = ['Ana', 'Bia'].map(nome => ({ nome, taxaAcertoPct: '75', ataques: contarAtaques({ rounds: 4.5, acoesInicio: 2, acoesFim: 2, atacaComBonus: true }), dano: simularDanoMedio({ atacante: p[nome], nomeNpc: 'Chefe', npc: p.Chefe, divisorPoderMesa: 1, cenarioRacas: {} }) }));
        const total = combinarAtacantes(lista, p.Chefe);
        const vida = sugerirVida({ dano: total, npc: p.Chefe, ataques: 1, taxaAcertoPct: 100 });
        const queda = Math.round((1 - vida.danoNovo.esperado / total.esperado) * 100);
        expect(queda).toBeGreaterThan(30);
        expect(screen.getByRole('status').textContent).toContain(`cai ${queda}%`);
    });
    it('some ao mexer em um campo e não aparece numa luta curta que quase não muda o Poder do NPC', () => {
        montar();
        grupoCom('Ana', 'Bia');
        calcular();
        expect(screen.getByRole('status')).toBeTruthy();
        mudarMembro('Acerta (%)', 'Ana', '50');
        expect(screen.queryByRole('status')).toBeNull();
        expect(valorHp()).toBeNull();
        mudar(/^Rounds/, '0.5');
        mudarMembro('Acerta (%)', 'Ana', '1');
        mudarMembro('Acerta (%)', 'Bia', '1');
        calcular();
        expect(hpSugerido()).toBeGreaterThan(0);
        expect(screen.queryByRole('status')).toBeNull();
    });
});

describe('grupo: aplicar', () => {
    function calculado() { montar(); grupoCom('Ana', 'Bia'); calcular(); }

    it('confirma com o nome e o HP, grava só vida/base e vida/atual do NPC', async () => {
        calculado();
        const hp = hpSugerido();
        await act(async () => { fireEvent.click(botaoAplicar()); });
        expect(confirmar.mock.calls[0][0]).toContain('Chefe');
        expect(confirmar.mock.calls[0][0]).toContain(fmt(hp));
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        const [nome, campos] = salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Chefe');
        expect(Object.keys(campos).sort()).toEqual(['vida/atual', 'vida/base']);
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('atualizada'), 'info');
    });
    it('cancelar não grava e mantém o resultado', () => {
        calculado();
        confirmar.mockReturnValue(false);
        fireEvent.click(botaoAplicar());
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(botaoAplicar()).not.toBeNull();
    });
    it.each([
        ['do NPC', 'Chefe', { bio: { nota: 'x' } }],
        ['do primeiro atacante (arma)', 'Ana', { inventario: [] }],
        ['do segundo atacante (campo qualquer)', 'Bia', { bio: { nota: 'x' } }],
    ])('recusa quando muda a ficha %s, avisa e apaga o resultado; recalculando volta a aplicar', async (_r, nome, mudanca) => {
        calculado();
        alterarFicha(nome, mudanca);
        fireEvent.click(botaoAplicar());
        expect(confirmar).not.toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('Calcular de novo'), 'alerta');
        expect(botaoAplicar()).toBeNull();
        if (nome !== 'Ana') {
            calcular();
            await act(async () => { fireEvent.click(botaoAplicar()); });
            expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        }
    });
    it('recusa quando a ficha de um atacante é apagada', () => {
        calculado();
        apagarFicha('Bia');
        fireEvent.click(botaoAplicar());
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('NPC apagado depois da conta não grava', () => {
        calculado();
        apagarFicha('Chefe');
        const botao = botaoAplicar();
        if (botao) fireEvent.click(botao);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('mudança em ficha de fora do grupo não impede aplicar', async () => {
        calculado();
        alterarFicha('Caio', { forca: stat(1) });
        await act(async () => { fireEvent.click(botaoAplicar()); });
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
    });
    it('mudar o divisor de Poder da mesa depois da conta invalida o resultado', async () => {
        calculado();
        act(() => { useStore.setState({ divisorPoderMesa: 1000 }); });
        await act(async () => { fireEvent.click(botaoAplicar()); });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('adicionar ou tirar membro, ou trocar de modo, apaga o resultado', () => {
        calculado();
        mudar(/^Adicionar ao grupo/, 'Caio');
        expect(botaoAplicar()).toBeNull();
        calcular();
        fireEvent.click(screen.getByLabelText('Tirar Caio do grupo'));
        expect(botaoAplicar()).toBeNull();
        calcular();
        mudar(/^Tipo de luta/, 'solo');
        expect(botaoAplicar()).toBeNull();
    });
});

describe('grupo: troca de modo e membros', () => {
    it('o solo leva todos os campos para o grupo, menos "vezes atacado" (volta ao automático)', () => {
        montar({ Ana: lutador({ ataqueConfig: { ataquesSalvos: { 0: { id: 5, nome: 'Combo', config: {} } } } }) });
        mudar(/^Atacante principal/, 'Ana');
        mudar(/^Ataque simulado/, '5');
        mudar(/^Ações do atacante no início/, '1');
        mudar(/^Ações do atacante no fim/, '4');
        mudar(/^Vantagens no Acerto/, '2');
        mudar(/^Ataques que acertam/, '33');
        fireEvent.click(screen.getByLabelText(/Ataca também/));
        fireEvent.click(screen.getByLabelText(/Contra-ataca gastando/));
        mudar(/^Vezes que é atacado/, '1');
        mudar(/^Tipo de luta/, 'grupo');
        expect(membros()).toEqual(['Ana']);
        expect(doMembro('Ataque simulado', 'Ana').value).toBe('5');
        expect(doMembro('Ações no início', 'Ana').value).toBe('1');
        expect(doMembro('Ações no fim', 'Ana').value).toBe('4');
        expect(doMembro('Vantagens no Acerto', 'Ana').value).toBe('2');
        expect(doMembro('Acerta (%)', 'Ana').value).toBe('33');
        expect(doMembro('Usa Ações Bônus', 'Ana').checked).toBe(false);
        expect(doMembro('Contra-ataca (Reações)', 'Ana').checked).toBe(true);
        expect(doMembro('Vezes atacado por round', 'Ana').value).toBe('');
    });
    it('editar o grupo não muda o solo; voltar mantém os dois', () => {
        montar();
        mudar(/^Atacante principal/, 'Ana');
        mudar(/^Ataques que acertam/, '40');
        mudar(/^Ações do atacante no fim/, '5');
        mudar(/^Tipo de luta/, 'grupo');
        mudarMembro('Acerta (%)', 'Ana', '99');
        mudar(/^Adicionar ao grupo/, 'Bia');
        mudar(/^Tipo de luta/, 'solo');
        expect(campo(/^Atacante principal/).value).toBe('Ana');
        expect(campo(/^Ataques que acertam/).value).toBe('40');
        expect(campo(/^Ações do atacante no fim/).value).toBe('5');
        mudar(/^Tipo de luta/, 'grupo');
        expect(membros()).toEqual(['Ana', 'Bia']);
        expect(doMembro('Acerta (%)', 'Ana').value).toBe('99');
    });
    it('tirar membro devolve o nome à lista, preserva os demais e o último desativa Calcular', () => {
        montar();
        grupoCom('Ana', 'Bia');
        mudarMembro('Acerta (%)', 'Bia', '12');
        expect(opcoes(campo(/^Adicionar ao grupo/))).not.toContain('Ana');
        fireEvent.click(screen.getByLabelText('Tirar Ana do grupo'));
        expect(membros()).toEqual(['Bia']);
        expect(doMembro('Acerta (%)', 'Bia').value).toBe('12');
        expect(opcoes(campo(/^Adicionar ao grupo/))).toContain('Ana');
        fireEvent.click(screen.getByLabelText('Tirar Bia do grupo'));
        expect(botaoCalcular().disabled).toBe(true);
        mudar(/^Adicionar ao grupo/, 'Bia');
        expect(doMembro('Acerta (%)', 'Bia').value).toBe('75');
    });
    it('NPC escolhido que estava no grupo sai dele, não volta sozinho e apaga o resultado', () => {
        montar();
        grupoCom('Ana', 'Lacaio');
        calcular();
        mudar(/^NPC \/ Boss/, 'Lacaio');
        expect(membros()).toEqual(['Ana']);
        expect(valorHp()).toBeNull();
        expect(opcoes(campo(/^Adicionar ao grupo/))).not.toContain('Lacaio');
        mudar(/^NPC \/ Boss/, 'Chefe');
        expect(membros()).toEqual(['Ana']);
    });
    it('NPC era o único do grupo e o atacante do solo: Calcular desativa e o solo é limpo', () => {
        montar();
        mudar(/^Atacante principal/, 'Lacaio');
        mudar(/^Tipo de luta/, 'grupo');
        mudar(/^NPC \/ Boss/, 'Lacaio');
        expect(membros()).toEqual([]);
        expect(botaoCalcular().disabled).toBe(true);
        mudar(/^Tipo de luta/, 'solo');
        expect(campo(/^Atacante principal/).value).toBe('');
    });
});

describe('grupo: limite de 12', () => {
    const nomes = Array.from({ length: 13 }, (_, i) => `P${String(i + 1).padStart(2, '0')}`);
    const treze = () => Object.fromEntries(nomes.map(n => [n, lutador()]));

    it('o 13º não entra; tirar um libera a vaga', () => {
        montar(treze());
        grupoCom(...nomes.slice(0, 12));
        const select = campo(/^Adicionar ao grupo/);
        expect(select.disabled).toBe(true);
        mudar(/^Adicionar ao grupo/, 'P13');
        expect(membros()).toHaveLength(12);
        fireEvent.click(screen.getByLabelText('Tirar P01 do grupo'));
        expect(campo(/^Adicionar ao grupo/).disabled).toBe(false);
        mudar(/^Adicionar ao grupo/, 'P13');
        expect(membros()).toHaveLength(12);
        expect(membros()).toContain('P13');
    });
    it('12 atacantes calculam, com 12 linhas', () => {
        montar(treze());
        grupoCom(...nomes.slice(0, 12));
        const inicio = performance.now();
        calcular();
        console.log(`[QA] cálculo com 12 atacantes: ${Math.round(performance.now() - inicio)} ms`);
        expect(screen.queryByRole('alert')).toBeNull();
        expect(linhas()).toHaveLength(12);
        expect(screen.getByText(/contra 12 atacante\(s\)/)).toBeTruthy();
    }, 60000);
});

describe('grupo: texto "não causa dano" quando é a Vida nova que zera o dano', () => {
    it('sonda: atacante médio que fere o NPC hoje, em grupo com um forte e luta longa', () => {
        const medio = ficha({ vida: { ...stat(500000), atual: 500000 }, forca: stat(50000), inventario: [arma] });
        montar({ Medio: medio });
        grupoCom('Ana', 'Bia', 'Medio');
        mudar(/^Rounds/, '30');
        const p = useStore.getState().personagens;
        const hoje = simularDanoMedio({ atacante: p.Medio, nomeNpc: 'Chefe', npc: p.Chefe, divisorPoderMesa: 1, cenarioRacas: {} }).esperado;
        calcular();
        console.log(`[QA] Medio hoje: ${hoje} por acerto | tela: ${valorHp() ? linhas()[2] : screen.getByRole('alert').textContent}`);
        console.log(`[QA] aviso: ${screen.queryByRole('status')?.textContent || '(nenhum)'}`);
        expect(hoje).toBeGreaterThan(0);
    });
});
