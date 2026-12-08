import React from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
    salvarCamposPersonagem: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), salvarCenarioCompleto: vi.fn(),
}));

import HabilidadesDoPoder from './HabilidadesDoPoder';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const hab = (extra = {}) => ({ id: 'h1', nome: 'Rajada', descricao: '', tipo: 'livre', usosMax: 3, usosPor: 'descanso', ...extra });
const dano = (extra = {}) => hab({ alvo: 'um', dano: { valor: '300' }, ...extra });
const ficha = (habs, extra = {}) => ({
    vida: stat(5000 * F), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes: [{ id: 7, nome: 'Arsenal', categoria: 'poder', ativa: true, ...(habs ? { habilidades: habs } : {}) }],
    inventario: [], passivas: [], combate: {}, ...extra,
});
const preparar = (habs, { personagens = {}, cenario = {}, isMestre = false } = {}) => {
    const minha = ficha(habs);
    useStore.setState({ minhaFicha: minha, meuNome: 'Aria', personagens: { Aria: minha, ...personagens }, cenario, isMestre, divisorPoderMesa: undefined });
};
const npc = () => ficha(null, { isNPC: true });
const eu = () => useStore.getState().minhaFicha;
const usos = () => eu().combate.usosPoderes?.hab_7_h1?.n || 0;
const clicar = (name) => fireEvent.click(screen.getByRole('button', { name }));
const grupo = () => screen.queryByRole('group', { name: 'Alvos de Rajada' });
const chips = () => within(grupo()).getAllByRole('button').filter(b => b.hasAttribute('aria-pressed')).map(b => b.textContent);
const feed = () => sync.enviarParaFeed.mock.calls.map(c => c[0]);
const abrir = () => { render(<HabilidadesDoPoder poderId={7} />); clicar('Usar Rajada'); };
const digitar = (el, value) => fireEvent.change(el, { target: { value } });

beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); window.prompt = vi.fn(() => null); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {}, isMestre: false }); });

describe('escolha de alvos', () => {
    it('abrir e cancelar nao gasta nada; Confirmar comeca desligado', () => {
        preparar([dano()], { personagens: { Golem: npc() } });
        abrir();
        expect(chips()).toEqual(['Aria (eu)', 'Golem']);
        expect(screen.getByRole('button', { name: 'Confirmar' }).disabled).toBe(true);
        clicar('Cancelar');
        expect(grupo()).toBeNull();
        expect(usos()).toBe(0);
        expect(feed()).toHaveLength(0);
    });
    it('confirmar aplica o dano, gasta 1 uso e manda textoMestre', () => {
        preparar([dano()], { personagens: { Golem: npc() } });
        abrir();
        clicar('Golem'); clicar('Confirmar');
        expect(usos()).toBe(1);
        expect(sync.aplicarDanoDireto).toHaveBeenCalledWith('Golem', 4700 * F, expect.anything());
        expect(feed()).toHaveLength(1);
        expect(feed()[0].texto).toContain('Golem sofreu o golpe');
        expect(feed()[0].textoMestre).toContain('Golem: 300');
        expect(feed()[0]).not.toHaveProperty('privado');
        expect(screen.getByRole('status').textContent).not.toContain('Golem: 300');
        expect(grupo()).toBeNull();
    });
    it('PvP barra todos os alvos: nada gasto e lista continua aberta', () => {
        preparar([dano()], { personagens: { Bruno: ficha() } });
        abrir();
        clicar('Bruno'); clicar('Confirmar');
        expect(screen.getByRole('status').textContent).toContain('durante um combate');
        expect(usos()).toBe(0);
        expect(feed()).toHaveLength(0);
        expect(grupo()).not.toBeNull();
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('"um alvo" troca a selecao; "varios" respeita o maximo e desmarca', () => {
        preparar([dano({ alvo: 'varios', maxAlvos: 2 })], { personagens: { Golem: npc(), Troll: npc() } });
        abrir();
        clicar('Golem'); clicar('Troll'); clicar('Aria (eu)');
        const marcado = (n) => screen.getByRole('button', { name: n }).getAttribute('aria-pressed');
        expect([marcado('Golem'), marcado('Troll'), marcado('Aria (eu)')]).toEqual(['true', 'true', 'false']);
        clicar('Golem');
        expect(marcado('Golem')).toBe('false');
        cleanup();
        preparar([dano()], { personagens: { Golem: npc(), Troll: npc() } });
        abrir();
        clicar('Golem'); clicar('Troll');
        expect([marcado('Golem'), marcado('Troll')]).toEqual(['false', 'true']);
    });
    it('jogador nao ve tokens ocultos; o Mestre ve', () => {
        const mesa = { personagens: { Golem: npc(), Espreitador: npc() }, cenario: { tokensOcultos: ['Espreitador'] } };
        preparar([dano()], mesa);
        abrir();
        expect(chips()).toEqual(['Aria (eu)', 'Golem']);
        cleanup();
        preparar([dano()], { ...mesa, isMestre: true });
        abrir();
        expect(chips()).toContain('Espreitador');
    });
    it('jogador nao ve quem uma ilusao escondeu nem figuras falsas', () => {
        const ilusor = ficha(null, { isNPC: true, poderes: [{ id: 'g', nome: 'Véu', ativa: true }] });
        const ilusoes = { x1: { id: 'x1', usuario: 'Ilusor', poderId: 'g', rank: 3, sentidos: ['visao'], alvos: [{ nome: 'Aria', estado: 'oculta' }], mapa: {
            e1: { id: 'e1', tipo: 'esconder', quem: 'Golem', cena: 'default' },
            e2: { id: 'e2', tipo: 'fantasma', nome: 'Miragem', x: 1, y: 1, cena: 'default' },
        } } };
        preparar([dano()], { personagens: { Golem: npc(), Ilusor: ilusor }, cenario: { ilusoes } });
        abrir();
        expect(chips()).toEqual(['Aria (eu)', 'Ilusor']);
    });
    it('motivo de nao poder usar aparece antes de abrir a lista', () => {
        preparar([dano({ semPoderLigado: false })]);
        useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, poderes: [{ ...s.minhaFicha.poderes[0], ativa: false }] } }));
        abrir();
        expect(grupo()).toBeNull();
        expect(screen.getByRole('status').textContent).toContain('Ative');
    });
    it('cura "em mim" usa direto, sem lista', () => {
        preparar([hab({ alvo: 'um', suporteEmMim: true, suporte: { cura: { fixo: 100 }, buffs: [], modo: 'uso', alvos: 'aliados' } })]);
        useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, vida: stat(100 * F) } }));
        abrir();
        expect(grupo()).toBeNull();
        expect(eu().vida.atual).toBe(200 * F);
        expect(usos()).toBe(1);
    });
});

describe('segredo e falhas', () => {
    it.each([['secreta', { secreta: true }], ['Genjutsu', { genjutsu: { rank: 2, sentidos: ['visao'] } }]])('%s: uma unica entrada, privada', (_n, extra) => {
        preparar([dano(extra)], { personagens: { Golem: npc() } });
        abrir();
        clicar('Golem'); clicar('Confirmar');
        expect(feed()).toHaveLength(1);
        expect(feed()[0].privado).toBe(true);
    });
    it('erro ao aplicar: avisa no feed para aplicar a mao', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        sync.aplicarDanoDireto.mockImplementationOnce(() => { throw new Error('falha'); });
        preparar([dano()], { personagens: { Golem: npc() } });
        abrir();
        clicar('Golem'); clicar('Confirmar');
        expect(feed()[0].texto).toContain('aplique à mão');
        expect(usos()).toBe(1);
    });
});

describe('formulario de efeitos', () => {
    const novaHab = () => {
        preparar();
        render(<HabilidadesDoPoder poderId={7} />);
        clicar(/Habilidades \(0\)/);
        clicar('+ Habilidade');
        digitar(screen.getByLabelText('Nome da Habilidade'), 'Rajada');
    };
    const efeitos = () => clicar(/Efeitos automáticos/);
    const salvas = () => eu().poderes[0].habilidades;

    it('sem mexer nos efeitos nao grava campos de efeito', () => {
        novaHab();
        clicar('Salvar Habilidade');
        ['alvo', 'dano', 'estados', 'suporte'].forEach(k => expect(salvas()[0]).not.toHaveProperty(k));
    });
    it('dano invalido mostra erro e nao salva', () => {
        novaHab(); efeitos();
        digitar(screen.getByLabelText('Dano da Habilidade'), 'muito');
        clicar('Salvar Habilidade');
        expect(screen.getByRole('alert').textContent).toContain('Dano inválido');
        expect(salvas()).toBeUndefined();
    });
    it('grava dano, tipo, estados sem "so em critico", cura, escudo e alvos; editar preserva', () => {
        novaHab(); efeitos();
        expect(screen.queryByRole('group', { name: 'Tipo de Dano' })).toBeNull();
        digitar(screen.getByLabelText('Dano da Habilidade'), '1.000');
        clicar(/Cortante/);
        fireEvent.click(screen.getByLabelText('Dano Verdadeiro'));
        digitar(screen.getByLabelText('Quem recebe'), 'varios');
        digitar(screen.getByLabelText('Máximo de alvos'), '50');
        clicar('+ Estado');
        expect(screen.queryByText('só em crítico')).toBeNull();
        digitar(screen.getByLabelText('Cura fixa'), '20');
        digitar(screen.getByLabelText('Escudo fixo'), '30');
        fireEvent.click(screen.getByLabelText('Cura, escudo e bônus vão em mim'));
        clicar('Salvar Habilidade');
        const esperado = { alvo: 'varios', maxAlvos: 10, suporteEmMim: true, dano: { valor: '1000', tiposDano: ['cortante'], verdadeiro: true }, estados: [{ id: 'sangrando', stacks: 1 }], suporte: { cura: { fixo: 20 }, escudo: { valor: 30 } } };
        expect(salvas()[0]).toMatchObject(esperado);
        const antes = JSON.parse(JSON.stringify(salvas()[0]));
        clicar('Editar Rajada');
        expect(screen.getByLabelText('Dano da Habilidade').value).toBe('1000');
        clicar('Salvar Habilidade');
        expect(salvas()[0]).toEqual(antes);
    });
    it('bonus negativo pode ser adicionado', () => {
        novaHab(); efeitos();
        digitar(screen.getByLabelText('Valor do buff'), '-3');
        clicar('➕ Buff');
        clicar('Salvar Habilidade');
        expect(salvas()[0].suporte.buffs[0].valor).toBe(-3);
    });
    it('Passiva nao mostra efeitos', () => {
        novaHab();
        digitar(screen.getByLabelText(/Como se usa/), 'passiva');
        expect(screen.queryByRole('button', { name: /Efeitos automáticos/ })).toBeNull();
    });
});
