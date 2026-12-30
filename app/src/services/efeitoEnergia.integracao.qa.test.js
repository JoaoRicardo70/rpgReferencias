import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    salvarCamposPersonagem: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), aplicarDanoDireto: vi.fn(),
}));
vi.mock('./empurrao', async (original) => ({ ...(await original()), pedirEmpurrao: vi.fn(() => []) }));

import useStore from '../stores/useStore';
import * as sync from './firebase-sync';
import { criarPosGolpe } from './posGolpe';
import { aplicarEfeitosDaHabilidade } from './habilidadesEfeitos';
import { aplicarAurasNoTurno } from './auraTurno';
import { soltar, reagarrar } from './agarrao';
import { normalizarHabilidade } from '../core/habilidadesPoder';
import { registrarEstadosDaMesa } from '../core/condicoes';
import { getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS } from '../core/vitals';

// QA - a energia do golpe/Habilidade muda a força do que fica no alvo.
beforeAll(() => registrarEstadosDaMesa({ cond_circuito: { nome: 'Circuito Elétrico', mecanica: { golpeFraco: 20, golpeFracoEnergia: 'mana', danoTurno: '2d6' } } }));
afterAll(() => registrarEstadosDaMesa({}));

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual, base = 100000000) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', regeneracao: 0 });
const nova = (extra = {}) => ({ vida: stat(5000 * F), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });

const ESPERADO = { aura: { forca: 1.5, duracao: 4 }, mana: { duracao: 3 }, chakra: { forca: 0.5, duracao: 3 }, corpo: { duracao: 3 } };
const circuito = [{ id: 'cond_circuito', stacks: 1, duracao: 3 }];
const conferir = (campos, energia) => {
    const c = campos.condicoes[0];
    expect(c.forca).toBe(ESPERADO[energia].forca);
    expect(campos.duracaoEstados.cond_circuito).toBe(ESPERADO[energia].duracao);
};
const gravado = (nome, chave) => sync.salvarCamposPersonagem.mock.calls.filter(c => c[0] === nome && c[1][chave] !== undefined).map(c => c[1])[0];

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ meuNome: 'Heroi', isMestre: true, minhaFicha: nova(), personagens: {}, cenario: {}, divisorPoderMesa: undefined });
});

describe('criarPosGolpe', () => {
    const alvo = () => ({ isPersonagem: true, personagemNome: 'Vilao', nome: 'Vilao', ficha: nova() });
    const bater = (energia, extra = {}) => {
        const p = criarPosGolpe({ estados: circuito, nomeAtacante: 'Heroi', energias: [energia], ...extra });
        p.aplicar('pj:Vilao', alvo(), 10);
        return p;
    };
    it.each(['aura', 'mana', 'chakra', 'corpo'])('golpe de %s contra condição que prejudica Mana', (energia) => {
        const p = bater(energia);
        conferir(gravado('Vilao', 'condicoes'), energia);
        const publico = p.resultado().textos.join(' ');
        expect(publico).toContain('Circuito Elétrico');
        expect(publico).not.toMatch(/energia|\bAura\b|\bMana\b|Chakra/i);
        const feed = p.comAvisosDeEnergia({ a: 1 });
        if (energia === 'aura' || energia === 'chakra') expect(feed.avisosEnergia).toHaveLength(1);
        else expect(feed).toEqual({ a: 1 });
    });
    it('junta aos avisos já existentes sem perdê-los; golpe secreto marca o aviso', () => {
        const feed = bater('aura', { energiaOculta: true }).comAvisosDeEnergia({ avisosEnergia: [{ texto: 'dano' }] });
        expect(feed.avisosEnergia.map(a => a.texto)[0]).toBe('dano');
        expect(feed.avisosEnergia[1].oculta).toBe(true);
    });
    it('sem energias informadas nada muda', () => {
        const p = criarPosGolpe({ estados: circuito, nomeAtacante: 'Heroi' });
        p.aplicar('pj:Vilao', alvo(), 10);
        const c = gravado('Vilao', 'condicoes');
        expect(c.condicoes[0].forca).toBeUndefined();
        expect(c.duracaoEstados.cond_circuito).toBe(3);
    });
    it('alvos sem ficha não quebram nem geram aviso', () => {
        const p = criarPosGolpe({ estados: circuito, energias: ['aura'] });
        p.aplicar('g', { isPersonagem: false, nome: 'Goblin', vida: 10 }, 10);
        expect(p.comAvisosDeEnergia({})).toEqual({});
    });
    it('dreno de Mana ao acertar é maior com Aura', () => {
        const p = criarPosGolpe({ aoAcertar: [{ tipo: 'drenarEnergiaAlvo', modo: 'fixo', valor: 10, energia: 'mana' }], energias: ['aura'] });
        p.aplicar('pj:Vilao', alvo(), 10);
        expect(gravado('Vilao', 'mana/atual')['mana/atual']).toBe(100 * F - 15 * F);
        expect(p.comAvisosDeEnergia({}).avisosEnergia).toHaveLength(1);
    });
});

describe('aplicarEfeitosDaHabilidade', () => {
    const usar = (energia, alvos = ['Vilao'], extra = {}) => {
        const hab = normalizarHabilidade({ id: 'h', nome: 'Rajada', tipo: 'acao', custo: { energia, valor: 1, modo: 'fixo' }, estados: circuito, ...extra });
        const st = useStore.getState();
        return aplicarEfeitosDaHabilidade({ hab, poder: { id: 'p', nome: 'Arsenal' }, alvos, usuario: { nome: 'Heroi', souEuMesmo: true, updateFicha: st.updateFicha, salvar: vi.fn() } });
    };
    beforeEach(() => useStore.setState({ personagens: { Vilao: nova() } }));
    it.each(['aura', 'mana', 'chakra', 'corpo'])('Habilidade de %s', (energia) => {
        const r = usar(energia);
        conferir(gravado('Vilao', 'condicoes'), energia);
        expect([...r.textos, ...r.textosMestre].join(' ')).not.toMatch(/energia|\bAura\b|\bMana\b|Chakra/i);
        if (energia === 'aura') expect(r.avisosEnergia[0].texto).toContain('Aura contra Mana');
        if (energia === 'mana') expect(r.avisosEnergia).toBeUndefined();
    });
    it('quem usa em si mesmo não muda', () => {
        const r = usar('aura', ['Heroi']);
        const c = useStore.getState().minhaFicha.condicoes[0];
        expect(c.forca).toBeUndefined();
        expect(useStore.getState().minhaFicha.duracaoEstados.cond_circuito).toBe(3);
        expect(r.avisosEnergia).toBeUndefined();
    });

    const suporte = (buffs) => ({ estados: [], suporte: { buffs, duracao: 2, duracaoModo: 'turnos', alvos: 'aliados' } });
    const buffsDo = () => gravado('Vilao', 'buffsTemporarios').buffsTemporarios[0];
    const usandoMana = () => useStore.setState({ personagens: { Vilao: nova({ combate: { escudoEnergia: { energia: 'mana', ts: Date.now() } } }) } });
    it('penalidade cresce 50% e ganha 1 turno; o texto mostra o que entrou', () => {
        usandoMana();
        const r = usar('aura', ['Vilao'], suporte([{ atributo: 'forca', propriedade: 'base', valor: -4 }]));
        expect(buffsDo().efeitos[0].valor).toBe(-6);
        expect(buffsDo().restantes).toBe(3);
        expect(r.textos.join(' ')).toContain('-6');
        expect(r.textos.join(' ')).toContain('por 3 turno(s)');
        expect(r.avisosEnergia).toHaveLength(1);
    });
    it('bônus puro não muda', () => {
        usandoMana();
        const r = usar('aura', ['Vilao'], suporte([{ atributo: 'forca', propriedade: 'base', valor: 4 }]));
        expect(buffsDo()).toMatchObject({ restantes: 2 });
        expect(r.avisosEnergia).toBeUndefined();
    });
    it('bônus bom junto de uma penalidade não deveria ganhar turno extra', () => {
        usandoMana();
        usar('aura', ['Vilao'], suporte([{ atributo: 'forca', propriedade: 'base', valor: -4 }, { atributo: 'destreza', propriedade: 'base', valor: 10 }]));
        const todos = gravado('Vilao', 'buffsTemporarios').buffsTemporarios;
        const bom = todos.find(b => b.efeitos.some(e => e.valor === 10));
        expect(bom.restantes).toBe(2);
    });
});

describe('outros caminhos', () => {
    it('o dreno de uma aura por turno deveria seguir a vantagem (Aura contra o dreno de Mana)', () => {
        const pos = (x) => ({ x, y: 0, z: 0, cenaId: 'c1' });
        const poder = { id: 'a1', nome: 'Aura Viva', ativa: true, custoPorTurno: { energia: 'aura', valor: 1, modo: 'fixo' }, auraTurno: { raio: 3, alvos: 'inimigos', dreno: { energia: 'mana', pct: 10 } } };
        const vilao = nova({ isNPC: true, posicao: pos(1), iniciativa: 0 });
        vilao.mana.atual = getTetoExibidoComFator('mana', vilao);
        useStore.setState({ minhaFicha: nova({ poderes: [poder], posicao: pos(0), iniciativa: 0 }), personagens: { Vilao: vilao }, cenario: { ativa: 'c1', lista: { c1: { escala: 1.5 } } } });
        aplicarAurasNoTurno('Vilao', 'c1');
        const teto = getTetoExibidoComFator('mana', vilao);
        const tirado = teto - gravado('Vilao', 'mana/atual')['mana/atual'];
        expect(tirado / teto).toBeCloseTo(0.15, 3);
    });
    it('soltar e reverter o agarrão mantém a força do estado', () => {
        useStore.setState({ personagens: { Vilao: nova({ condicoes: [{ id: 'agarrado', stacks: 1, fonte: 'Heroi', forca: 1.5 }] }) } });
        sync.salvarCamposPersonagem.mockImplementation((nome, campos) => {
            useStore.setState(s => ({ personagens: { ...s.personagens, [nome]: { ...s.personagens[nome], condicoes: campos.condicoes || undefined, duracaoEstados: campos.duracaoEstados || undefined } } }));
        });
        const antes = soltar('Vilao');
        reagarrar('Vilao', antes);
        expect(useStore.getState().personagens.Vilao.condicoes[0].forca).toBe(1.5);
    });
});
