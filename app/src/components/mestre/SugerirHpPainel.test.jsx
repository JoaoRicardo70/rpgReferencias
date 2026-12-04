import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import SugerirHpPainel from './SugerirHpPainel';
import useStore from '../../stores/useStore';
import { salvarCamposPersonagem } from '../../services/firebase-sync';
import { simularDanoMedio, sugerirVida, vidaMaximaExibida } from '../../core/sugerirHp';

vi.mock('../../services/firebase-sync', () => ({ salvarCamposPersonagem: vi.fn() }));

const stat = (base) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000000), atual: 1000000 }, forca: stat(100000), poderes: [], inventario: [], passivas: [], ataquesElementais: [], combate: {}, dominios: {}, ataqueConfig: {}, ...extra });
const arma = { id: 'a1', nome: 'Espada', tipo: 'arma', equipado: true, dadosQtd: 1000, dadosFaces: 1 };
const aviso = vi.fn();
let confirmar;

function preparar(extra = {}, atacanteExtra = {}) {
    const personagens = {
        Atacante: ficha({ inventario: [arma], ...atacanteExtra }),
        Chefe: ficha({ isNPC: true }),
        Lacaio: ficha({ bio: { mesa: 'npc' } }),
    };
    useStore.setState({ isMestre: true, personagens, divisorPoderMesa: 1, cenario: {}, adicionarAviso: aviso, ...extra });
    return personagens;
}
const campo = (re) => screen.getByLabelText(re);
const mudar = (re, valor) => fireEvent.change(campo(re), { target: { value: valor } });
const npcSelect = () => campo(/^NPC \/ Boss/);
const atacanteSelect = () => campo(/^Atacante principal/);
const opcoes = (el) => [...el.options].map(o => o.value).filter(Boolean);
const botaoCalcular = () => screen.getByRole('button', { name: 'Calcular' });
const botaoAplicar = () => screen.queryByRole('button', { name: 'Aplicar como Vida máxima' });
function calcular() {
    mudar(/^NPC \/ Boss/, 'Chefe');
    mudar(/^Atacante principal/, 'Atacante');
    fireEvent.click(botaoCalcular());
}
const hpSugerido = () => Number(document.querySelector('.sugerir-hp-valor').textContent.replace(/\./g, ''));

beforeEach(() => {
    vi.clearAllMocks();
    salvarCamposPersonagem.mockResolvedValue(true);
    confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => { cleanup(); confirmar.mockRestore(); useStore.setState({ isMestre: false, personagens: {} }); });

describe('SugerirHpPainel', () => {
    it('não aparece para quem não é Mestre', () => {
        preparar({ isMestre: false });
        expect(render(<SugerirHpPainel />).container.innerHTML).toBe('');
    });
    it('lista só NPCs como alvo; atacante pode ser qualquer outro', () => {
        preparar();
        render(<SugerirHpPainel />);
        expect(opcoes(npcSelect())).toEqual(['Chefe', 'Lacaio']);
        mudar(/^NPC \/ Boss/, 'Chefe');
        expect(opcoes(atacanteSelect())).toEqual(['Atacante', 'Lacaio']);
    });
    it('sem personagens não quebra e Calcular fica desativado', () => {
        preparar({ personagens: null });
        render(<SugerirHpPainel />);
        expect(opcoes(npcSelect())).toEqual([]);
        expect(botaoCalcular().disabled).toBe(true);
    });
    it('preenche Ações e vezes atacado ao escolher', () => {
        preparar();
        render(<SugerirHpPainel />);
        mudar(/^Atacante principal/, 'Atacante');
        expect(campo(/^Ações do atacante no início/).value).toBe('2');
        expect(campo(/^Ações do atacante no fim/).value).toBe('2');
    });
    it('preenche as Vantagens líquidas da ficha (vantagens menos desvantagens)', () => {
        preparar({}, { ataqueConfig: { vantagens: 1, desvantagens: 3 } });
        render(<SugerirHpPainel />);
        mudar(/^Atacante principal/, 'Atacante');
        expect(campo(/^Vantagens no Acerto/).value).toBe('-2');
    });
    it('trocar o NPC para quem era o atacante não permite simular o NPC contra si mesmo', () => {
        preparar();
        render(<SugerirHpPainel />);
        mudar(/^Atacante principal/, 'Lacaio');
        mudar(/^NPC \/ Boss/, 'Lacaio');
        expect(botaoCalcular().disabled).toBe(true);
    });
    it('calcula e mostra o HP sugerido sem gravar nada', () => {
        preparar();
        render(<SugerirHpPainel />);
        calcular();
        expect(hpSugerido()).toBeGreaterThan(0);
        expect(screen.getByText(/Ataques na luta: 18 · acertando 75%/)).toBeTruthy();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('mudar um campo apaga o resultado', () => {
        preparar();
        render(<SugerirHpPainel />);
        calcular();
        mudar(/^Rounds/, '2');
        expect(botaoAplicar()).toBeNull();
    });
    it('mostra erro quando o atacante não tem fonte de dano', () => {
        preparar({}, { inventario: [] });
        render(<SugerirHpPainel />);
        calcular();
        expect(screen.getByRole('alert').textContent).toMatch(/Nenhuma fonte de dano/);
        expect(botaoAplicar()).toBeNull();
    });
    it('taxa de acerto 0 não oferece Aplicar', () => {
        preparar();
        render(<SugerirHpPainel />);
        mudar(/^Ataques que acertam/, '0');
        calcular();
        expect(hpSugerido()).toBe(0);
        expect(botaoAplicar()).toBeNull();
    });
    it('Aplicar com confirmação grava vida/base e vida/atual', async () => {
        const personagens = preparar();
        render(<SugerirHpPainel />);
        calcular();
        const dano = simularDanoMedio({ atacante: personagens.Atacante, nomeNpc: 'Chefe', npc: personagens.Chefe, divisorPoderMesa: 1, cenarioRacas: {} });
        const esperado = sugerirVida({ dano, npc: personagens.Chefe, ataques: 18, taxaAcertoPct: '75' });
        expect(esperado.erro).toBeUndefined();
        expect(hpSugerido()).toBe(esperado.hp);
        await act(async () => { fireEvent.click(botaoAplicar()); });
        expect(confirmar).toHaveBeenCalledTimes(1);
        expect(confirmar.mock.calls[0][0]).toContain('Chefe');
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Chefe', { 'vida/base': esperado.base, 'vida/atual': Math.round(esperado.maxBruto) });
        expect(vidaMaximaExibida({ ...personagens.Chefe, vida: { ...personagens.Chefe.vida, base: esperado.base } })).toBeGreaterThan(0);
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('atualizada'), 'info');
    });
    it('cancelar a confirmação não grava', () => {
        preparar();
        confirmar.mockReturnValue(false);
        render(<SugerirHpPainel />);
        calcular();
        fireEvent.click(botaoAplicar());
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('falha na gravação gera alerta', async () => {
        preparar();
        salvarCamposPersonagem.mockResolvedValue(false);
        render(<SugerirHpPainel />);
        calcular();
        await act(async () => { fireEvent.click(botaoAplicar()); });
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('Não foi possível'), 'alerta');
    });
    it('ficha que não pode ser ajustada mostra erro e não oferece Aplicar', () => {
        // Os dois têm o mesmo bônus fixo de Vida (Poder parelho): a máxima nunca desce até o valor sugerido.
        const passivas = [{ nome: 'Titã', efeitos: [{ atributo: 'vida', propriedade: 'base', valor: 1e15 }] }];
        const personagens = preparar({}, { passivas });
        useStore.setState({ personagens: { ...personagens, Chefe: { ...personagens.Chefe, passivas } } });
        render(<SugerirHpPainel />);
        calcular();
        expect(screen.getByRole('alert').textContent).toMatch(/Não consegui ajustar/);
        expect(botaoAplicar()).toBeNull();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('ataque salvo (lista como objeto do Firebase) pode ser escolhido e simulado', () => {
        preparar({}, { ataqueConfig: { ataquesSalvos: { 0: { id: 7, nome: 'Combo', config: { poderesIds: [], magiasIds: [] } } } } });
        render(<SugerirHpPainel />);
        mudar(/^NPC \/ Boss/, 'Chefe');
        mudar(/^Atacante principal/, 'Atacante');
        mudar(/^Ataque simulado/, '7');
        fireEvent.click(botaoCalcular());
        expect(screen.queryByRole('alert')).toBeNull();
        expect(hpSugerido()).toBeGreaterThan(0);
    });
});

describe('SugerirHpPainel: luta em grupo', () => {
    const aliada = () => ficha({ inventario: [arma] });
    function montar(extra = {}) {
        const personagens = preparar();
        useStore.setState({ personagens: { ...personagens, Aliada: aliada(), ...extra } });
        render(<SugerirHpPainel />);
        mudar(/^NPC \/ Boss/, 'Chefe');
    }
    const grupoCom = (...nomes) => { mudar(/^Tipo de luta/, 'grupo'); nomes.forEach(n => mudar(/^Adicionar ao grupo/, n)); };

    it('dois atacantes pedem mais Vida que um, e cada um mostra a sua parte', () => {
        montar();
        mudar(/^Atacante principal/, 'Atacante');
        fireEvent.click(botaoCalcular());
        const solo = hpSugerido();
        grupoCom('Aliada');
        fireEvent.click(botaoCalcular());
        expect(hpSugerido()).toBeGreaterThan(solo);
        expect(screen.getByText(/contra 2 atacante\(s\)/)).toBeTruthy();
        expect(screen.getByLabelText(/Quanto cada atacante contribui/).children.length).toBe(2);
    });

    it('o atacante do solo entra no grupo; sem ninguém não calcula', () => {
        montar();
        mudar(/^Tipo de luta/, 'grupo');
        expect(botaoCalcular().disabled).toBe(true);
        mudar(/^Adicionar ao grupo/, 'Aliada');
        expect(botaoCalcular().disabled).toBe(false);
        fireEvent.click(screen.getByLabelText('Tirar Aliada do grupo'));
        expect(botaoCalcular().disabled).toBe(true);
    });

    it('atacante sem fonte de dano é apontado pelo nome', () => {
        montar({ Vazia: ficha() });
        grupoCom('Aliada', 'Vazia');
        fireEvent.click(botaoCalcular());
        expect(screen.getByRole('alert').textContent).toMatch(/^Vazia: /);
    });

    it('avisa quando o Poder novo do NPC derruba o dano', () => {
        montar();
        grupoCom('Atacante', 'Aliada');
        fireEvent.click(botaoCalcular());
        expect(screen.getByRole('status').textContent).toMatch(/dano causado nele cai \d+%/);
    });

    it('o que foi ajustado no solo vai junto para o grupo', () => {
        montar();
        mudar(/^Atacante principal/, 'Atacante');
        mudar(/^Ataques que acertam/, '40');
        mudar(/^Tipo de luta/, 'grupo');
        expect(screen.getByLabelText('Acerta (%) (Atacante)').value).toBe('40');
    });

    it('não aplica se a ficha de alguém do grupo mudou depois da conta', () => {
        montar();
        grupoCom('Atacante', 'Aliada');
        fireEvent.click(botaoCalcular());
        const atuais = useStore.getState().personagens;
        act(() => { useStore.setState({ personagens: { ...atuais, Aliada: { ...atuais.Aliada, forca: stat(5) } } }); });
        fireEvent.click(botaoAplicar());
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });

    it('Aplicar no grupo grava a Vida do NPC', async () => {
        montar();
        grupoCom('Atacante', 'Aliada');
        fireEvent.click(botaoCalcular());
        await act(async () => { fireEvent.click(botaoAplicar()); });
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Chefe', expect.objectContaining({ 'vida/base': expect.any(Number) }));
    });
});
