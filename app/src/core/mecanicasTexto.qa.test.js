import { describe, it, expect } from 'vitest';
import { lerMecanicas, juntarMecanicas, elementoDaResposta, normal } from './mecanicasTexto';

const E = (id, x = {}) => ({ id, ...x });
const B = (atributo, valor, propriedade = 'base', x = {}) => ({ atributo, propriedade, valor, ...x });

describe('lerMecanicas: frases em pt-BR', () => {
    it.each([
        ['rajada forte de gelo, alcance 8, congela por 2 turnos', { elemento: 'Gelo', forca: 'forte', funcao: 'ataque', alcance: 8, estados: [E('criogenia', { duracao: '2' })] }],
        ['golpe de fogo 4d10', { elemento: 'Fogo', dados: { qtd: 4, faces: 10 } }],
        ['fogo verdadeiro máximo', { elemento: 'Fogo Verdadeiro', forca: 'maxima' }],
        ['um soco com raio', { elemento: 'Raio', funcao: 'ataque' }],
        ['de vida', { elemento: 'Vida' }],
        ['queima por 3 turnos', { estados: [E('queimado', { duracao: '3' })], duracao: 3 }],
        ['sangrando 2 stacks', { estados: [E('sangrando', { stacks: 2 })] }],
        ['atordoa no crítico', { estados: [E('atordoado', { apenasCritico: true })] }],
        ['paralisa, teste de constituição cd 15', { funcao: 'teste', savingAttr: 'constituicao', estados: [E('paralisado', { teste: { atributo: 'constituicao', cd: 15 } })] }],
        ['um golpe de terra que derruba e prende', { elemento: 'Terra', estados: [E('caido'), E('imobilizado')] }],
        ['forte, queima o alvo e causa medo', { forca: 'forte', estados: [E('queimado'), E('amedrontado')] }],
        ['sem queimar o alvo', { tirarEstados: ['queimado'] }],
        ['tira o queimado', { tirarEstados: ['queimado'] }],
        ['sem estados', { tirarEstados: ['todos'] }],
        ['envenena sem área', { estados: [E('envenenado')], area: 0 }],
        ['acerto +5 e evasiva +3', { funcao: 'reforco', bonus: [B('acerto', 5), B('evasiva', 3)] }],
        ['+3 de acerto', { bonus: [B('acerto', 3)] }],
        ['poder x10', { bonus: [B('poder_direto', 10, 'mult')] }],
        ['+2d6 de dano extra', { bonus: [B('dano_dados', 0, 'base', { dado: '2d6' })] }],
        ['redução de dano 20%', { bonus: [B('reducao_dano', 20)] }],
        ['o alvo perde 3 de resistência', { debuffs: [{ atributo: 'resistencia', valor: 3 }], funcao: 'ataque' }],
        ['cura 15%', { funcao: 'cura', percentual: 15 }],
        ['escudo de 500', { funcao: 'escudo', valor: 500 }],
        ['escudo de 30%', { funcao: 'escudo', percentual: 30 }],
        ['custo 10% de mana', { custo: 10, energia: 'mana' }],
        ['gasta 15% de aura', { custo: 15, energia: 'aura' }],
        ['10% de chakra por turno', { custo: 10, energia: 'chakra', porTurno: true }],
        ['sem custo', { custo: 0 }],
        ['alcance 12 metros', { alcance: 8 }],
        ['alcance de 8 casas', { alcance: 8 }],
        ['corpo a corpo', { alcance: 1 }],
        ['longo alcance', { alcance: 12 }],
        ['área de 6 metros', { area: 4 }],
        ['alcance 6, área 2', { alcance: 6, area: 2 }],
        ['bola que explode', { area: 2 }],
        ['2 usos por cena', { usosMax: 2, usosPor: 'cena' }],
        ['uma vez por descanso', { usosMax: 1, usosPor: 'descanso' }],
        ['recarga 3', { recarga: 3 }],
        ['3 turnos de recarga', { recarga: 3 }],
        ['só inimigos', { alvos: 'inimigos' }],
        ['como ação bônus', { acao: 'bonus' }],
        ['sempre acerta', { indesviavel: true, imbloqueavel: true }],
        ['dano verdadeiro', { verdadeiro: true }],
        ['golpe fraco', { forca: 'leve' }],
        ['não muito forte', { forca: 'media' }],
    ])('%s', (frase, esperado) => { expect(lerMecanicas(frase)).toMatchObject(esperado); });

    it('multiplicador de dano vira Poder direto com aviso', () => {
        const r = lerMecanicas('multiplicador de dano x3');
        expect(r.bonus).toEqual([B('poder_direto', 3, 'mult')]);
        expect(r.avisos).toHaveLength(1);
    });
    it.each([
        ['empurra o alvo', 'empurrar ou puxar o alvo'], ['teleporta até ele', 'teleporte'], ['invoca um clone', 'invocar criaturas ou clones'],
        ['rouba vida', 'roubar vida ou energia'], ['ficar invisível', 'ficar invisível'], ['quebra a barreira', 'ignorar ou quebrar defesas'], ['ignora a defesa', 'ignorar ou quebrar defesas'],
    ])('sem mecânica: %s', (frase, item) => { expect(lerMecanicas(frase).semMecanica).toContain(item); });
    it('o que não está escrito não aparece', () => {
        expect(lerMecanicas('')).toEqual({});
        expect(lerMecanicas(null)).toEqual({});
        expect(lerMecanicas('técnica de energia')).toEqual({});
        expect(lerMecanicas('golpe que corta 3 vezes').usosMax).toBeUndefined();
        expect(lerMecanicas('resistência ao fogo').bonus).toBeUndefined();
        expect(lerMecanicas('mais fraco').estados).toBeUndefined();
    });
    it('texto muito longo termina rápido', () => {
        const t = Date.now();
        ['a '.repeat(100000), '1'.repeat(100000), 'sem '.repeat(3000), `multiplica ${'x '.repeat(3000)}`, 'custo '.repeat(2000)].forEach(lerMecanicas);
        expect(Date.now() - t).toBeLessThan(2000);
    });
});

describe('juntarMecanicas / elementoDaResposta / normal', () => {
    it('o último vale; estados e bônus somam e o mesmo troca', () => {
        const r = juntarMecanicas({ alcance: 2, estados: [E('queimado')], bonus: [B('ca', 1)], semMecanica: ['a'] }, null, { alcance: 5, estados: [E('lento')], bonus: [B('ca', 4), B('acerto', 2)], semMecanica: ['a', 'b'] });
        expect(r).toEqual({ alcance: 5, estados: [E('queimado'), E('lento')], bonus: [B('ca', 4), B('acerto', 2)], semMecanica: ['a', 'b'] });
    });
    it('tirarEstados remove os de antes (um ou todos)', () => {
        const base = { estados: [E('queimado'), E('lento')] };
        expect(juntarMecanicas(base, { tirarEstados: ['queimado'] })).toEqual({ estados: [E('lento')] });
        expect(juntarMecanicas(base, { tirarEstados: ['todos'] })).toEqual({});
        expect(juntarMecanicas()).toEqual({});
    });
    it.each([['fogo', 'Fogo'], ['elemento gelo', 'Gelo'], ['Raio verdadeiro.', 'Raio Verdadeiro'], ['de água', 'Água'], ['agua verdadeiro', 'Água Verdadeira'], ['xuxu', null], ['fogo e gelo', null], ['', null]])('elementoDaResposta(%s)', (t, e) => { expect(elementoDaResposta(t)).toBe(e); });
    it('normal tira acento, aspas e espaço repetido', () => { expect(normal('  “Água”   Fria ')).toBe('agua fria'); });
});
