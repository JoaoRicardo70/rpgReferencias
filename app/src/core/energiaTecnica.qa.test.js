// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
    ENERGIAS_FLEXIVEIS, ROTULO_ENERGIA_TECNICA, categoriaFlexivel, categoriaFixa, tecnicaEhFlexivel, tecnicaEhFixa, energiaPadraoDaFicha,
    energiaDaTecnica, gravarEnergiaNaTecnica, energiaGravadaPelaRegra, aplicarRegraDeEnergia, normalizarEnergiasDasTecnicas,
    contarEnergiasForaDaRegra, opcoesEnergiaDaTecnica, textoEnergiaDaTecnica,
} from './energiaTecnica.js';

// QA — ⇄ Regra da mesa: Técnica de elemento (Básicos..Absolutos e Verdadeiros) é FLEXÍVEL; Kekkei Genkai/Touta é FIXA.

const FLEXIVEIS = ['Fogo', 'Fogo Verdadeiro', 'Vento Verdadeiro', 'Gelo', 'Gelo Verdadeiro', 'Trevas', 'Ether', 'Luz', 'Caos', 'Cosmos'];
const FIXOS = ['Elemento Madeira', 'Elemento Lava', 'Elemento Veneno', 'Elemento Poeira'];
const OUTROS = ['Magias de 2º Ciclo', 'Magias Arcanas/Negras de 3º Ciclo', 'Ki', 'Nen', 'Respiração da Água', 'Vida', 'Morte', 'Vazio', 'Neutro', 'Truques de Ciclo', '', undefined, null, 42];
const fichaTres = { mana: { base: 1 }, aura: { base: 1 }, chakra: { base: 1 } };
const t = (elemento, extra = {}) => ({ id: 1, nome: 'T', elemento, ...extra });

describe('categoriaFlexivel / categoriaFixa', () => {
    it.each(FLEXIVEIS)('%s é categoria flexível e não fixa', (e) => {
        expect(categoriaFlexivel(e)).toBe(true);
        expect(categoriaFixa(e)).toBe(false);
    });
    it.each(FIXOS)('%s (Kekkei) é fixa e não flexível', (e) => {
        expect(categoriaFixa(e)).toBe(true);
        expect(categoriaFlexivel(e)).toBe(false);
    });
    it.each(OUTROS.map(e => [String(e), e]))('%s não é nem flexível nem fixa', (_, e) => {
        expect(categoriaFlexivel(e)).toBe(false);
        expect(categoriaFixa(e)).toBe(false);
    });
    it('ignora maiúsculas/acentos como faixaCustoDoElemento', () => {
        expect(categoriaFlexivel('FOGO')).toBe(true);
        expect(categoriaFixa('elemento madeira')).toBe(true);
    });
});

describe('tecnicaEhFlexivel / tecnicaEhFixa', () => {
    it('entrada inválida: false nos dois', () => {
        [null, undefined, 'Fogo', 3, true].forEach(x => {
            expect(tecnicaEhFlexivel(x)).toBe(false);
            expect(tecnicaEhFixa(x)).toBe(false);
        });
    });
    it('categoria flexível é flexível qualquer que seja a energia gravada (menos Livre)', () => {
        ['flexivel', 'mana', 'aura', 'chakra', 'corpo', undefined].forEach(en => expect(tecnicaEhFlexivel(t('Fogo', { energiaCombustao: en }))).toBe(true));
        expect(tecnicaEhFlexivel(t('Fogo', { energiaCombustao: 'livre' }))).toBe(false);
        expect(tecnicaEhFixa(t('Fogo', { energiaCombustao: 'mana' }))).toBe(false);
    });
    it('Kekkei é fixa (mesmo gravada como flexivel) e nunca flexível; Livre tira a marca de fixa', () => {
        ['chakra', 'mana', 'flexivel', undefined].forEach(en => {
            expect(tecnicaEhFixa(t('Elemento Madeira', { energiaCombustao: en }))).toBe(true);
            expect(tecnicaEhFlexivel(t('Elemento Madeira', { energiaCombustao: en }))).toBe(false);
        });
        expect(tecnicaEhFixa(t('Elemento Veneno', { energiaCombustao: 'livre' }))).toBe(false);
    });
    it('demais categorias: flexível só com a marca "flexivel"', () => {
        expect(tecnicaEhFlexivel(t('Ki', { energiaCombustao: 'flexivel' }))).toBe(true);
        expect(tecnicaEhFlexivel(t('Ki', { energiaCombustao: 'aura' }))).toBe(false);
        expect(tecnicaEhFlexivel(t('Neutro', { energiaCombustao: 'flexivel' }))).toBe(true);
        expect(tecnicaEhFlexivel(t(undefined, { energiaCombustao: 'mana' }))).toBe(false);
        expect(tecnicaEhFixa(t('Ki', { energiaCombustao: 'aura' }))).toBe(false);
    });
});

describe('energiaPadraoDaFicha', () => {
    it('Mana > Aura > Chakra; sem nenhuma, mana', () => {
        expect(energiaPadraoDaFicha(fichaTres)).toBe('mana');
        expect(energiaPadraoDaFicha({ aura: {}, chakra: {} })).toBe('aura');
        expect(energiaPadraoDaFicha({ chakra: {} })).toBe('chakra');
        expect(energiaPadraoDaFicha({ corpo: {} })).toBe('mana');
        [null, undefined, {}, 'x'].forEach(f => expect(energiaPadraoDaFicha(f)).toBe('mana'));
    });
    it('ENERGIAS_FLEXIVEIS = mana, aura, chakra', () => {
        expect(ENERGIAS_FLEXIVEIS).toEqual(['mana', 'aura', 'chakra']);
    });
});

describe('energiaDaTecnica', () => {
    it('técnica inválida: mana', () => {
        [null, undefined, 'x', 1].forEach(x => expect(energiaDaTecnica(fichaTres, x, 'aura')).toBe('mana'));
    });

    describe('Livre gravada', () => {
        it('sem escolha: livre; escolha explícita vale; "flexivel" não conta como escolha', () => {
            const tec = t('Fogo', { energiaCombustao: 'livre' });
            expect(energiaDaTecnica(fichaTres, tec)).toBe('livre');
            expect(energiaDaTecnica(fichaTres, tec, 'aura')).toBe('aura');
            expect(energiaDaTecnica(fichaTres, tec, 'flexivel')).toBe('livre');
            expect(energiaDaTecnica(fichaTres, tec, '')).toBe('livre');
        });
    });

    describe('flexível', () => {
        it('escolha do golpe (aceita) vence tudo', () => {
            const tec = t('Fogo', { energiaCombustao: 'flexivel', energiaEscolhida: 'chakra' });
            ['mana', 'aura', 'chakra', 'corpo', 'livre'].forEach(e => expect(energiaDaTecnica(fichaTres, tec, e)).toBe(e));
        });
        it('escolha não aceita (pontosVitais, flexivel, lixo) cai na energiaEscolhida', () => {
            const tec = t('Gelo', { energiaCombustao: 'flexivel', energiaEscolhida: 'chakra' });
            ['pontosVitais', 'flexivel', 'xyz', undefined, null].forEach(e => expect(energiaDaTecnica(fichaTres, tec, e)).toBe('chakra'));
        });
        it('sem escolha gravada: a energia antiga ainda aceita (gravada como fixa antes da regra)', () => {
            expect(energiaDaTecnica(fichaTres, t('Fogo', { energiaCombustao: 'aura' }))).toBe('aura');
            expect(energiaDaTecnica(fichaTres, t('Fogo', { energiaCombustao: 'corpo' }))).toBe('corpo');
        });
        it('energiaEscolhida inválida é ignorada', () => {
            expect(energiaDaTecnica(fichaTres, t('Fogo', { energiaCombustao: 'aura', energiaEscolhida: 'pontosVitais' }))).toBe('aura');
        });
        it('nada gravado: a padrão da ficha (Mana, Aura, Chakra), nunca "flexivel"', () => {
            expect(energiaDaTecnica(fichaTres, t('Cosmos', { energiaCombustao: 'flexivel' }))).toBe('mana');
            expect(energiaDaTecnica({ aura: {} }, t('Cosmos', { energiaCombustao: 'flexivel' }))).toBe('aura');
            expect(energiaDaTecnica({ chakra: {} }, t('Cosmos'))).toBe('chakra');
            expect(energiaDaTecnica(null, t('Cosmos', { energiaCombustao: 'flexivel' }))).toBe('mana');
            expect(energiaDaTecnica(fichaTres, t('Fogo', { energiaCombustao: 'pontosVitais' }))).toBe('mana');
        });
        it('Neutro marcado flexivel segue a mesma ordem', () => {
            expect(energiaDaTecnica(fichaTres, t('Neutro', { energiaCombustao: 'flexivel', energiaEscolhida: 'aura' }))).toBe('aura');
            expect(energiaDaTecnica(fichaTres, t('Neutro', { energiaCombustao: 'flexivel' }), 'chakra')).toBe('chakra');
            expect(energiaDaTecnica({ chakra: {} }, t('Neutro', { energiaCombustao: 'flexivel' }))).toBe('chakra');
        });
    });

    describe('Kekkei (fixa)', () => {
        it('a escolha do golpe é ignorada: paga a gravada', () => {
            const tec = t('Elemento Madeira', { energiaCombustao: 'chakra' });
            ['mana', 'aura', 'corpo', 'livre', undefined].forEach(e => expect(energiaDaTecnica(fichaTres, tec, e)).toBe('chakra'));
            expect(energiaDaTecnica(fichaTres, t('Elemento Veneno', { energiaCombustao: 'aura' }), 'mana')).toBe('aura');
        });
        it('gravada como flexivel (ou sem energia): Chakra; com energiaEscolhida flexível: ela', () => {
            expect(energiaDaTecnica(fichaTres, t('Elemento Madeira', { energiaCombustao: 'flexivel' }), 'mana')).toBe('chakra');
            expect(energiaDaTecnica(fichaTres, t('Elemento Madeira'))).toBe('chakra');
            expect(energiaDaTecnica({ mana: {} }, t('Elemento Lava', { energiaCombustao: 'flexivel' }))).toBe('chakra');
            expect(energiaDaTecnica(fichaTres, t('Elemento Madeira', { energiaCombustao: 'flexivel', energiaEscolhida: 'aura' }), 'mana')).toBe('aura');
        });
        it('o golpe e a normalização concordam na Kekkei gravada como flexivel (inclusive com escolha antiga Livre/Corpo)', () => {
            // Mesma ficha antes e depois da normalização: a energia cobrada não deve mudar.
            ['aura', 'mana', 'chakra', 'livre', 'corpo', undefined].forEach((escolhida) => {
                const tec = t('Elemento Madeira', { energiaCombustao: 'flexivel', energiaEscolhida: escolhida });
                const antes = energiaDaTecnica(fichaTres, tec);
                const ficha = { ...fichaTres, ataquesElementais: [{ ...tec }] };
                normalizarEnergiasDasTecnicas(ficha);
                expect(energiaDaTecnica(fichaTres, ficha.ataquesElementais[0]), `escolhida=${escolhida}`).toBe(antes);
            });
        });
        it('Kekkei gravada como Livre segue a regra do Livre (escolha explícita vale)', () => {
            const tec = t('Elemento Madeira', { energiaCombustao: 'livre' });
            expect(energiaDaTecnica(fichaTres, tec)).toBe('livre');
            expect(energiaDaTecnica(fichaTres, tec, 'mana')).toBe('mana');
        });
    });

    describe('demais categorias (comportamento antigo)', () => {
        it('escolha explícita vale; "flexivel" como escolha é ignorada', () => {
            const tec = t('Ki', { energiaCombustao: 'aura' });
            expect(energiaDaTecnica(fichaTres, tec, 'chakra')).toBe('chakra');
            expect(energiaDaTecnica(fichaTres, tec, 'corpo')).toBe('corpo');
            expect(energiaDaTecnica(fichaTres, tec, 'flexivel')).toBe('aura');
            expect(energiaDaTecnica(fichaTres, tec)).toBe('aura');
        });
        it('Astrais e Ciclo pagam a gravada', () => {
            expect(energiaDaTecnica(fichaTres, t('Vida', { energiaCombustao: 'pontosVitais' }))).toBe('pontosVitais');
            expect(energiaDaTecnica(fichaTres, t('Morte', { energiaCombustao: 'pontosMortais' }))).toBe('pontosMortais');
            expect(energiaDaTecnica(fichaTres, t('Magias de 2º Ciclo', { energiaCombustao: 'mana' }), 'aura')).toBe('aura');
        });
        it('sem energia gravada: energiaEscolhida aceita, senão a padrão', () => {
            expect(energiaDaTecnica(fichaTres, t('Nen', { energiaEscolhida: 'chakra' }))).toBe('chakra');
            expect(energiaDaTecnica({ aura: {} }, t('Nen'))).toBe('aura');
            expect(energiaDaTecnica(fichaTres, t('Nen', { energiaEscolhida: 'xyz' }))).toBe('mana');
        });
    });

    it('nunca devolve "flexivel"', () => {
        const casos = [...FLEXIVEIS, ...FIXOS, ...OUTROS].flatMap(e => ['flexivel', undefined, 'mana'].flatMap(en => [undefined, 'flexivel'].map(esc => [e, en, esc])));
        casos.forEach(([e, en, esc]) => expect(energiaDaTecnica(fichaTres, t(e, { energiaCombustao: en }), esc)).not.toBe('flexivel'));
    });
});

describe('gravarEnergiaNaTecnica', () => {
    it('entradas inválidas: false e nada muda', () => {
        expect(gravarEnergiaNaTecnica(null, 'mana')).toBe(false);
        expect(gravarEnergiaNaTecnica('x', 'mana')).toBe(false);
        const tec = t('Ki', { energiaCombustao: 'aura' });
        [undefined, '', null, 'flexivel'].forEach(en => expect(gravarEnergiaNaTecnica(tec, en)).toBe(false));
        expect(tec.energiaCombustao).toBe('aura');
    });
    it('Kekkei recusa (nem a gravada nem a escolhida mudam)', () => {
        const tec = t('Elemento Madeira', { energiaCombustao: 'chakra' });
        expect(gravarEnergiaNaTecnica(tec, 'mana')).toBe(false);
        expect(tec).toEqual(t('Elemento Madeira', { energiaCombustao: 'chakra' }));
    });
    it('flexível: grava energiaEscolhida e mantém/aplica a marca', () => {
        const tec = t('Fogo', { energiaCombustao: 'flexivel' });
        expect(gravarEnergiaNaTecnica(tec, 'aura')).toBe(true);
        expect(tec).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'aura' });
        const antiga = t('Trevas', { energiaCombustao: 'mana' });
        expect(gravarEnergiaNaTecnica(antiga, 'chakra')).toBe(true);
        expect(antiga).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'chakra' });
        expect(energiaDaTecnica(fichaTres, antiga)).toBe('chakra');
    });
    it('flexível aceita corpo/livre, recusa energias fora da lista', () => {
        const tec = t('Fogo', { energiaCombustao: 'flexivel' });
        expect(gravarEnergiaNaTecnica(tec, 'livre')).toBe(true);
        expect(tec.energiaEscolhida).toBe('livre');
        expect(gravarEnergiaNaTecnica(tec, 'corpo')).toBe(true);
        expect(tec.energiaEscolhida).toBe('corpo');
        expect(gravarEnergiaNaTecnica(tec, 'pontosVitais')).toBe(false);
        expect(tec.energiaEscolhida).toBe('corpo');
    });
    it('demais categorias: troca a energia gravada, como sempre', () => {
        const tec = t('Ki', { energiaCombustao: 'aura' });
        expect(gravarEnergiaNaTecnica(tec, 'chakra')).toBe(true);
        expect(tec.energiaCombustao).toBe('chakra');
        expect(tec).not.toHaveProperty('energiaEscolhida');
        const livre = t('Fogo', { energiaCombustao: 'livre' });
        expect(gravarEnergiaNaTecnica(livre, 'mana')).toBe(true);
        expect(livre.energiaCombustao).toBe('mana');
    });
});

describe('energiaGravadaPelaRegra', () => {
    it.each([
        ['Fogo', 'livre', 'livre'], ['Fogo', 'mana', 'flexivel'], ['Caos', 'chakra', 'flexivel'], ['Cosmos', undefined, 'flexivel'],
        ['Elemento Madeira', undefined, 'chakra'], ['Elemento Madeira', 'flexivel', 'chakra'], ['Elemento Madeira', 'aura', 'aura'],
        ['Elemento Veneno', 'mana', 'mana'], ['Elemento Veneno', 'livre', 'livre'],
        ['Ki', undefined, 'flexivel'], ['Ki', 'aura', 'aura'], ['Vida', 'pontosVitais', 'pontosVitais'], ['Neutro', 'flexivel', 'flexivel'],
        [undefined, '', 'flexivel'],
    ])('%s + %s → %s', (elemento, en, esperado) => {
        expect(energiaGravadaPelaRegra(elemento, en)).toBe(esperado);
    });
});

describe('aplicarRegraDeEnergia', () => {
    it('entrada inválida volta igual', () => {
        expect(aplicarRegraDeEnergia(null)).toBe(null);
        expect(aplicarRegraDeEnergia('x')).toBe('x');
    });
    it('energia pedida numa categoria flexível vira a escolha; muta e devolve o mesmo objeto', () => {
        const o = { elemento: 'Fogo', energiaCombustao: 'chakra' };
        expect(aplicarRegraDeEnergia(o)).toBe(o);
        expect(o).toEqual({ elemento: 'Fogo', energiaCombustao: 'flexivel', energiaEscolhida: 'chakra' });
    });
    it('pedida fora de Mana/Aura/Chakra (corpo, flexivel) não vira escolha', () => {
        const a = aplicarRegraDeEnergia({ elemento: 'Gelo', energiaCombustao: 'corpo' });
        expect(a.energiaCombustao).toBe('flexivel');
        expect(a).not.toHaveProperty('energiaEscolhida');
        const b = aplicarRegraDeEnergia({ elemento: 'Gelo', energiaCombustao: 'flexivel' });
        expect(b).not.toHaveProperty('energiaEscolhida');
    });
    it('Kekkei flexivel → chakra; Kekkei aura fica; Livre e demais ficam', () => {
        expect(aplicarRegraDeEnergia({ elemento: 'Elemento Madeira', energiaCombustao: 'flexivel' })).toEqual({ elemento: 'Elemento Madeira', energiaCombustao: 'chakra' });
        expect(aplicarRegraDeEnergia({ elemento: 'Elemento Madeira', energiaCombustao: 'aura' }).energiaCombustao).toBe('aura');
        expect(aplicarRegraDeEnergia({ elemento: 'Fogo', energiaCombustao: 'livre' })).toEqual({ elemento: 'Fogo', energiaCombustao: 'livre' });
        expect(aplicarRegraDeEnergia({ elemento: 'Ki', energiaCombustao: 'aura' })).toEqual({ elemento: 'Ki', energiaCombustao: 'aura' });
    });
});

describe('normalizarEnergiasDasTecnicas', () => {
    const montar = () => ({
        ...fichaTres,
        ataquesElementais: [
            t('Fogo', { id: 1, energiaCombustao: 'mana' }),
            t('Fogo', { id: 2, energiaCombustao: 'flexivel' }),
            t('Fogo', { id: 3 }),
            t('Fogo', { id: 4, energiaCombustao: 'livre' }),
            t('Elemento Madeira', { id: 5, energiaCombustao: 'flexivel', energiaEscolhida: 'aura' }),
            t('Elemento Madeira', { id: 6, energiaCombustao: 'flexivel' }),
            t('Elemento Lava', { id: 7, energiaCombustao: 'chakra' }),
            t('Ki', { id: 8, energiaCombustao: 'aura' }),
            null, 'lixo',
            t('Gelo', { id: 9, energiaCombustao: 'chakra', energiaEscolhida: 'aura' }),
            t('Trevas', { id: 10, energiaCombustao: 'pontosVitais' }),
        ],
    });
    it('ficha inválida ou sem lista: 0', () => {
        [null, undefined, {}, { ataquesElementais: 'x' }, { ataquesElementais: [] }].forEach(f => expect(normalizarEnergiasDasTecnicas(f)).toBe(0));
    });
    it('acerta só o que está fora da regra e conta', () => {
        const f = montar();
        expect(normalizarEnergiasDasTecnicas(f)).toBe(5);
        const por = Object.fromEntries(f.ataquesElementais.filter(x => x && typeof x === 'object').map(x => [x.id, x]));
        expect(por[1]).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'mana' }); // a energia de antes vira a escolha
        expect(por[2]).toEqual(t('Fogo', { id: 2, energiaCombustao: 'flexivel' }));
        expect(por[3]).toEqual(t('Fogo', { id: 3 })); // sem energia gravada: não mexe
        expect(por[4].energiaCombustao).toBe('livre');
        expect(por[5].energiaCombustao).toBe('aura');
        expect(por[6].energiaCombustao).toBe('chakra');
        expect(por[7].energiaCombustao).toBe('chakra');
        expect(por[8].energiaCombustao).toBe('aura');
        expect(por[9]).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'aura' }); // escolha já gravada fica
        expect(por[10].energiaCombustao).toBe('flexivel');
        expect(por[10]).not.toHaveProperty('energiaEscolhida'); // Pts. Vitais não é escolha de técnica flexível
    });
    it('a energia que o golpe cobra continua a mesma depois de acertar (técnica flexível)', () => {
        const f = montar();
        const antes = f.ataquesElementais.filter(x => x && typeof x === 'object' && categoriaFlexivel(x.elemento)).map(x => energiaDaTecnica(f, x));
        normalizarEnergiasDasTecnicas(f);
        const depois = f.ataquesElementais.filter(x => x && typeof x === 'object' && categoriaFlexivel(x.elemento)).map(x => energiaDaTecnica(f, x));
        expect(depois).toEqual(antes);
    });
    it('idempotente: a segunda passada não muda nada', () => {
        const f = montar();
        normalizarEnergiasDasTecnicas(f);
        const snap = JSON.stringify(f);
        expect(normalizarEnergiasDasTecnicas(f)).toBe(0);
        expect(JSON.stringify(f)).toBe(snap);
    });
});

describe('contarEnergiasForaDaRegra', () => {
    it('conta igual à normalização sem mudar a ficha', () => {
        const f = { ataquesElementais: [t('Fogo', { energiaCombustao: 'mana' }), t('Elemento Madeira', { energiaCombustao: 'flexivel' }), t('Ki', { energiaCombustao: 'aura' }), null] };
        const snap = JSON.stringify(f);
        expect(contarEnergiasForaDaRegra(f)).toBe(2);
        expect(JSON.stringify(f)).toBe(snap);
        expect(f.ataquesElementais[0]).not.toHaveProperty('energiaEscolhida');
    });
    it('ficha inválida: 0 sem lançar', () => {
        [null, undefined, {}, { ataquesElementais: null }].forEach(f => expect(contarEnergiasForaDaRegra(f)).toBe(0));
    });
});

describe('opcoesEnergiaDaTecnica', () => {
    it('flexível: Mana/Aura/Chakra/Livre; a atual entra se faltar', () => {
        expect(opcoesEnergiaDaTecnica(fichaTres, t('Fogo', { energiaCombustao: 'flexivel' }))).toEqual(['mana', 'aura', 'chakra', 'livre']);
        expect(opcoesEnergiaDaTecnica(fichaTres, t('Fogo', { energiaCombustao: 'flexivel' }), 'corpo')).toEqual(['mana', 'aura', 'chakra', 'livre', 'corpo']);
    });
    it('Kekkei: só a gravada', () => {
        expect(opcoesEnergiaDaTecnica(fichaTres, t('Elemento Madeira', { energiaCombustao: 'chakra' }), 'mana')).toEqual(['chakra']);
        expect(opcoesEnergiaDaTecnica(fichaTres, t('Elemento Veneno', { energiaCombustao: 'flexivel' }))).toEqual(['chakra']);
    });
    it('demais: base + a atual (Pts. Vitais)', () => {
        expect(opcoesEnergiaDaTecnica(fichaTres, t('Ki', { energiaCombustao: 'aura' }))).toEqual(['mana', 'aura', 'chakra', 'livre']);
        expect(opcoesEnergiaDaTecnica(fichaTres, t('Vida', { energiaCombustao: 'pontosVitais' }))).toEqual(['mana', 'aura', 'chakra', 'livre', 'pontosVitais']);
    });
});

describe('textoEnergiaDaTecnica', () => {
    it('flexível: "⇄ <escolha>"; Kekkei: "🔒 <energia>"; demais: só o rótulo', () => {
        expect(textoEnergiaDaTecnica(fichaTres, t('Fogo', { energiaCombustao: 'flexivel' }))).toBe('⇄ Mana');
        expect(textoEnergiaDaTecnica(fichaTres, t('Fogo', { energiaCombustao: 'flexivel', energiaEscolhida: 'aura' }))).toBe('⇄ Aura');
        expect(textoEnergiaDaTecnica({ chakra: {} }, t('Caos'))).toBe('⇄ Chakra');
        expect(textoEnergiaDaTecnica(fichaTres, t('Elemento Madeira', { energiaCombustao: 'chakra' }))).toBe('🔒 Chakra');
        expect(textoEnergiaDaTecnica(fichaTres, t('Ki', { energiaCombustao: 'aura' }))).toBe('Aura');
        expect(textoEnergiaDaTecnica(fichaTres, t('Vida', { energiaCombustao: 'pontosVitais' }))).toBe('Pts. Vitais');
        expect(textoEnergiaDaTecnica(fichaTres, t('Fogo', { energiaCombustao: 'livre' }))).toBe('Livre');
    });
    it('energia sem rótulo aparece crua; técnica inválida não lança', () => {
        expect(textoEnergiaDaTecnica(fichaTres, t('Ki', { energiaCombustao: 'xyz' }))).toBe('xyz');
        expect(textoEnergiaDaTecnica(fichaTres, null)).toBe(ROTULO_ENERGIA_TECNICA.mana);
    });
});
