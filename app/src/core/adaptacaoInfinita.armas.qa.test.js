import { describe, it, expect } from 'vitest';
import {
    TABELA_ADAPTACAO_INFINITA, chaveDoGolpe, linhaDaChave, resistenciaInfinita, rotuloDaChave, contarGolpesInfinitos,
    resumoDaAdaptacaoInfinita, contarEstadosEQueda,
} from './adaptacaoInfinita';
import { golpesRecebidos, registrarGolpesRecebidos, fichaSemContarOGolpe } from './adaptacaoTipo';
import { getPassosReducaoDano, aplicarReducoesSequenciais } from './reducaoDano';
import { reduzirDanoNoAlvo } from './alvoCombate';

// QA - Adaptação Infinita: "armas avançadas" (linha dos básicos verdadeiros: 3 golpes Resistente 50%, 4 Imune) e as raridades acima dela.

const regras = (...ids) => Object.fromEntries(ids.map(id => [id, true]));
const fichaCom = (ids = [], combate = {}, extra = {}) => ({ iniciativa: 5, vida: { base: 1000, atual: 1000 }, poderes: [], combate: { adaptacaoRegras: regras(...ids), ...combate }, ...extra });
const tipos = (dados = {}) => ({ adaptacaoTipos: { marco: 'k0001', ...dados } });
const comAvancadas = (n, ids = ['resistencia']) => fichaCom(ids, tipos({ niveis: { 'armas_avancadas:avancada': n } }));
let n = 0;
const dano = (extra = {}) => { n += 1; return { tipo: 'dano', _chave: `k${String(1000 + n)}`, ts: 5000 + n, nome: 'Vilao', alvoNome: 'Heroi', ...extra }; };
const temInfinita = (passos) => passos.some(p => String(p.nome).includes('Infinita'));

describe('tabela: armas avançadas na linha dos básicos verdadeiros', () => {
    it('linha basicos_verdadeiros tem os dois niveis e 3/4', () => {
        const linha = TABELA_ADAPTACAO_INFINITA.find(l => l.id === 'basicos_verdadeiros');
        expect(linha.niveis).toEqual(['basicos_verdadeiros', 'armas_avancadas']);
        expect([linha.resiste, linha.imune]).toEqual([3, 4]);
        expect(linha.rotulo).toMatch(/armas avançadas/i);
    });
    it('linhaDaChave: armas_avancadas -> basicos_verdadeiros; armas acima -> sem linha', () => {
        expect(linhaDaChave('armas_avancadas:avancada').id).toBe('basicos_verdadeiros');
        ['lendari', 'espiritual', 'fantasma', 'mitic', 'divin', 'singular'].forEach(p => expect(linhaDaChave(`outro:arma_${p}`)).toBeNull());
    });
    it('nenhum nivel aparece em duas linhas', () => {
        const todos = TABELA_ADAPTACAO_INFINITA.flatMap(l => l.niveis);
        expect(new Set(todos).size).toBe(todos.length);
    });
});

describe('chaveDoGolpe com raridade da arma', () => {
    it('sem elemento + Avançada (qualquer acento/caixa/espaço) -> armas_avancadas:avancada', () => {
        ['avançada', 'Avançada', 'AVANÇADA', 'avancada', 'Avancada', '  avançada  ', 'avanc\u0327ada'].forEach((r) => {
            expect(chaveDoGolpe('', r)).toBe('armas_avancadas:avancada');
        });
    });
    it('Físico, Cinético, Neutro, null e undefined contam como sem elemento', () => {
        ['Físico', 'fisico', 'FÍSICO', 'Cinético', 'cinetico', 'Neutro', null, undefined, ''].forEach((el) => {
            expect(chaveDoGolpe(el, 'avançada')).toBe('armas_avancadas:avancada');
        });
    });
    it('raridades acima de Avançada -> outro:arma_<prefixo>', () => {
        const casos = {
            lendaria: 'lendari', 'Lendária': 'lendari', 'lendaria (Longuinus)': 'lendari', 'Lendário': 'lendari', lendario: 'lendari',
            espiritual: 'espiritual', 'Espiritual': 'espiritual',
            'fantasma nobre': 'fantasma', 'Fantasma Nobre': 'fantasma',
            mitico: 'mitic', 'Mítico': 'mitic', 'Mítica': 'mitic',
            divino: 'divin', 'Divina': 'divin',
            singular: 'singular', 'Singularidade': 'singular',
        };
        Object.entries(casos).forEach(([r, p]) => expect(chaveDoGolpe('', r)).toBe(`outro:arma_${p}`));
        expect(chaveDoGolpe('Físico', 'Lendária')).toBe('outro:arma_lendari');
    });
    it('raridades comuns, vazias ou desconhecidas -> fisico:fisico', () => {
        ['comum', 'rara', 'incomum', 'raro', 'epico', 'Épico', '', null, undefined, 'xyz', 'avançadas', 'avancado'].forEach((r) => {
            expect(chaveDoGolpe('', r)).toBe('fisico:fisico');
        });
        expect(chaveDoGolpe('')).toBe('fisico:fisico');
        expect(chaveDoGolpe(null)).toBe('fisico:fisico');
    });
    it('raridade de tipo estranho não quebra (vira fisico)', () => {
        [123, {}, [], true, 0].forEach((r) => expect(chaveDoGolpe('', r)).toBe('fisico:fisico'));
    });
    it('com elemento, o elemento decide (raridade ignorada)', () => {
        expect(chaveDoGolpe('Fogo', 'avançada')).toBe(chaveDoGolpe('Fogo'));
        expect(chaveDoGolpe('Fogo', 'avançada')).toBe('basicos:fogo');
        expect(chaveDoGolpe('Fogo Verdadeiro', 'avançada')).toBe('basicos_verdadeiros:fogo');
        expect(chaveDoGolpe('Escuridão', 'lendaria')).toBe('primordiais:trevas');
        expect(chaveDoGolpe('Raio', 'espiritual')).toBe(chaveDoGolpe('Raio'));
    });
});

describe('rotuloDaChave das armas', () => {
    it('rótulos de armas avançadas e acima', () => {
        expect(rotuloDaChave('armas_avancadas:avancada')).toBe('Armas avançadas');
        expect(rotuloDaChave('outro:arma_lendari')).toBe('Arma Lendária');
        expect(rotuloDaChave('outro:arma_espiritual')).toBe('Arma Espiritual');
        expect(rotuloDaChave('outro:arma_fantasma')).toBe('Arma Fantasma Nobre');
        expect(rotuloDaChave('outro:arma_mitic')).toBe('Arma Mítica');
        expect(rotuloDaChave('outro:arma_divin')).toBe('Arma Divina');
        expect(rotuloDaChave('outro:arma_singular')).toBe('Arma Singular');
    });
    it('arma_ desconhecida não fica com "undefined"', () => {
        expect(rotuloDaChave('outro:arma_xyz')).toBe('Arma');
        expect(rotuloDaChave('outro:arma_')).toBe('Arma');
    });
    it('rotulo de todas as chaves que chaveDoGolpe produz para armas é não vazio e sem "undefined"', () => {
        ['avançada', 'lendaria', 'espiritual', 'fantasma nobre', 'mitico', 'divino', 'singular', 'comum'].forEach((r) => {
            const rot = rotuloDaChave(chaveDoGolpe('', r));
            expect(rot).toBeTruthy();
            expect(rot).not.toContain('undefined');
        });
    });
});

describe('resistenciaInfinita com armaRaridade', () => {
    it('armas avançadas: 2 nada, 3 Resistente 50%, 4+ Imune 100%', () => {
        expect(resistenciaInfinita(comAvancadas(1), '', 'avançada')).toBeNull();
        expect(resistenciaInfinita(comAvancadas(2), '', 'avançada')).toBeNull();
        expect(resistenciaInfinita(comAvancadas(3), '', 'avançada')).toMatchObject({ percentual: 50, chave: 'armas_avancadas:avancada' });
        expect(resistenciaInfinita(comAvancadas(4), '', 'Avançada')).toMatchObject({ percentual: 100, chave: 'armas_avancadas:avancada' });
        expect(resistenciaInfinita(comAvancadas(99), null, 'AVANCADA')).toMatchObject({ percentual: 100 });
    });
    it('a contagem de armas avançadas NÃO protege golpe físico comum, e vice-versa', () => {
        expect(resistenciaInfinita(comAvancadas(4), '', 'comum')).toBeNull();
        expect(resistenciaInfinita(comAvancadas(4), '', '')).toBeNull();
        expect(resistenciaInfinita(comAvancadas(4), '')).toBeNull();
        const fis = fichaCom(['resistencia'], tipos({ niveis: { 'fisico:fisico': 4 } }));
        expect(resistenciaInfinita(fis, '', 'avançada')).toBeNull();
        expect(resistenciaInfinita(fis, '', 'rara')).toMatchObject({ percentual: 100 });
    });
    it('golpe com elemento e arma avançada usa a contagem do elemento', () => {
        const f = fichaCom(['resistencia'], tipos({ niveis: { 'armas_avancadas:avancada': 4, 'basicos:fogo': 0 } }));
        expect(resistenciaInfinita(f, 'Fogo', 'avançada')).toBeNull();
        const g = fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 2 } }));
        expect(resistenciaInfinita(g, 'Fogo', 'avançada')).toMatchObject({ percentual: 50, chave: 'basicos:fogo' });
    });
    it('armas acima de Avançada: sem resistência por contagem, por mais golpes que sejam', () => {
        const f = fichaCom(['resistencia'], tipos({ niveis: { 'outro:arma_lendari': 50, 'outro:arma_espiritual': 50 } }));
        expect(resistenciaInfinita(f, '', 'lendaria')).toBeNull();
        expect(resistenciaInfinita(f, '', 'espiritual')).toBeNull();
    });
    it('queda: imune a arma Lendária já usada (e só a ela)', () => {
        const f = fichaCom(['queda'], tipos({ imunes: { 'outro:arma_lendari': true } }));
        expect(resistenciaInfinita(f, '', 'Lendária')).toMatchObject({ percentual: 100, chave: 'outro:arma_lendari' });
        expect(resistenciaInfinita(f, '', 'espiritual')).toBeNull();
        expect(resistenciaInfinita(f, '', 'comum')).toBeNull();
    });
    it('queda: imune a armas avançadas já usadas', () => {
        const f = fichaCom(['queda'], tipos({ imunes: { 'armas_avancadas:avancada': true } }));
        expect(resistenciaInfinita(f, '', 'avançada')).toMatchObject({ percentual: 100 });
    });
    it('sem regra resistencia: contagem não vale', () => {
        expect(resistenciaInfinita(comAvancadas(4, ['acerto']), '', 'avançada')).toBeNull();
        expect(resistenciaInfinita(comAvancadas(4, []), '', 'avançada')).toBeNull();
    });
});

describe('contarGolpesInfinitos com armaRaridade', () => {
    it('conta por raridade, com elemento decidindo', () => {
        const f = fichaCom(['resistencia'], tipos());
        expect(contarGolpesInfinitos(f, [
            { elemento: '', armaRaridade: 'avançada' }, { elemento: 'Físico', armaRaridade: 'Avançada' }, { elemento: null, armaRaridade: 'avancada' },
            { elemento: '', armaRaridade: 'comum' }, { elemento: '' }, { elemento: '', armaRaridade: 'lendaria' },
            { elemento: 'Fogo', armaRaridade: 'avançada' },
        ])).toBe(true);
        expect(f.combate.adaptacaoTipos.niveis).toEqual({
            'armas_avancadas:avancada': 3, 'fisico:fisico': 2, 'outro:arma_lendari': 1, 'basicos:fogo': 1,
        });
        expect(f.combate.adaptacaoTipos.total).toBe(7);
    });
    it('golpe nulo na lista não quebra (vira físico)', () => {
        const f = fichaCom(['resistencia'], tipos());
        expect(() => contarGolpesInfinitos(f, [null, undefined])).not.toThrow();
        expect(f.combate.adaptacaoTipos.niveis).toEqual({ 'fisico:fisico': 2 });
    });
    it('3 golpes contados -> o 4º golpe de arma avançada já é reduzido 50%; com o 4º contado, Imune', () => {
        const f = fichaCom(['resistencia'], tipos());
        contarGolpesInfinitos(f, [1, 2, 3].map(() => ({ elemento: '', armaRaridade: 'avançada' })));
        expect(resistenciaInfinita(f, '', 'avançada').percentual).toBe(50);
        contarGolpesInfinitos(f, [{ elemento: '', armaRaridade: 'avançada' }]);
        expect(resistenciaInfinita(f, '', 'avançada').percentual).toBe(100);
    });
});

describe('resumoDaAdaptacaoInfinita com armas', () => {
    it('armas avançadas: rótulo, estado, faltam e linha', () => {
        const r = (k) => resumoDaAdaptacaoInfinita(comAvancadas(k)).elementos[0];
        expect(r(2)).toMatchObject({ rotulo: 'Armas avançadas', estado: 'contando', faltam: 1 });
        expect(r(2).linha.id).toBe('basicos_verdadeiros');
        expect(r(3)).toMatchObject({ estado: 'resistente', faltam: 1 });
        expect(r(4)).toMatchObject({ estado: 'imune', faltam: null });
    });
    it('arma Lendária: contando sem meta (faltam null); imune pela queda', () => {
        const f = fichaCom(['resistencia', 'queda'], tipos({ niveis: { 'outro:arma_lendari': 3 } }));
        expect(resumoDaAdaptacaoInfinita(f).elementos[0]).toMatchObject({ rotulo: 'Arma Lendária', estado: 'contando', faltam: null, linha: null });
        const g = fichaCom(['queda'], tipos({ niveis: { 'outro:arma_lendari': 3 }, imunes: { 'outro:arma_lendari': true } }));
        expect(resumoDaAdaptacaoInfinita(g).elementos[0]).toMatchObject({ estado: 'imune' });
    });
});

describe('queda: cair a 0 deixa imune às armas usadas', () => {
    it('niveis de armas viram imunes', () => {
        const f = fichaCom(['queda'], tipos({ niveis: { 'armas_avancadas:avancada': 1, 'outro:arma_espiritual': 1 } }));
        contarEstadosEQueda(f, { vidaAtual: 0 });
        expect(f.combate.adaptacaoTipos.imunes).toEqual({ 'armas_avancadas:avancada': true, 'outro:arma_espiritual': true });
        expect(resistenciaInfinita(f, '', 'Espiritual').percentual).toBe(100);
        expect(resistenciaInfinita(f, '', 'avançada').percentual).toBe(100);
        expect(resistenciaInfinita(f, '', 'comum')).toBeNull();
    });
});

describe('adaptacaoTipo: golpesRecebidos / registrarGolpesRecebidos / fichaSemContarOGolpe com armaRaridade', () => {
    it('golpesRecebidos carrega armaRaridade ("" quando o Feed não tem)', () => {
        const a = dano({ armaRaridade: 'avançada' });
        const b = dano({});
        const c = dano({ armaRaridade: null });
        const g = golpesRecebidos([a, b, c], [a._chave, b._chave, c._chave], 'Heroi');
        expect(g.map(x => x.armaRaridade)).toEqual(['avançada', '', '']);
    });
    it('registrar: niveis por raridade e ultimo.nivel = armas_avancadas', () => {
        const f = fichaCom(['resistencia'], tipos());
        const a = dano({ armaRaridade: 'lendaria' });
        const b = dano({ armaRaridade: 'avançada' });
        expect(registrarGolpesRecebidos(f, golpesRecebidos([a, b], [a._chave, b._chave], 'Heroi'))).toBe(true);
        const d = f.combate.adaptacaoTipos;
        expect(d.niveis).toEqual({ 'outro:arma_lendari': 1, 'armas_avancadas:avancada': 1 });
        expect(d.ultimo.nivel).toBe('armas_avancadas:avancada');
        expect(d.ultimo.ts).toBe(b.ts);
        // Adaptação por tipo continua contando como Físico.
        expect(d.golpes).toEqual({ fisico: 2 });
    });
    it('feed antigo (sem armaRaridade) continua em fisico:fisico', () => {
        const f = fichaCom(['ca'], tipos());
        const a = dano({});
        registrarGolpesRecebidos(f, golpesRecebidos([a], [a._chave], 'Heroi'));
        expect(f.combate.adaptacaoTipos.niveis).toEqual({ 'fisico:fisico': 1 });
        expect(f.combate.adaptacaoTipos.ultimo.nivel).toBe('fisico:fisico');
    });
    it('golpe com elemento e arma avançada: ultimo.nivel é o do elemento', () => {
        const f = fichaCom(['resistencia'], tipos());
        const a = dano({ elemento: 'Fogo', armaRaridade: 'avançada' });
        registrarGolpesRecebidos(f, golpesRecebidos([a], [a._chave], 'Heroi'));
        expect(f.combate.adaptacaoTipos.ultimo.nivel).toBe('basicos:fogo');
        expect(f.combate.adaptacaoTipos.niveis).toEqual({ 'basicos:fogo': 1 });
    });
    it('fichaSemContarOGolpe desconta o golpe de arma avançada sendo recebido (4 contados -> vale 3 = 50%)', () => {
        const f = fichaCom(['resistencia'], tipos());
        const golpes = [1, 2, 3, 4].map(() => dano({ armaRaridade: 'avançada' }));
        registrarGolpesRecebidos(f, golpesRecebidos(golpes, golpes.map(g => g._chave), 'Heroi'));
        expect(f.combate.adaptacaoTipos.niveis['armas_avancadas:avancada']).toBe(4);
        const recebendo = golpes[3];
        const sem = fichaSemContarOGolpe(f, recebendo);
        expect(sem.combate.adaptacaoTipos.niveis['armas_avancadas:avancada']).toBe(3);
        expect(resistenciaInfinita(sem, '', 'avançada').percentual).toBe(50);
        // não muta a original
        expect(f.combate.adaptacaoTipos.niveis['armas_avancadas:avancada']).toBe(4);
        // outro golpe (ts diferente): nada descontado
        expect(fichaSemContarOGolpe(f, { ts: 1 }).combate.adaptacaoTipos.niveis['armas_avancadas:avancada']).toBe(4);
    });
});

describe('getPassosReducaoDano / reduzirDanoNoAlvo com { armaRaridade }', () => {
    it('3 golpes: passo de 50% só quando o golpe é de arma avançada', () => {
        const f = comAvancadas(3);
        const p = getPassosReducaoDano(f, null, '', '', [], { armaRaridade: 'avançada' });
        expect(p).toContainEqual(expect.objectContaining({ origem: 'adaptacao', percentual: 50 }));
        expect(aplicarReducoesSequenciais(1000, p).final).toBe(500);
        expect(temInfinita(getPassosReducaoDano(f, null, '', '', [], { armaRaridade: 'comum' }))).toBe(false);
        expect(temInfinita(getPassosReducaoDano(f, null, ''))).toBe(false);
        expect(temInfinita(getPassosReducaoDano(f, null, '', '', []))).toBe(false);
    });
    it('4 golpes: Imune (dano 0)', () => {
        const p = getPassosReducaoDano(comAvancadas(4), 'Físico', 'Físico', '', [], { armaRaridade: 'Avançada' });
        expect(aplicarReducoesSequenciais(1000, p).final).toBe(0);
    });
    it('opcoes vazias/indefinidas não quebram', () => {
        expect(() => getPassosReducaoDano(comAvancadas(4), null, '', '', [], {})).not.toThrow();
        expect(() => getPassosReducaoDano(comAvancadas(4), null, '', '', [], undefined)).not.toThrow();
    });
    it('reduzirDanoNoAlvo repassa armaRaridade', () => {
        const alvo = { isPersonagem: true, ficha: comAvancadas(3) };
        expect(reduzirDanoNoAlvo(alvo, 1000, '', { armaRaridade: 'avançada' }).final).toBe(500);
        expect(reduzirDanoNoAlvo(alvo, 1000, '', { armaRaridade: 'rara' }).final).toBe(1000);
        expect(reduzirDanoNoAlvo(alvo, 1000, '').final).toBe(1000);
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha: comAvancadas(4) }, 1000, null, { armaRaridade: 'avançada' }).final).toBe(0);
    });
    it('Dano Verdadeiro ignora mesmo com arma avançada', () => {
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha: comAvancadas(4) }, 1000, '', { armaRaridade: 'avançada', verdadeiro: true }).final).toBe(1000);
    });
});
