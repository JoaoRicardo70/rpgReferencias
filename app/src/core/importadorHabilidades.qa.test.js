import { describe, it, expect } from 'vitest';
import { montarPromptHabilidades, prepararHabilidadeImportada, temDadoDeUso, prepararPreviaHabilidades, vagasDeHabilidade, selosDaPrevia } from './importadorHabilidades';
import { lerRespostaDaIA } from './importadorIA';
import { LIMITE_HABILIDADES, LIMITE_DESCRICAO_HABILIDADE } from './habilidadesPoder';

const preparar = (extra) => prepararHabilidadeImportada({ nome: 'Golpe Prisma', descricao: 'texto original', ...extra });
const zerada = () => ({
    usosMax: 0, usosPor: '', recargaTurnos: 0, custo: { modo: 'fixo', valor: 0, energia: 'mana' }, dados: '', dano: { valor: 0, tiposDano: [] },
    estados: [], cura: { dadosQtd: 0, dadosFaces: 8, fixo: 0, percVida: 0 }, escudo: { valor: 0, percVida: 0, tipo: 'escudo' },
    buffs: [], duracaoBuffs: 0, genjutsu: null, efeitoMesa: '', semPoderLigado: false,
});

describe('montarPromptHabilidades', () => {
    it('leva nome (sem aspas duplas) e texto aparado', () => {
        const p = montarPromptHabilidades('Aura "Azul"', '   corpo do texto   ');
        expect(p).toContain('o poder "Aura \'Azul\'"');
        expect(p.endsWith('corpo do texto')).toBe(true);
    });
    it('tolera nome e texto ausentes', () => {
        expect(montarPromptHabilidades(null, null)).toContain('o poder "Poder"');
    });
    it('a propria instrucao colada como resposta e recusada', () => {
        const r = lerRespostaDaIA(montarPromptHabilidades('Aura', 'x'));
        expect(r.ok).toBe(false);
        expect(r.erro).toMatch(/instrução/);
    });
});

describe('prepararHabilidadeImportada - caminho feliz', () => {
    it('habilidade completa', () => {
        const r = preparar({
            tipoAcao: 'Ação Bônus', usosMax: 2, usosPor: 'Cena', recargaTurnos: 3, custo: { modo: 'percentual', valor: 10, energia: 'Chakra' },
            dados: 'd4', dano: { valor: '4d10+20', tiposDano: ['Mágico', 'cortante'], verdadeiro: true },
            estados: [{ id: 'Vulnerável', stacks: 2, duracao: 3, teste: { atributo: 'Constituição', cd: 15 } }, 'LENTO'],
            cura: { fixo: 30 }, escudo: { valor: 50 }, buffs: [{ atributo: 'forca', valor: 5 }], duracaoBuffs: 2, alvo: 'varios', maxAlvos: 4,
        });
        expect(r.perdas).toEqual([]);
        expect(r.avisos).toEqual([]);
        expect(r.habilidade).toMatchObject({
            tipo: 'bonus', usosMax: 2, usosPor: 'cena', recargaTurnos: 3, custo: { modo: 'percMax', valor: 10, energia: 'chakra' }, dados: '1d4',
            dano: { valor: '4d10+20', verdadeiro: true },
            estados: [{ id: 'vulneravel', stacks: 2, duracao: 3, teste: { atributo: 'constituicao', cd: 15 } }, { id: 'lento', stacks: 1 }],
            alvo: 'varios', maxAlvos: 4,
        });
        expect([...r.habilidade.dano.tiposDano].sort()).toEqual(['cortante', 'magico']);
        expect(r.habilidade.suporte).toMatchObject({ duracaoModo: 'turnos', duracao: 2, buffs: [{ atributo: 'forca', propriedade: 'base', valor: 5 }] });
        expect(r.habilidade.descricao).toBe('texto original');
    });
    it.each([['energiaesp', 'energiaEsp'], ['SABEDORIA', 'sabedoria'], ['Força', 'forca'], ['Inteligência', 'inteligencia']])('atributo de teste %s', (entrada, saida) => {
        const r = preparar({ estados: [{ id: 'lento', teste: { atributo: entrada, cd: 10 } }] });
        expect(r.habilidade.estados[0].teste.atributo).toBe(saida);
        expect(r.perdas).toEqual([]);
    });
    it('aceita aplicaEstados como apelido e estado solto fora de lista', () => {
        expect(preparar({ aplicaEstados: [{ id: 'Queimado' }] }).habilidade.estados).toEqual([{ id: 'queimado', stacks: 1 }]);
        expect(preparar({ estados: 'sangrando' }).habilidade.estados[0].id).toBe('sangrando');
    });
    it('genjutsu: sentidos com acento; sem rank avisa', () => {
        const r = preparar({ genjutsu: { sentidos: ['Visão', 'Audição'] } });
        expect(r.habilidade.genjutsu).toEqual({ rank: 1, sentidos: ['visao', 'audicao'] });
        expect(r.avisos.join()).toMatch(/Rank 1/);
    });
    it('tipo desconhecido vira Acao com aviso', () => {
        const r = preparar({ tipoAcao: 'ritual' });
        expect(r.habilidade.tipo).toBe('acao');
        expect(r.avisos.join()).toContain('ritual');
    });
});

describe('prepararHabilidadeImportada - o que nao cabe vai para a descricao', () => {
    it.each([
        ['custo com energia inexistente', { custo: { modo: 'fixo', valor: 5, energia: 'stamina' } }, 'Custo:'],
        ['custo % acima de 100', { custo: { modo: 'percMax', valor: 300, energia: 'mana' } }, 'Custo:'],
        ['buff inexistente', { buffs: [{ atributo: 'sorte', valor: 3 }] }, 'sorte'],
        ['buff de imunidade (precisa de escopo)', { buffs: [{ atributo: 'imune_estado', valor: 1 }] }, 'imune_estado'],
        ['buff sem valor numerico', { buffs: [{ atributo: 'forca', valor: 'muito' }] }, 'muito'],
        ['estado inexistente', { estados: [{ id: 'sonolento' }] }, 'sonolento'],
        ['teste desconhecido', { estados: [{ id: 'lento', teste: { atributo: 'sorte', cd: 10 } }] }, 'Teste de resistência'],
        ['teste sem CD', { estados: [{ id: 'lento', teste: { atributo: 'forca' } }] }, 'Teste de resistência'],
        ['tipo de dano', { dano: { valor: '2d6', tiposDano: ['sonico'] } }, 'sonico'],
        ['dano nao numerico', { dano: { valor: 'metade da vida' } }, 'metade da vida'],
        ['dado invalido', { dados: 'um dado de seis' }, 'um dado de seis'],
        ['usos invalidos', { usosMax: 'varias' }, 'varias'],
        ['recarga invalida', { recargaTurnos: 'um dia' }, 'um dia'],
        ['dano em passiva', { tipoAcao: 'passiva', dano: { valor: '9d9' } }, '9d9'],
        ['estado em passiva', { tipoAcao: 'passiva', estados: ['lento'] }, 'lento'],
        ['cura em passiva', { tipoAcao: 'passiva', cura: { fixo: 77 } }, '77'],
        ['naoAplicado da IA', { naoAplicado: ['teleporta o alvo'] }, 'teleporta o alvo'],
    ])('%s', (_n, extra, trecho) => {
        const r = preparar(extra);
        expect(r.habilidade.descricao).toContain('Não aplicado automaticamente:');
        expect(r.habilidade.descricao).toContain(trecho);
        expect(r.habilidade.descricao.startsWith('texto original')).toBe(true);
    });
    it('efeitoMesa longo fica inteiro na descricao', () => {
        const r = preparar({ efeitoMesa: `${'a'.repeat(350)}FIM` });
        expect(r.habilidade.efeitoMesa).toHaveLength(300);
        expect(r.habilidade.descricao).toContain('FIM');
    });
    it('descricao enorme cede espaco para as notas', () => {
        const r = preparar({ descricao: 'd'.repeat(5000), estados: ['sonolento'] });
        expect(r.habilidade.descricao.length).toBeLessThanOrEqual(LIMITE_DESCRICAO_HABILIDADE);
        expect(r.habilidade.descricao).toContain('sonolento');
    });
});

// "Nada do que a IA devolveu some calado": cada caso traz um dado que o sistema nao aplica (ou aplica so em parte).
describe('prepararHabilidadeImportada - nada some calado (formatos fora do combinado)', () => {
    const registrado = (extra, trecho) => {
        const r = preparar(extra);
        expect(`${r.habilidade.descricao} ${r.avisos.join(' ')}`).toContain(trecho);
    };
    it('custo como texto', () => registrado({ custo: '50 de mana' }, '50 de mana'));
    it('custo como numero', () => registrado({ custo: 57 }, '57'));
    it('custo com valor por extenso', () => registrado({ custo: { modo: 'fixo', valor: 'metade', energia: 'mana' } }, 'metade'));
    it('custo como lista (formato com varios custos)', () => {
        const r = preparar({ custo: [{ modo: 'fixo', valor: 57, energia: 'mana' }, { modo: 'fixo', valor: 9, energia: 'aura' }] });
        expect(!!r.habilidade.custo || r.habilidade.descricao.includes('57')).toBe(true);
    });
    it('cura como texto', () => registrado({ cura: '50 de vida' }, '50 de vida'));
    it('escudo como numero', () => registrado({ escudo: 275 }, '275'));
    it('cura percentual com virgula decimal', () => {
        const r = preparar({ cura: { percVida: '0,5' } });
        expect(r.habilidade.suporte?.cura?.percVida === 0.5 || r.habilidade.descricao.includes('0,5')).toBe(true);
    });
    it('nono estado em diante', () => registrado({ estados: ['sangrando', 'queimado', 'exausto', 'envenenado', 'criogenia', 'lento', 'imobilizado', 'incapacitado', 'vulneravel'] }, 'vulneravel'));
    it('decimo terceiro bonus em diante', () => registrado({ buffs: Array.from({ length: 13 }, (_, i) => ({ atributo: 'forca', valor: 101 + i })) }, '113'));
    it('duracao de estado nao entendida (o estado viraria permanente)', () => registrado({ estados: [{ id: 'lento', duracao: 'ate o amanhecer' }] }, 'amanhecer'));
});

describe('temDadoDeUso e campos zerados', () => {
    it('campos zerados nao contam como dado de uso nem geram perdas', () => {
        const r = preparar(zerada());
        expect(r.perdas).toEqual([]);
        expect(temDadoDeUso(r.habilidade)).toBe(false);
    });
    it('genjutsu preenchido com zeros nao vira ilusao', () => {
        expect(preparar({ genjutsu: { rank: 0, sentidos: [] } }).habilidade.genjutsu).toBeUndefined();
    });
    it('dados "0" nao vira nota de perda', () => {
        expect(preparar({ dados: '0' }).perdas).toEqual([]);
    });
    it.each([[{ usosMax: 1 }], [{ dados: '1d4' }], [{ efeitoMesa: 'x' }], [{ estados: ['lento'] }], [{ dano: 300 }]])('%o conta', (extra) => {
        expect(temDadoDeUso(preparar(extra).habilidade)).toBe(true);
    });
    it('nulo', () => expect(temDadoDeUso(null)).toBe(false));
});

describe('entradas invalidas, previa e limite', () => {
    it.each([[null], [undefined], ['texto'], [[]], [{}], [{ nome: '   ' }]])('%o nao vira habilidade', (bruto) => {
        expect(prepararHabilidadeImportada(bruto).habilidade).toBeNull();
    });
    it('repetidas (acento, caixa, dentro da resposta) vem desmarcadas e com ids unicos', () => {
        const poder = { habilidades: [{ id: 'a', nome: 'Visão Prisma' }] };
        const previa = prepararPreviaHabilidades([{ nome: 'visao prisma' }, { nome: 'Salto' }, { nome: 'SALTO' }, { nome: '' }], poder);
        expect(previa.map(i => [i.repetida, i.marcado])).toEqual([[true, false], [false, true], [true, false]]);
        expect(new Set(previa.map(i => i.habilidade.id)).size).toBe(3);
    });
    it('itens ausentes e poder sem habilidades', () => {
        expect(prepararPreviaHabilidades(null, null)).toEqual([]);
        expect(vagasDeHabilidade(null)).toBe(LIMITE_HABILIDADES);
        expect(vagasDeHabilidade({ habilidades: Array.from({ length: 35 }, (_, i) => ({ id: `${i}`, nome: 'n' })) })).toBe(0);
    });
    it('selos mostram usos cheios', () => {
        expect(selosDaPrevia(preparar({ usosMax: 3 }).habilidade).join(' ')).toContain('3/3 usos');
    });
});
