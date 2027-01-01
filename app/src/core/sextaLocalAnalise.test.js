import { describe, it, expect } from 'vitest';
import { entenderLocal } from './sextaLocal.js';
import { responderLocal } from './sextaLocalRespostas.js';

const ficha = {
    forca: { base: 50 }, poderes: [{ id: 1, nome: 'Corte Lunar', categoria: 'poder', dadosQtd: 8, dadosFaces: 10, custoPercentual: 10, alcance: 1, efeitos: [] }, { id: 9, nome: 'Terra e Mar', categoria: 'poder', dadosQtd: 3, dadosFaces: 10, custoPercentual: 5, alcance: 20, efeitos: [] }],
    ataquesElementais: [{ id: 2, nome: 'Bola Ardente', elemento: 'Fogo', dadosExtraQtd: 4, dadosExtraFaces: 10, custoValor: 8, alcanceQuad: 6 }, { id: 5, nome: 'Sopro', elemento: 'Luz', suporte: { cura: { percVida: 10 }, custoPercentual: 5, energia: 'mana' } }],
    inventario: [], combos: [], followUps: [], dominios: { Fogo: { nivel: 7 }, Gelo: { nivel: 0 } }, seresSelados: [{ nome: 'Igneel', descricao: 'Dragão' }], condicoes: [],
};
const ler = (t, semIA = true) => entenderLocal(t, { ficha, nomes: ['Natsu', 'Bruno'], semIA });
const executor = ({ vida = 80, casas = 5, vez = 'Natsu', fadiga = 0, mana = 100 } = {}) => async (n) => ({
    consultar_ficha: { nome: 'Natsu', fadigaPorcentagem: fadiga, vitais: { vida: { porcentagem: vida }, mana: { porcentagem: mana } } },
    estado_combate: { emCombate: true, vezDe: vez, proximo: 'X' }, posicoes_no_mapa: { personagens: [{ nome: 'Natsu', voce: true }, { nome: 'Bruno', distancia: { casas, metros: casas * 1.5 } }] },
}[n] || { erro: '' });
const falar = async (t, mesa) => (await responderLocal(ler(t), { estado: { meuNome: 'Natsu', minhaFicha: ficha, personagens: {} }, executar: executor(mesa), semIA: true, tom: 'criador', sorteio: 0.1 })).texto;

describe('análises sem a IA', () => {
    it.each([['qual minha técnica mais forte?', 'ranking'], ['quais meus domínios', 'dominios'], ['meus pactos', 'pactos'], ['quanto de força eu tenho', 'atributos']])('%s: na hora, com ou sem IA', (t, id) => { expect(ler(t).id).toBe(id); expect(ler(t, false).id).toBe(id); });
    it.each(['compara a Bola Ardente com o Corte Lunar', 'avalia a Bola Ardente', 'me dá uma dica', 'qual minha melhor técnica'])('%s: com a IA ligada é dela', (t) => { expect(ler(t)).not.toBeNull(); expect(ler(t, false)).toBeNull(); });
    it('nome com " e " no meio', () => expect(ler('compara Terra e Mar e Corte Lunar').args).toEqual({ a: 'Terra e Mar', b: 'Corte Lunar' }));
    it.each(['pizza ou sushi?', 'avalia a situação do dragão', 'abre meus pactos'])('%s não é análise', (t) => expect(['comparar', 'avaliar', 'pactos']).not.toContain(ler(t)?.id));
    it('mais forte, mais barato e comparar', async () => {
        expect(await falar('qual meu golpe mais forte')).toMatch(/1\. \*\*Corte Lunar/);
        expect(await falar('qual meu golpe mais barato')).toMatch(/1\. \*\*Terra e Mar/);
        expect(await falar('compara a Bola Ardente com o Corte Lunar')).toContain('Mais dano: **Corte Lunar**');
    });
    it('avaliar diz o teto do elemento', async () => expect(await falar('avalia a Bola Ardente')).toContain('40 dos 50'));
    it('dica: alcance, cura, vez e energia', async () => {
        expect(await falar('me dá uma dica')).toContain('**Bola Ardente**');
        expect(await falar('me dá uma dica', { casas: 1 })).toContain('**Corte Lunar**');
        expect(await falar('me dá uma dica', { casas: 30 })).toMatch(/ande 10 casas e use \*\*Terra e Mar/);
        expect(await falar('me dá uma dica', { vida: 20 })).toContain('cure primeiro com **Sopro**');
        expect(await falar('me dá uma dica', { vez: 'Bruno' })).toContain('Ainda é a vez de Bruno');
        expect(await falar('me dá uma dica', { mana: 2 })).toContain('Falta energia');
    });
    it('atributos, Domínios e Pactos', async () => {
        expect(await falar('quanto de força eu tenho')).toContain('**50**');
        expect(await falar('quais meus domínios')).toBe('🌐 Seus Domínios:\n- Fogo: nível **7**');
        expect(await falar('meus pactos')).toContain('**Igneel**: Dragão');
    });
});
