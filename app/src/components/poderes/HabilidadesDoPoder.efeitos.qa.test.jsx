import React from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
    salvarCamposPersonagem: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), salvarCenarioCompleto: vi.fn(),
}));

import { UsoDiretoUsar, UsoDiretoEditor } from './UsoDireto';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
// Item de uso direto com dano em um alvo (a "Rajada" das antigas Habilidades de dentro do Poder).
const item = (extra = {}) => ({
    id: 'i1', nome: 'Rajada', descricao: '', categoria: 'habilidade', uso: 'direto', ativa: false, efeitos: [], efeitosPassivos: [],
    tipoAcao: 'livre', usosMax: 3, usosPor: 'descanso', direto: { alvo: 'um', dano: { valor: '300' } }, ...extra,
});
const ficha = (poderes, extra = {}) => ({
    vida: stat(5000 * F), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes: poderes || [], inventario: [], passivas: [], combate: {}, ...extra,
});
const preparar = (poderes, { personagens = {}, cenario = {}, isMestre = false } = {}) => {
    const minha = ficha(poderes);
    useStore.setState({ minhaFicha: minha, meuNome: 'Aria', personagens: { Aria: minha, ...personagens }, cenario, isMestre, divisorPoderMesa: undefined });
};
const npc = () => ficha(null, { isNPC: true });
const eu = () => useStore.getState().minhaFicha;
const usos = () => eu().combate.usosPoderes?.i1?.n || 0;
const clicar = (name) => fireEvent.click(screen.getByRole('button', { name }));
const grupo = () => screen.queryByRole('group', { name: 'Alvos de Rajada' });
const chips = () => within(grupo()).getAllByRole('button').filter(b => b.hasAttribute('aria-pressed')).map(b => b.textContent);
const feed = () => sync.enviarParaFeed.mock.calls.map(c => c[0]);
function Vivo({ id = 'i1', editor = false }) {
    const p = useStore(s => s.minhaFicha.poderes.find(x => String(x.id) === String(id)));
    return editor ? <UsoDiretoEditor poder={p} /> : <UsoDiretoUsar poder={p} />;
}
const abrir = () => { render(<Vivo />); clicar('Usar Rajada'); };
const digitar = (el, value) => fireEvent.change(el, { target: { value } });

beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); window.prompt = vi.fn(() => null); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {}, isMestre: false }); });

describe('escolha de alvos', () => {
    it('abrir e cancelar nao gasta nada; Confirmar comeca desligado', () => {
        preparar([item()], { personagens: { Golem: npc() } });
        abrir();
        expect(chips()).toEqual(['Aria (eu)', 'Golem']);
        expect(screen.getByRole('button', { name: 'Confirmar' }).disabled).toBe(true);
        clicar('Cancelar');
        expect(grupo()).toBeNull();
        expect(usos()).toBe(0);
        expect(feed()).toHaveLength(0);
    });
    it('confirmar aplica o dano, gasta 1 uso e manda textoMestre', () => {
        preparar([item()], { personagens: { Golem: npc() } });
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
        preparar([item()], { personagens: { Bruno: ficha([]) } });
        abrir();
        clicar('Bruno'); clicar('Confirmar');
        expect(screen.getByRole('status').textContent).toContain('durante um combate');
        expect(usos()).toBe(0);
        expect(feed()).toHaveLength(0);
        expect(grupo()).not.toBeNull();
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('"um alvo" troca a selecao; "varios" respeita o maximo e desmarca', () => {
        preparar([item({ direto: { alvo: 'varios', maxAlvos: 2, dano: { valor: '300' } } })], { personagens: { Golem: npc(), Troll: npc() } });
        abrir();
        clicar('Golem'); clicar('Troll'); clicar('Aria (eu)');
        const marcado = (n) => screen.getByRole('button', { name: n }).getAttribute('aria-pressed');
        expect([marcado('Golem'), marcado('Troll'), marcado('Aria (eu)')]).toEqual(['true', 'true', 'false']);
        clicar('Golem');
        expect(marcado('Golem')).toBe('false');
        cleanup();
        preparar([item()], { personagens: { Golem: npc(), Troll: npc() } });
        abrir();
        clicar('Golem'); clicar('Troll');
        expect([marcado('Golem'), marcado('Troll')]).toEqual(['false', 'true']);
    });
    it('jogador nao ve tokens ocultos; o Mestre ve', () => {
        const mesa = { personagens: { Golem: npc(), Espreitador: npc() }, cenario: { tokensOcultos: ['Espreitador'] } };
        preparar([item()], mesa);
        abrir();
        expect(chips()).toEqual(['Aria (eu)', 'Golem']);
        cleanup();
        preparar([item()], { ...mesa, isMestre: true });
        abrir();
        expect(chips()).toContain('Espreitador');
    });
    it('jogador nao ve quem uma ilusao escondeu nem figuras falsas', () => {
        const ilusor = ficha([{ id: 'g', nome: 'Véu', ativa: true }], { isNPC: true });
        const ilusoes = { x1: { id: 'x1', usuario: 'Ilusor', poderId: 'g', rank: 3, sentidos: ['visao'], alvos: [{ nome: 'Aria', estado: 'oculta' }], mapa: {
            e1: { id: 'e1', tipo: 'esconder', quem: 'Golem', cena: 'default' },
            e2: { id: 'e2', tipo: 'fantasma', nome: 'Miragem', x: 1, y: 1, cena: 'default' },
        } } };
        preparar([item()], { personagens: { Golem: npc(), Ilusor: ilusor }, cenario: { ilusoes } });
        abrir();
        expect(chips()).toEqual(['Aria (eu)', 'Ilusor']);
    });
    it('motivo de nao poder usar (requisito) aparece antes de abrir a lista', () => {
        preparar([{ id: 7, nome: 'Arsenal', categoria: 'poder', ativa: false }, item({ requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 7, nome: 'Arsenal' } }] })]);
        abrir();
        expect(grupo()).toBeNull();
        expect(screen.getByRole('status').textContent).toContain('precisa de');
        expect(screen.getByRole('status').textContent).toContain('Arsenal');
    });
    it('sem usos restantes: o motivo aparece antes de abrir a lista', () => {
        preparar([item({ usosMax: 1 })]);
        useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, combate: { usosPoderes: { i1: { n: 1, cena: 'default' } } } } }));
        abrir();
        expect(grupo()).toBeNull();
        expect(screen.getByRole('status').textContent).toContain('Sem usos');
    });
    it('cura "em mim" usa direto, sem lista', () => {
        preparar([item({ direto: { alvo: 'um', suporteEmMim: true, suporte: { cura: { fixo: 100 }, buffs: [], modo: 'uso', alvos: 'aliados' } } })]);
        useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, vida: stat(100 * F) } }));
        abrir();
        expect(grupo()).toBeNull();
        expect(eu().vida.atual).toBe(200 * F);
        expect(usos()).toBe(1);
    });
    it('alvo "si" aplica em mim sem lista', () => {
        preparar([item({ direto: { alvo: 'si', suporte: { cura: { fixo: 50 }, buffs: [], modo: 'uso', alvos: 'aliados' } } })]);
        useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, vida: stat(100 * F) } }));
        abrir();
        expect(grupo()).toBeNull();
        expect(eu().vida.atual).toBe(150 * F);
    });
    it('Confirmar sem escolher nada fica desabilitado e nada acontece', () => {
        preparar([item()], { personagens: { Golem: npc() } });
        abrir();
        fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
        expect(usos()).toBe(0);
        expect(grupo()).not.toBeNull();
    });
});

describe('segredo e falhas', () => {
    it.each([['secreta', { direto: { alvo: 'um', dano: { valor: '300' }, secreta: true } }], ['Genjutsu', { genjutsu: { rank: 2, sentidos: ['visao'] } }]])('%s: uma unica entrada, privada', (_n, extra) => {
        preparar([item(extra)], { personagens: { Golem: npc() } });
        abrir();
        clicar('Golem'); clicar('Confirmar');
        expect(feed()).toHaveLength(1);
        expect(feed()[0].privado).toBe(true);
    });
    it('erro ao aplicar: avisa no feed para aplicar a mao e mantem o uso gasto', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        sync.aplicarDanoDireto.mockImplementationOnce(() => { throw new Error('falha'); });
        preparar([item()], { personagens: { Golem: npc() } });
        abrir();
        clicar('Golem'); clicar('Confirmar');
        expect(feed()[0].texto).toContain('aplique à mão');
        expect(usos()).toBe(1);
    });
});

describe('UsoDiretoEditor - efeitos do uso direto no cartao', () => {
    const novo = (extra) => { preparar([item({ direto: {}, ...extra })]); render(<Vivo editor />); clicar(/Efeitos do uso direto/); };
    const efeitos = () => clicar(/Efeitos automáticos/);
    const salvar = () => clicar('Salvar efeitos');
    const direto = () => eu().poderes[0].direto;

    it('nao renderiza para item que nao e de uso direto nem para poder nulo', () => {
        preparar([item({ uso: 'ligar' })]);
        const { container, rerender } = render(<Vivo editor />);
        expect(container.innerHTML).toBe('');
        rerender(<UsoDiretoEditor poder={null} />);
        expect(container.innerHTML).toBe('');
    });
    it('fechado mostra os selos do que esta configurado', () => {
        preparar([item({ usosMax: 2 })]);
        render(<Vivo editor />);
        expect(screen.getByText('🎯 Um alvo')).toBeTruthy();
        expect(screen.getByText('💥 300')).toBeTruthy();
    });
    it('sem mexer nos efeitos nao grava campos de efeito', () => {
        novo();
        salvar();
        ['alvo', 'dano', 'estados', 'suporte'].forEach(k => expect(direto()).not.toHaveProperty(k));
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('dado invalido mostra erro e nao salva', () => {
        novo();
        digitar(screen.getByPlaceholderText('1d4'), 'muito');
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('Dado inválido');
        expect(direto()).toEqual({});
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('dano invalido mostra erro e nao salva', () => {
        novo(); efeitos();
        digitar(screen.getByLabelText('Dano da Habilidade'), 'muito');
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('Dano inválido');
        expect(direto()).toEqual({});
    });
    it('grava dano, tipo, estados sem "so em critico", cura, escudo e alvos; editar preserva', () => {
        novo(); efeitos();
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
        salvar();
        const esperado = { alvo: 'varios', maxAlvos: 10, suporteEmMim: true, dano: { valor: '1000', tiposDano: ['cortante'], verdadeiro: true }, estados: [{ id: 'sangrando', stacks: 1 }], suporte: { cura: { fixo: 20 }, escudo: { valor: 30 } } };
        expect(direto()).toMatchObject(esperado);
        const antes = JSON.parse(JSON.stringify(direto()));
        clicar(/Efeitos do uso direto/);
        expect(screen.getByLabelText('Dano da Habilidade').value).toBe('1000');
        salvar();
        expect(direto()).toEqual(antes);
    });
    it('bonus negativo pode ser adicionado', () => {
        novo(); efeitos();
        digitar(screen.getByLabelText('Valor do buff'), '-3');
        clicar('➕ Buff');
        salvar();
        expect(direto().suporte.buffs[0].valor).toBe(-3);
    });
    it('dado, efeito do Mestre e "nao anunciar" sao gravados', () => {
        novo();
        digitar(screen.getByPlaceholderText('1d4'), '2D6+3');
        digitar(screen.getByLabelText('Efeito que o Mestre resolve'), 'derruba');
        fireEvent.click(screen.getByLabelText(/Não anunciar/));
        salvar();
        expect(direto()).toEqual({ dados: '2d6+3', efeitoMesa: 'derruba', secreta: true });
    });
    it('Passiva esconde os efeitos e grava so passiva (descarta o dano antigo)', () => {
        novo({ direto: { alvo: 'um', dano: { valor: '300' } } });
        fireEvent.click(screen.getByLabelText(/Passiva: vale sozinha/));
        expect(screen.queryByRole('button', { name: /Efeitos automáticos/ })).toBeNull();
        expect(screen.queryByPlaceholderText('1d4')).toBeNull();
        salvar();
        expect(direto()).toEqual({ passiva: true });
    });
    it('passiva com dano invalido digitado antes nao bloqueia o salvar', () => {
        novo();
        digitar(screen.getByPlaceholderText('1d4'), 'xxx');
        fireEvent.click(screen.getByLabelText(/Passiva: vale sozinha/));
        salvar();
        expect(screen.queryByRole('alert')).toBeNull();
        expect(direto()).toEqual({ passiva: true });
    });
    it('cancelar nao muda nada e fecha', () => {
        novo();
        digitar(screen.getByPlaceholderText('1d4'), '1d4');
        clicar('Cancelar');
        expect(direto()).toEqual({});
        expect(screen.queryByPlaceholderText('1d4')).toBeNull();
    });
    it('salvar mexe so no item editado, nao nos outros', () => {
        preparar([item({ id: 'a', nome: 'Rajada', direto: {} }), item({ id: 'b', nome: 'Outra', direto: { dados: '1d4' } })]);
        render(<Vivo editor id="a" />);
        clicar(/Efeitos do uso direto/);
        digitar(screen.getByPlaceholderText('1d4'), '1d8');
        salvar();
        expect(eu().poderes[0].direto).toEqual({ dados: '1d8' });
        expect(eu().poderes[1].direto).toEqual({ dados: '1d4' });
    });
    it('nao altera custo, usos, recarga nem Acao do item', () => {
        const extra = { custoPorTurno: [{ valor: 5, modo: 'fixo', energia: 'mana' }], usosMax: 2, usosPor: 'cena', recargaTurnos: 3, tipoAcao: 'bonus' };
        novo(extra);
        digitar(screen.getByPlaceholderText('1d4'), '1d4');
        salvar();
        expect(eu().poderes[0]).toMatchObject(extra);
    });
});
