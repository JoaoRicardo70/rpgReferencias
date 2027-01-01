import { describe, it, expect } from 'vitest';
import { entenderLocal, acharNoCompendio } from './sextaLocal.js';
import { responderLocal } from './sextaLocalRespostas.js';
import { overridesDoCompendio, CLASSES_REGULARES_BASE, CLASSES_EXTRA_BASE, REGRAS_BASE } from './compendioBase.js';

const ficha = { poderes: [{ id: 1, nome: 'Fênix Verde', custoPercentual: 20, dadosQtd: 3, dadosFaces: 10 }], ataquesElementais: [], inventario: [] };
const nomes = ['Ana', 'Bruno', 'Carla'];
const e = (t, extra = {}) => entenderLocal(t, { ficha, nomes, ...extra });
const vida = { id: 'vital', args: { vital: 'vida', alvo: '' } };
const vidaBruno = { id: 'vital', args: { vital: 'vida', alvo: 'Bruno' } };

describe('continuação da consulta anterior', () => {
    it.each([
        ['e a mana?', vida, { id: 'vital', args: { vital: 'mana', alvo: '' } }],
        ['e a mana?', vidaBruno, { id: 'vital', args: { vital: 'mana', alvo: 'Bruno' } }],
        ['e a aura dele?', vidaBruno, { id: 'vital', args: { vital: 'aura', alvo: 'Bruno' } }],
        ['e a minha mana?', vidaBruno, { id: 'vital', args: { vital: 'mana', alvo: '' } }],
        ['e a mana da Carla?', vidaBruno, { id: 'vital', args: { vital: 'mana', alvo: 'Carla' } }],
        ['e do Bruno?', vida, vidaBruno],
        ['e o Bruno?', { id: 'resumo', args: { alvo: '' } }, { id: 'resumo', args: { alvo: 'Bruno' } }],
        ['e o meu?', { id: 'poder', args: { alvo: 'Bruno' } }, { id: 'poder', args: { alvo: '' } }],
        ['e da Carla?', { id: 'poder', args: { alvo: '' } }, { id: 'poder', args: { alvo: 'Carla' } }],
        ['e a Carla?', { id: 'distancia', args: { de: 'Ana', ate: 'Bruno' } }, { id: 'distancia', args: { de: 'Ana', ate: 'Carla' } }],
        ['e até a Carla?'.replace('até ', ''), { id: 'distancia', args: { ate: 'Bruno' } }, { id: 'distancia', args: { ate: 'Carla' } }],
    ])('%s depois de %j', (t, anterior, esperado) => {
        expect(e(t, { anterior })).toEqual(esperado);
    });
    it('sem anterior, null', () => {
        ['e a mana?', 'e do Bruno?', 'e a aura dele?'].forEach(t => expect(e(t)).toBeNull());
        expect(e('e a mana?', { anterior: { id: 'vez', args: {} } })).toBeNull();
    });
    it.each(['e se a gente atacar pela retaguarda?', 'e o que você acha disso', 'e então ele sacou a espada', 'e depois disso o reino caiu', 'e a história continua', 'e o Zé Ninguém?', 'e agora?', 'e vamos nessa'])('frase comum "%s" → null', (t) => {
        [vida, vidaBruno, { id: 'resumo', args: { alvo: '' } }, { id: 'distancia', args: { ate: 'Bruno' } }].forEach(anterior => expect(e(t, { anterior })).toBeNull());
    });
});

describe('quanto custa X', () => {
    it.each(['quanto custa a Fênix Verde?', 'quanto custa usar Fênix Verde', 'qual o custo da Fênix Verde?', 'qual o dano da fenix verde?'])('%s', (t) => {
        expect(e(t)).toEqual({ id: 'item', args: { item: 'Fênix Verde' } });
    });
    it('o que não é da ficha vai para a IA', () => {
        expect(e('quanto custa um pão?')).toBeNull();
        expect(e('quanto custa a Fênix Verde?', { ficha: null })).toBeNull();
    });
});

describe('Compêndio', () => {
    const mesa = overridesDoCompendio({ Bruno: { compendioOverrides: {
        classes: { saber: { desc: 'Saber da mesa' }, lancer: { deletado: true }, bardo: { id: 'bardo', nome: 'Bardo', desc: 'Canta.', efeito: 'Cura cantando.' } },
        regras: { limites: { titulo: 'Teto da Casa', desc: 'Máximo 200.' } },
    } } }, null);
    const responder = async (texto) => {
        const personagens = { Bruno: { compendioOverrides: mesa } };
        const plano = e(texto, { compendio: mesa });
        return { plano, r: plano && await responderLocal(plano, { estado: { personagens }, executar: async () => ({}) }) };
    };
    it('toda classe e regra base é achada pelo nome', () => {
        [...CLASSES_REGULARES_BASE, ...CLASSES_EXTRA_BASE].filter(c => c.nome !== '?').forEach(c => expect(acharNoCompendio(c.nome)?.item.id).toBe(c.id));
        REGRAS_BASE.forEach(r => expect(acharNoCompendio(r.titulo)?.item.id).toBe(r.id));
    });
    it('"o que faz a classe Archer?"', async () => {
        const { plano, r } = await responder('o que faz a classe Archer?');
        expect(plano).toEqual({ id: 'compendio', args: { secao: 'classes', nome: 'Archer' } });
        expect(r.texto).toContain('Archer');
        expect(r.texto).toContain('Ação Independente');
    });
    it('classe editada e classe nova pela mesa', async () => {
        expect((await responder('o que é Saber?')).r.texto).toContain('Saber da mesa');
        const { r } = await responder('o que faz o Bardo?');
        expect(r.texto).toContain('Canta.');
        expect(r.texto).toContain('Cura cantando.');
    });
    it('classe apagada pela mesa não é achada', () => {
        expect(acharNoCompendio('Lancer', mesa)).toBeNull();
    });
    it('regra renomeada pela mesa', async () => {
        expect((await responder('como funciona a regra de Teto da Casa?')).r.texto).toContain('Máximo 200.');
        expect(acharNoCompendio('Limites Físicos', mesa)).toBeNull();
    });
    it.each(['', '?', 'classe', null])('nome vazio %j', (t) => expect(acharNoCompendio(t)).toBeNull());
});

describe('o que você não entendeu?', () => {
    it.each(['o que você não entendeu?', 'Sexta, o que vc não entendeu', 'o que você não soube responder?', 'frases que você não entendeu'])('%s', (t) => {
        expect(e(t)).toEqual({ id: 'naoEntendi', args: {} });
    });
    const responder = (naoEntendi) => responderLocal({ id: 'naoEntendi', args: {} }, { estado: { naoEntendi }, executar: async () => ({}) });
    it('lista as frases (só textos, no máximo 30)', async () => {
        const r = await responder([null, 5, ...Array.from({ length: 40 }, (_, i) => `frase ${i}`)]);
        expect(r.texto.match(/^- /gm)).toHaveLength(30);
        expect(r.texto).toContain('- frase 39');
    });
    it('vazia', async () => {
        expect((await responder(undefined)).texto).toContain('entendi tudo');
    });
});
