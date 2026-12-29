// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { prepararTecnicaImportada, prepararImportacaoTecnicas, trocarElementoDaPrevia, resumirTecnicaImportada } from './importadorTecnicas';
import { normalizarMagia } from './sextaFeiraCriacao';
import { PACOTES_TECNICAS, tecnicasDoPacote } from './pacotesTecnicas.js';
import { categoriaFlexivel, categoriaFixa, energiaDaTecnica } from './energiaTecnica.js';
import natsuElementos from './pacotes/natsuElementos.json';

// QA — ⇄ Regra de energia nas entradas de Técnica: importador (IA/pacote), prévia (troca de elemento) e Sexta-Feira.

const ELEMS = ['Fogo', 'Gelo', 'Caos', 'Ki', 'Elemento Madeira', 'Elemento Veneno', 'Truques de Ciclo', 'Neutro', 'Vida'];
const op = { elementos: ELEMS, elementoPadrao: 'Neutro' };
const prep = (bruto) => prepararTecnicaImportada({ nome: 'X', danoQtd: 1, danoFaces: 6, custoPercentual: 5, ...bruto }, op).objeto;

describe('prepararTecnicaImportada — energia pela regra', () => {
    it('Fogo pedido em Chakra: flexivel + energiaEscolhida chakra', () => {
        expect(prep({ elemento: 'Fogo', energiaCombustao: 'chakra' })).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'chakra' });
    });
    it('Caos pedido em MANA (maiúsculas): flexivel + mana', () => {
        expect(prep({ elemento: 'Caos', energiaCombustao: 'MANA' })).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'mana' });
    });
    it('Gelo sem energia: flexivel, sem escolha', () => {
        const o = prep({ elemento: 'Gelo' });
        expect(o.energiaCombustao).toBe('flexivel');
        expect(o).not.toHaveProperty('energiaEscolhida');
    });
    it('Gelo pedido em Corpo: flexivel, sem escolha (Corpo não é escolha da regra)', () => {
        const o = prep({ elemento: 'Gelo', energiaCombustao: 'corpo' });
        expect(o.energiaCombustao).toBe('flexivel');
        expect(o).not.toHaveProperty('energiaEscolhida');
    });
    it('Kekkei "flexivel" → chakra; Kekkei aura fica aura', () => {
        expect(prep({ elemento: 'Elemento Madeira', energiaCombustao: 'flexivel' }).energiaCombustao).toBe('chakra');
        expect(prep({ elemento: 'Elemento Madeira' }).energiaCombustao).toBe('chakra');
        expect(prep({ elemento: 'Elemento Veneno', energiaCombustao: 'aura' }).energiaCombustao).toBe('aura');
    });
    it('Truque continua Livre; Ki e Vida ficam como pedidos', () => {
        expect(prep({ elemento: 'Truques de Ciclo', energiaCombustao: 'mana' }).energiaCombustao).toBe('livre');
        expect(prep({ elemento: 'Ki', energiaCombustao: 'aura' }).energiaCombustao).toBe('aura');
        expect(prep({ elemento: 'Vida', energiaCombustao: 'pontosVitais' }).energiaCombustao).toBe('pontosVitais');
    });
    it('o golpe da técnica importada paga a energia pedida', () => {
        expect(energiaDaTecnica({ mana: {}, aura: {}, chakra: {} }, prep({ elemento: 'Fogo', energiaCombustao: 'chakra' }))).toBe('chakra');
    });
    it('o resumo da prévia mostra a escolha, não "flexivel"', () => {
        expect(resumirTecnicaImportada(prep({ elemento: 'Fogo', energiaCombustao: 'chakra' }))).toMatch(/% chakra/);
    });
});

describe('trocarElementoDaPrevia — a regra do elemento novo decide de novo', () => {
    const item = (bruto) => prepararImportacaoTecnicas([{ nome: 'X', danoQtd: 1, danoFaces: 6, custoPercentual: 5, ...bruto }], op)[0];
    it('Ki (aura) → Fogo: flexivel com a escolha aura', () => {
        const novo = trocarElementoDaPrevia(item({ elemento: 'Ki', energiaCombustao: 'aura' }), 'Fogo');
        expect(novo.objeto).toMatchObject({ elemento: 'Fogo', energiaCombustao: 'flexivel', energiaEscolhida: 'aura' });
    });
    it('Fogo (chakra pedido) → Elemento Madeira: chakra fixo, sem energiaEscolhida', () => {
        const novo = trocarElementoDaPrevia(item({ elemento: 'Fogo', energiaCombustao: 'chakra' }), 'Elemento Madeira');
        expect(novo.objeto.energiaCombustao).toBe('chakra');
        expect(novo.objeto).not.toHaveProperty('energiaEscolhida');
    });
    it('Fogo (mana pedido) → Elemento Veneno: mana fixa (a pedida)', () => {
        const novo = trocarElementoDaPrevia(item({ elemento: 'Fogo', energiaCombustao: 'mana' }), 'Elemento Veneno');
        expect(novo.objeto.energiaCombustao).toBe('mana');
    });
    it('Fogo flexivel sem escolha → Elemento Madeira: chakra', () => {
        expect(trocarElementoDaPrevia(item({ elemento: 'Fogo' }), 'Elemento Madeira').objeto.energiaCombustao).toBe('chakra');
    });
    it('Fogo (aura) → Ki: volta a energia pedida, sem a marca de escolha', () => {
        const novo = trocarElementoDaPrevia(item({ elemento: 'Fogo', energiaCombustao: 'aura' }), 'Ki');
        expect(novo.objeto.energiaCombustao).toBe('aura');
        expect(novo.objeto).not.toHaveProperty('energiaEscolhida');
    });
    it('qualquer → Truque: livre e sem energiaEscolhida', () => {
        const novo = trocarElementoDaPrevia(item({ elemento: 'Fogo', energiaCombustao: 'chakra' }), 'Truques de Ciclo');
        expect(novo.objeto.energiaCombustao).toBe('livre');
        expect(novo.objeto).not.toHaveProperty('energiaEscolhida');
    });
    it('não muda o item original', () => {
        const it0 = item({ elemento: 'Fogo', energiaCombustao: 'chakra' });
        const snap = JSON.stringify(it0);
        trocarElementoDaPrevia(it0, 'Elemento Madeira');
        expect(JSON.stringify(it0)).toBe(snap);
    });
});

describe('normalizarMagia (Sexta-Feira) — energia pela regra', () => {
    const base = { nome: 'X', tipoMecanica: 'ataque', dadosExtraQtd: 1, dadosExtraFaces: 6 };
    it('Fogo em chakra: flexivel + energiaEscolhida chakra', () => {
        expect(normalizarMagia({ ...base, elemento: 'Fogo', energiaCombustao: 'chakra' }).objeto).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'chakra' });
    });
    it('Fogo sem energia: flexivel sem escolha', () => {
        const o = normalizarMagia({ ...base, elemento: 'Fogo' }).objeto;
        expect(o.energiaCombustao).toBe('flexivel');
        expect(o).not.toHaveProperty('energiaEscolhida');
    });
    it('Kekkei flexivel → chakra; Kekkei mana fica', () => {
        expect(normalizarMagia({ ...base, elemento: 'Elemento Madeira', energiaCombustao: 'flexivel' }).objeto.energiaCombustao).toBe('chakra');
        expect(normalizarMagia({ ...base, elemento: 'Elemento Madeira', energiaCombustao: 'mana' }).objeto.energiaCombustao).toBe('mana');
    });
    it('Ki em aura e Livre ficam como pedidos', () => {
        expect(normalizarMagia({ ...base, elemento: 'Ki', energiaCombustao: 'aura' }).objeto.energiaCombustao).toBe('aura');
        expect(normalizarMagia({ ...base, elemento: 'Fogo', energiaCombustao: 'livre' }).objeto.energiaCombustao).toBe('livre');
    });
});

describe('pacotes — técnicas de elemento são flexíveis, Kekkei fixas', () => {
    const lista = natsuElementos.ataquesElementais;
    it('natsuElementos.json: toda técnica de categoria flexível está gravada "flexivel"', () => {
        const flex = lista.filter(t => categoriaFlexivel(t.elemento));
        expect(flex.length).toBeGreaterThan(90);
        expect(flex.filter(t => t.energiaCombustao !== 'flexivel').map(t => `${t.nome} (${t.elemento}: ${t.energiaCombustao})`)).toEqual([]);
    });
    it('natsuElementos.json: nenhuma técnica fora de categoria flexível ficou "flexivel" (Astrais seguem Pts.)', () => {
        expect(lista.filter(t => !categoriaFlexivel(t.elemento) && t.energiaCombustao === 'flexivel')).toEqual([]);
    });
    it('todos os pacotes: o que a ficha recebe segue a regra (flexível = "flexivel", Kekkei = energia fixa)', () => {
        PACOTES_TECNICAS.forEach((p) => {
            tecnicasDoPacote(p).forEach((t) => {
                if (categoriaFlexivel(t.elemento)) expect(t.energiaCombustao, `${p.id}: ${t.nome}`).toBe('flexivel');
                if (categoriaFixa(t.elemento)) expect(['mana', 'aura', 'chakra'], `${p.id}: ${t.nome}`).toContain(t.energiaCombustao);
            });
        });
    });
    it('Kekkei dos pacotes paga Chakra', () => {
        const kekkei = PACOTES_TECNICAS.flatMap(p => tecnicasDoPacote(p)).filter(t => categoriaFixa(t.elemento));
        expect(kekkei.length).toBeGreaterThan(0);
        kekkei.forEach(t => expect(energiaDaTecnica({ mana: {}, aura: {}, chakra: {} }, t, 'mana')).toBe('chakra'));
    });
});
