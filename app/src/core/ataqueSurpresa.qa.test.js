import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import useStore from '../stores/useStore';
import { passaQuando, normalizarQuando, opcoesQuandoPara, desvantagemImpostaAoAtacante, normalizarQuandoMultiplicador, ATRIBUTOS_COM_QUANDO } from './efeitosCondicionais';
import { calcularAcerto } from './engine';
import { motivoDeNaoPerceber } from './arremessoAutomatico';
import { motivoDeNaoPerceber as original } from './sentirPresenca';

const cond = (...ids) => ({ condicoes: ids.map(id => ({ id, stacks: 1 })) });
const des = { atributo: 'desvantagem_atacante', propriedade: 'base', valor: 1, quando: 'ataque_surpresa' };
const sentir = { atributo: 'sentir_presenca', propriedade: 'base', valor: 5 };
const ficha = (efeitos = [], extra = {}) => ({
    bio: {}, forca: { base: 316000 }, poderes: [], inventario: [], seresSelados: [], vida: { atual: 10 },
    posicao: { x: 0, y: 0, z: 0, cenaId: 'c1' }, passivas: [{ nome: 'p', efeitos }], ...extra,
});
const defensor = (extra = {}, efeitos = [des]) => ficha(efeitos, extra);
const atacante = (extra = {}) => ficha([], { posicao: { x: 1, y: 0, z: 0, cenaId: 'c1' }, ...extra });
const assassino = () => atacante({ bio: { classe: 'Assassin' }, ocultacaoPoder: 100 });

beforeEach(() => useStore.setState({ cenario: { ativa: 'c1', lista: { c1: { escala: 1.5 } } }, personagens: {}, minhaFicha: {}, meuNome: '' }));
afterEach(() => vi.restoreAllMocks());

const atacar = (atk, def, extra = {}) => {
    vi.spyOn(Math, 'random').mockReturnValue(0.45);
    return calcularAcerto({ qD: 1, fD: 20, prof: 0, bonus: 0, sels: ['forca'], minhaFicha: atk, itensEquipados: [], alvo: { nome: 'Vilao', isPersonagem: true, ficha: def }, ...extra });
};

const casos = [
    ['defensor Surpreso', cond('surpreso'), () => atacante(), 'Surpreso'],
    ['defensor Cego', cond('cego'), () => atacante(), 'Cego'],
    ['defensor Cego/Surdo', cond('cegosurdo'), () => atacante(), 'Cego'],
    ['atacante Invisível', {}, () => atacante(cond('invisivel')), 'Atacante invisível'],
    ['atacante Escondido', {}, () => atacante(cond('escondido')), 'Atacante escondido'],
    ['Assassino ocultando', {}, assassino, 'Atacante escondido'],
];

describe('condição ataque_surpresa na rolagem', () => {
    it.each(casos)('%s: 1 dado de desvantagem, que cancela a Vantagem da surpresa', (_, extraDef, atk, motivo) => {
        const def = defensor(extraDef);
        expect(motivoDeNaoPerceber(atk(), def)).toBe(motivo);
        const r = atacar(atk(), def);
        expect(r.desvantagemDoAlvo).toBe(1);
        // Cego/Surdo antigo é o único estado que não dá Vantagem a quem ataca.
        expect(r.vantagemLiquida || 0).toBe(extraDef.condicoes?.[0].id === 'cegosurdo' ? -1 : 0);
        expect(r.profBonusTexto).toContain('impõe 1 dado(s) de desvantagem');
    });
    it.each(casos)('%s: é exatamente 1 dado a mais que sem o efeito', (_, extraDef, atk) => {
        const sem = atacar(atk(), defensor(extraDef, [])).vantagemLiquida || 0;
        vi.restoreAllMocks();
        expect(atacar(atk(), defensor(extraDef)).vantagemLiquida || 0).toBe(sem - 1);
    });
    it('quando o defensor percebe não há desvantagem', () => {
        const r = atacar(atacante(), defensor());
        expect('desvantagemDoAlvo' in r).toBe(false);
    });
    it.each(casos.filter(c => c[3] !== 'Surpreso'))('Sentir Presença anula: %s', (_, extraDef, atk) => {
        const def = defensor(extraDef, [des, sentir]);
        expect(motivoDeNaoPerceber(atk(), def)).toBe('');
        expect('desvantagemDoAlvo' in atacar(atk(), def)).toBe(false);
    });
    it('Sentir Presença não anula Surpreso', () => {
        expect(atacar(atacante(), defensor(cond('surpreso'), [des, sentir])).desvantagemDoAlvo).toBe(1);
    });
    it('Sentir Presença fora de alcance não anula', () => {
        const atk = atacante({ ...cond('invisivel'), posicao: { x: 30, y: 0, z: 0, cenaId: 'c1' } });
        expect(atacar(atk, defensor({}, [des, sentir])).desvantagemDoAlvo).toBe(1);
    });
    it('alvo NPC, sem ficha ou nulo não quebra nem impõe', () => {
        const atk = atacante(cond('invisivel'));
        for (const alvo of [null, { nome: 'Goblin' }, { nome: 'Goblin', isPersonagem: false, ficha: defensor() }, { nome: 'Goblin', isPersonagem: true }]) {
            vi.restoreAllMocks();
            expect('desvantagemDoAlvo' in atacar(atk, null, { alvo })).toBe(false);
        }
    });
    it('golpe em área (aplicarDesvantagemDoAlvo false) não impõe', () => {
        expect('desvantagemDoAlvo' in atacar(atacante(), defensor(cond('surpreso')), { aplicarDesvantagemDoAlvo: false })).toBe(false);
    });
});

describe('falha fechada', () => {
    it('sem a função de contexto não vale', () => {
        expect(passaQuando(des, {})).toBe(false);
        expect(passaQuando(des, { atacadoDeSurpresa: true })).toBe(false);
        expect(passaQuando(des, { atacadoDeSurpresa: () => 'sim' })).toBe(false);
        expect(passaQuando(des, { atacadoDeSurpresa: () => true })).toBe(true);
        expect(desvantagemImpostaAoAtacante(defensor(cond('surpreso')), atacante())).toBe(0);
    });
    it('em outros atributos não vale, mesmo com o atacante invisível', () => {
        const atk = ficha([{ atributo: 'vantagem', propriedade: 'base', valor: 1, escopo: 'ataque', quando: 'ataque_surpresa' }]);
        const r = atacar(atk, defensor(cond('surpreso'), []));
        expect(r.vantagemLiquida).toBe(1); // só a da surpresa
    });
    it('não é aceita em multiplicador e normaliza maiúsculas', () => {
        expect(normalizarQuandoMultiplicador('ataque_surpresa')).toBeFalsy();
        expect(normalizarQuando('Ataque_Surpresa')).toBe('ataque_surpresa');
        expect(ATRIBUTOS_COM_QUANDO).toContain('desvantagem_atacante');
    });
    it('opcoesQuandoPara só oferece em desvantagem_atacante ou se já é a atual', () => {
        const tem = (...a) => opcoesQuandoPara(...a).some(o => o.id === 'ataque_surpresa');
        expect(tem('base', 'desvantagem_atacante')).toBe(true);
        expect(tem('base', 'vantagem')).toBe(false);
        expect(tem('base')).toBe(false);
        expect(tem('base', 'vantagem', 'ataque_surpresa')).toBe(true);
        expect(tem('mgeral', 'desvantagem_atacante', 'ataque_surpresa')).toBe(false);
    });
});

describe('motivoDeNaoPerceber reexportada', () => {
    it('é a mesma função e tolera fichas nulas', () => {
        expect(motivoDeNaoPerceber).toBe(original);
        expect(motivoDeNaoPerceber(null, null)).toBe('');
        expect(motivoDeNaoPerceber(undefined, defensor())).toBe('');
    });
    it('precedência: Surpreso > Cego > invisível > escondido', () => {
        expect(motivoDeNaoPerceber(atacante(cond('invisivel', 'escondido')), defensor(cond('surpreso', 'cego')))).toBe('Surpreso');
        expect(motivoDeNaoPerceber(atacante(cond('invisivel', 'escondido')), defensor(cond('cego')))).toBe('Cego');
        expect(motivoDeNaoPerceber(atacante(cond('invisivel', 'escondido')), defensor())).toBe('Atacante invisível');
    });
});
