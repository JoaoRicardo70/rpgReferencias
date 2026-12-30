import { describe, it, expect } from 'vitest';
import {
    REGRAS_ADAPTACAO_INFINITA, IDS_REGRAS_ADAPTACAO, TABELA_ADAPTACAO_INFINITA, BONUS_ACERTO_POR_TURNO, BONUS_CA_POR_TURNO,
    ESTADOS_PARA_RESISTIR, ESTADOS_PARA_IMUNIDADE, LIMITE_DIFICULDADE_ANALISE, CAMPOS_INFINITOS_EM_TIPOS,
    regrasDaAdaptacao, regraLigada, algumaRegraLigada, precisaContarGolpes, definirRegra, chaveDoGolpe, linhaDaChave,
    resistenciaInfinita, efeitosDaAdaptacaoInfinita, bonusLiteralDaAdaptacao, resumoDaAdaptacaoInfinita, rotuloDaChave, contarGolpesInfinitos,
    contarEstadosEQueda, analiseDaLuta, comecarAnalise, gastarAcaoNaAnalise, cancelarAnalise, zerarAdaptacaoInfinita, estadoDaLuta,
} from './adaptacaoInfinita';
import { golpesRecebidos, registrarGolpesRecebidos, fichaSemContarOGolpe } from './adaptacaoTipo';
import { getPassosReducaoDano, aplicarReducoesSequenciais } from './reducaoDano';
import { coletarEfeitos, imuneAoEstado, resisteAoEstado, somarEfeitosBase } from './efeitosCondicionais';
import { executarLerAba } from './abasSexta';

// QA - Regras da Adaptação Infinita (core/adaptacaoInfinita.js) e onde elas entram (adaptacaoTipo, reducaoDano, efeitosCondicionais, abasSexta).

const regras = (...ids) => Object.fromEntries(ids.map(id => [id, true]));
const fichaCom = (ids = [], combate = {}, extra = {}) => ({ iniciativa: 5, vida: { base: 1000, atual: 1000 }, poderes: [], combate: { adaptacaoRegras: regras(...ids), ...combate }, ...extra });
const tipos = (dados = {}) => ({ adaptacaoTipos: { marco: 'k0001', ...dados } });

describe('constantes e tabela', () => {
    it('seis regras com id, icone, rotulo e dica', () => {
        expect(IDS_REGRAS_ADAPTACAO).toEqual(['resistencia', 'acerto', 'ca', 'queda', 'continuo', 'analise']);
        REGRAS_ADAPTACAO_INFINITA.forEach(r => { expect(r.icone).toBeTruthy(); expect(r.rotulo).toBeTruthy(); expect(r.dica).toBeTruthy(); });
    });
    it('a tabela segue a lista do usuário', () => {
        const porId = Object.fromEntries(TABELA_ADAPTACAO_INFINITA.map(l => [l.id, [l.resiste, l.imune]]));
        expect(porId).toEqual({
            basicos: [2, 4], basicos_verdadeiros: [3, 4], avancados: [4, 5], avancados_verdadeiros: [5, 6], absolutos: [6, null], kekkei: [5, 6],
        });
        expect(BONUS_ACERTO_POR_TURNO).toBe(8);
        expect(BONUS_CA_POR_TURNO).toBe(8);
        expect(ESTADOS_PARA_RESISTIR).toBe(5);
        expect(ESTADOS_PARA_IMUNIDADE).toBe(6);
        expect(LIMITE_DIFICULDADE_ANALISE).toBe(99);
    });
    it('linhaDaChave: físico e primordiais entram nas linhas certas; astrais/outro não têm linha', () => {
        expect(linhaDaChave('fisico:fisico').id).toBe('basicos');
        expect(linhaDaChave('primordiais:luz').id).toBe('avancados');
        expect(linhaDaChave('primordiais_verdadeiros:caos').id).toBe('avancados_verdadeiros');
        expect(linhaDaChave('kekkei_touta:veneno').id).toBe('kekkei');
        expect(linhaDaChave('kekkei_genkai:lava').id).toBe('kekkei');
        expect(linhaDaChave('astrais:vida')).toBeNull();
        expect(linhaDaChave('outro:x')).toBeNull();
        expect(linhaDaChave('')).toBeNull();
        expect(linhaDaChave(null)).toBeNull();
    });
});

describe('regras ligadas e definirRegra', () => {
    it('sem ficha/combate/regras: nada ligado', () => {
        expect(regrasDaAdaptacao(null)).toEqual({});
        expect(regrasDaAdaptacao({})).toEqual({});
        expect(algumaRegraLigada({ combate: {} })).toBe(false);
        expect(regraLigada({ combate: { adaptacaoRegras: [] } }, 'acerto')).toBe(false);
        expect(precisaContarGolpes(undefined)).toBe(false);
    });
    it('só true conta como ligada (strings e 1 não)', () => {
        const f = { combate: { adaptacaoRegras: { acerto: 'true', ca: 1, queda: true } } };
        expect(regraLigada(f, 'acerto')).toBe(false);
        expect(regraLigada(f, 'ca')).toBe(false);
        expect(regraLigada(f, 'queda')).toBe(true);
        expect(algumaRegraLigada(f)).toBe(true);
    });
    it('id que não é regra não liga algumaRegraLigada', () => {
        expect(algumaRegraLigada({ combate: { adaptacaoRegras: { inventada: true } } })).toBe(false);
    });
    it('precisaContarGolpes: resistencia, ca ou queda', () => {
        expect(precisaContarGolpes(fichaCom(['resistencia']))).toBe(true);
        expect(precisaContarGolpes(fichaCom(['ca']))).toBe(true);
        expect(precisaContarGolpes(fichaCom(['queda']))).toBe(true);
        expect(precisaContarGolpes(fichaCom(['acerto', 'continuo', 'analise']))).toBe(false);
    });
    it('liga, desliga e devolve se mudou', () => {
        const f = {};
        expect(definirRegra(f, 'acerto', true)).toBe(true);
        expect(f.combate.adaptacaoRegras).toEqual({ acerto: true });
        expect(definirRegra(f, 'acerto', true)).toBe(false);
        expect(definirRegra(f, 'ca', 1)).toBe(true);
        expect(f.combate.adaptacaoRegras).toEqual({ acerto: true, ca: true });
        expect(definirRegra(f, 'acerto', false)).toBe(true);
        expect(f.combate.adaptacaoRegras).toEqual({ ca: true });
        expect(definirRegra(f, 'acerto', false)).toBe(false);
    });
    it('id inválido ou ficha nula: não mexe', () => {
        const f = { combate: {} };
        expect(definirRegra(f, 'xyz', true)).toBe(false);
        expect(definirRegra(null, 'acerto', true)).toBe(false);
        expect(f.combate.adaptacaoRegras).toBeUndefined();
    });
    it('combate inválido (string) é trocado por objeto', () => {
        const f = { combate: 'lixo' };
        expect(definirRegra(f, 'queda', true)).toBe(true);
        expect(f.combate).toEqual({ adaptacaoRegras: { queda: true } });
    });
    it('não muta o objeto de regras anterior (seguro para Immer/cópias)', () => {
        const antigas = { acerto: true };
        const f = { combate: { adaptacaoRegras: antigas } };
        definirRegra(f, 'ca', true);
        expect(antigas).toEqual({ acerto: true });
    });
});

describe('chaveDoGolpe', () => {
    it('sem elemento, Físico, Cinético e Neutro: fisico:fisico', () => {
        ['', null, undefined, 'fisico', 'Físico', 'Cinético', 'cinetico', 'neutro'].forEach(e => expect(chaveDoGolpe(e), String(e)).toBe('fisico:fisico'));
    });
    it('básicos e básicos verdadeiros', () => {
        expect(chaveDoGolpe('Fogo')).toBe('basicos:fogo');
        expect(chaveDoGolpe('fogo')).toBe('basicos:fogo');
        expect(chaveDoGolpe('Fogo Verdadeiro')).toBe('basicos_verdadeiros:fogo');
        expect(chaveDoGolpe('Água Verdadeira')).toBe('basicos_verdadeiros:agua');
        expect(chaveDoGolpe('Raio')).toBe('basicos:raio');
    });
    it('avançados e avançados verdadeiros', () => {
        expect(chaveDoGolpe('Gelo')).toBe('avancados:gelo');
        expect(chaveDoGolpe('Gelo Verdadeiro')).toBe('avancados_verdadeiros:gelo');
    });
    it('primordiais com apelidos: Escuridão/Treva/Trevas e Éter/Eter', () => {
        ['Escuridão', 'escuridao', 'Treva', 'Trevas'].forEach(e => expect(chaveDoGolpe(e), e).toBe('primordiais:trevas'));
        ['Éter', 'Eter', 'Ether'].forEach(e => expect(chaveDoGolpe(e), e).toBe('primordiais:ether'));
        expect(chaveDoGolpe('Luz')).toBe('primordiais:luz');
    });
    it('Infernal, Celestial e Caos (com ou sem "Verdadeiro") são primordiais verdadeiros', () => {
        expect(chaveDoGolpe('Infernal')).toBe('primordiais_verdadeiros:infernal');
        expect(chaveDoGolpe('Celestial Verdadeiro')).toBe('primordiais_verdadeiros:celestial');
        expect(chaveDoGolpe('Caos')).toBe('primordiais_verdadeiros:caos');
    });
    it('absolutos, astrais, kekkei', () => {
        expect(chaveDoGolpe('Destruição')).toBe('absolutos:destruicao');
        expect(chaveDoGolpe('Cosmos')).toBe('absolutos:cosmos');
        expect(chaveDoGolpe('Vida')).toBe('astrais:vida');
        expect(chaveDoGolpe('Lava')).toBe('kekkei_genkai:lava');
        expect(chaveDoGolpe('Veneno')).toBe('kekkei_touta:veneno');
    });
    it('elemento sem nível: outro:<elemento>, com a chave sanitizada para o Firebase', () => {
        expect(chaveDoGolpe('Plasma')).toBe('outro:plasma');
        const c = chaveDoGolpe('a.b#c$d[e]f/g');
        expect(c.startsWith('outro:')).toBe(true);
        expect(c.split(':')[1]).not.toMatch(/[.#$[\]/]/);
    });
    it('"Elemento Fogo" com prefixo também é básico', () => {
        expect(chaveDoGolpe('Elemento Fogo')).toBe('basicos:fogo');
    });
});

describe('resistenciaInfinita', () => {
    it('sem regra ligada: null, mesmo com golpes contados', () => {
        expect(resistenciaInfinita(fichaCom([], tipos({ niveis: { 'basicos:fogo': 10 } })), 'Fogo')).toBeNull();
        expect(resistenciaInfinita(null, 'Fogo')).toBeNull();
    });
    it('básicos: 1 golpe nada, 2 Resistente 50, 4 Imune 100', () => {
        const em = (n) => resistenciaInfinita(fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': n } })), 'Fogo');
        expect(em(0)).toBeNull();
        expect(em(1)).toBeNull();
        expect(em(2)).toMatchObject({ percentual: 50, chave: 'basicos:fogo' });
        expect(em(3)).toMatchObject({ percentual: 50 });
        expect(em(4)).toMatchObject({ percentual: 100 });
        expect(em(99)).toMatchObject({ percentual: 100 });
    });
    it('físico conta como ataque básico (2/4)', () => {
        const f = fichaCom(['resistencia'], tipos({ niveis: { 'fisico:fisico': 2 } }));
        expect(resistenciaInfinita(f, null)).toMatchObject({ percentual: 50 });
        expect(resistenciaInfinita(f, '')).toMatchObject({ percentual: 50 });
    });
    it('básicos verdadeiros 3/4', () => {
        const em = (n) => resistenciaInfinita(fichaCom(['resistencia'], tipos({ niveis: { 'basicos_verdadeiros:fogo': n } })), 'Fogo Verdadeiro');
        expect(em(2)).toBeNull();
        expect(em(3).percentual).toBe(50);
        expect(em(4).percentual).toBe(100);
    });
    it('primordiais (Escuridão) 4/5', () => {
        const em = (n) => resistenciaInfinita(fichaCom(['resistencia'], tipos({ niveis: { 'primordiais:trevas': n } })), 'Escuridão');
        expect(em(3)).toBeNull();
        expect(em(4).percentual).toBe(50);
        expect(em(5).percentual).toBe(100);
    });
    it('avançados verdadeiros / Infernal 5/6', () => {
        const em = (n) => resistenciaInfinita(fichaCom(['resistencia'], tipos({ niveis: { 'primordiais_verdadeiros:infernal': n } })), 'Infernal');
        expect(em(4)).toBeNull();
        expect(em(5).percentual).toBe(50);
        expect(em(6).percentual).toBe(100);
    });
    it('absolutos 6 Resistente e nunca Imune', () => {
        const em = (n) => resistenciaInfinita(fichaCom(['resistencia'], tipos({ niveis: { 'absolutos:destruicao': n } })), 'Destruição');
        expect(em(5)).toBeNull();
        expect(em(6).percentual).toBe(50);
        expect(em(500).percentual).toBe(50);
    });
    it('kekkei genkai/touta 5/6', () => {
        const em = (n) => resistenciaInfinita(fichaCom(['resistencia'], tipos({ niveis: { 'kekkei_touta:veneno': n } })), 'Veneno');
        expect(em(4)).toBeNull();
        expect(em(5).percentual).toBe(50);
        expect(em(6).percentual).toBe(100);
    });
    it('golpes de outro elemento não protegem', () => {
        const f = fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 10 } }));
        expect(resistenciaInfinita(f, 'Raio')).toBeNull();
        expect(resistenciaInfinita(f, 'Fogo Verdadeiro')).toBeNull();
    });
    it('astral (sem linha na tabela): nunca resiste por golpes', () => {
        const f = fichaCom(['resistencia'], tipos({ niveis: { 'astrais:vida': 50 } }));
        expect(resistenciaInfinita(f, 'Vida')).toBeNull();
    });
    it('contagem inválida (texto, negativa, NaN) é zero', () => {
        ['abc', -5, NaN, null].forEach((v) => {
            expect(resistenciaInfinita(fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': v } })), 'Fogo')).toBeNull();
        });
        expect(resistenciaInfinita(fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': '4' } })), 'Fogo').percentual).toBe(100);
    });
    it('queda: imunes vale 100 mesmo sem a regra resistencia e sem golpes', () => {
        const f = fichaCom(['queda'], tipos({ imunes: { 'astrais:vida': true } }));
        expect(resistenciaInfinita(f, 'Vida')).toMatchObject({ percentual: 100, chave: 'astrais:vida' });
        expect(resistenciaInfinita(f, 'Fogo')).toBeNull();
    });
    it('imunes da queda não valem com a regra queda desligada', () => {
        const f = fichaCom(['resistencia'], tipos({ imunes: { 'basicos:fogo': true } }));
        expect(resistenciaInfinita(f, 'Fogo')).toBeNull();
    });
    it('regra ca ligada sozinha não dá resistência', () => {
        expect(resistenciaInfinita(fichaCom(['ca'], tipos({ niveis: { 'basicos:fogo': 9 } })), 'Fogo')).toBeNull();
    });
});

describe('efeitosDaAdaptacaoInfinita', () => {
    it('sem regra: []', () => {
        expect(efeitosDaAdaptacaoInfinita(fichaCom([], { adaptacaoInfinita: { turnos: 3 } }))).toEqual([]);
        expect(efeitosDaAdaptacaoInfinita(null)).toEqual([]);
    });
    // +8 LITERAL: não é mais efeito BASE (que entra na redução); é bonusLiteralDaAdaptacao, somado inteiro no Acerto e na CA.
    it('acerto: 8 x turnos literal; zero turnos = 0; não vira efeito BASE', () => {
        expect(bonusLiteralDaAdaptacao(fichaCom(['acerto']), 'acerto')).toBe(0);
        const f = fichaCom(['acerto'], { adaptacaoInfinita: { turnos: 3 } });
        expect(bonusLiteralDaAdaptacao(f, 'acerto')).toBe(24);
        expect(efeitosDaAdaptacaoInfinita(f)).toEqual([]);
    });
    it('ca: 8 x turnos atingido literal', () => {
        const f = fichaCom(['ca'], { adaptacaoInfinita: { atingido: 2, turnos: 9 } });
        expect(bonusLiteralDaAdaptacao(f, 'resistencia')).toBe(16);
        expect(bonusLiteralDaAdaptacao(f, 'acerto')).toBe(0);
        expect(efeitosDaAdaptacaoInfinita(f)).toEqual([]);
    });
    it('turnos gravados sem a regra correspondente não valem', () => {
        expect(bonusLiteralDaAdaptacao(fichaCom(['ca'], { adaptacaoInfinita: { turnos: 5 } }), 'acerto')).toBe(0);
        expect(bonusLiteralDaAdaptacao(fichaCom(['acerto'], { adaptacaoInfinita: { atingido: 5 } }), 'resistencia')).toBe(0);
        expect(bonusLiteralDaAdaptacao(null, 'acerto')).toBe(0);
    });
    it('resistencia: condições com 5 dão resiste_estado, com 6 imune_estado; abaixo de 5 nada', () => {
        const e = efeitosDaAdaptacaoInfinita(fichaCom(['resistencia'], tipos({ estados: { queimado: 6, sangrando: 5, lento: 4 } })));
        expect(e).toContainEqual(expect.objectContaining({ atributo: 'imune_estado', escopo: 'queimado', valor: 1, propriedade: 'base' }));
        expect(e).toContainEqual(expect.objectContaining({ atributo: 'resiste_estado', escopo: 'sangrando' }));
        expect(e.some(x => x.escopo === 'lento')).toBe(false);
        expect(e.filter(x => x.escopo === 'queimado')).toHaveLength(1);
    });
    it('contagem de condições sem a regra resistencia não vale', () => {
        expect(efeitosDaAdaptacaoInfinita(fichaCom(['queda'], tipos({ estados: { queimado: 9 } })))).toEqual([]);
    });
    it('queda: imunesEstados viram imune_estado', () => {
        const e = efeitosDaAdaptacaoInfinita(fichaCom(['queda'], tipos({ imunesEstados: { lento: true } })));
        expect(e).toEqual([expect.objectContaining({ atributo: 'imune_estado', escopo: 'lento' })]);
    });
    it('continuo: imuneDot vira imune_estado', () => {
        const e = efeitosDaAdaptacaoInfinita(fichaCom(['continuo'], { adaptacaoInfinita: { imuneDot: { queimado: true } } }));
        expect(e).toEqual([expect.objectContaining({ atributo: 'imune_estado', escopo: 'queimado' })]);
    });
    it('imunidade de várias fontes ao mesmo estado aparece uma vez e tira o resiste', () => {
        const f = fichaCom(['resistencia', 'queda', 'continuo'], { ...tipos({ estados: { queimado: 5 }, imunesEstados: { queimado: true } }), adaptacaoInfinita: { imuneDot: { queimado: true } } });
        const e = efeitosDaAdaptacaoInfinita(f);
        expect(e.filter(x => x.escopo === 'queimado')).toEqual([expect.objectContaining({ atributo: 'imune_estado' })]);
    });
    it('o +8 literal fica fora de coletarEfeitos/somarEfeitosBase (não passa pela redução)', () => {
        const f = fichaCom(['acerto', 'ca'], { adaptacaoInfinita: { turnos: 2, atingido: 1 } });
        expect(coletarEfeitos(f).filter(e => String(e.nome).startsWith('Adaptação Infinita'))).toHaveLength(0);
        expect(somarEfeitosBase(f, 'acerto')).toBe(0);
        expect(somarEfeitosBase(f, 'resistencia')).toBe(0);
        expect(bonusLiteralDaAdaptacao(f, 'acerto')).toBe(16);
        expect(bonusLiteralDaAdaptacao(f, 'resistencia')).toBe(8);
    });
    it('imuneAoEstado / resisteAoEstado leem os efeitos', () => {
        const f = fichaCom(['resistencia'], tipos({ estados: { queimado: 6, sangrando: 5 } }));
        expect(imuneAoEstado(f, 'queimado')).toBe(true);
        expect(imuneAoEstado(f, 'sangrando')).toBe(false);
        expect(resisteAoEstado(f, 'sangrando')).toBe(true);
        expect(resisteAoEstado(f, 'lento')).toBe(false);
        expect(imuneAoEstado(fichaCom([], tipos({ estados: { queimado: 6 } })), 'queimado')).toBe(false);
    });
});

describe('contarGolpesInfinitos', () => {
    it('sem adaptacaoTipos, golpes vazios ou inválidos: false', () => {
        expect(contarGolpesInfinitos({ combate: {} }, [{ elemento: 'Fogo' }])).toBe(false);
        expect(contarGolpesInfinitos(fichaCom(['resistencia'], tipos()), [])).toBe(false);
        expect(contarGolpesInfinitos(fichaCom(['resistencia'], tipos()), null)).toBe(false);
        expect(contarGolpesInfinitos(null, [{}])).toBe(false);
        expect(contarGolpesInfinitos({}, [{}])).toBe(false);
    });
    it('soma por chave e o total', () => {
        const f = fichaCom(['resistencia'], tipos());
        expect(contarGolpesInfinitos(f, [{ elemento: 'Fogo' }, { elemento: 'fogo' }, { elemento: null }, { elemento: 'Escuridão' }, null])).toBe(true);
        expect(f.combate.adaptacaoTipos.niveis).toEqual({ 'basicos:fogo': 2, 'fisico:fisico': 2, 'primordiais:trevas': 1 });
        expect(f.combate.adaptacaoTipos.total).toBe(5);
        contarGolpesInfinitos(f, [{ elemento: 'Fogo' }]);
        expect(f.combate.adaptacaoTipos.niveis['basicos:fogo']).toBe(3);
        expect(f.combate.adaptacaoTipos.total).toBe(6);
    });
    it('contagem tem teto de 9999 por chave', () => {
        const f = fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 9999 } }));
        contarGolpesInfinitos(f, [{ elemento: 'Fogo' }]);
        expect(f.combate.adaptacaoTipos.niveis['basicos:fogo']).toBe(9999);
    });
});

describe('contarEstadosEQueda', () => {
    const base = (ids, dados = {}) => fichaCom(ids, tipos(dados));
    it('sem adaptacaoTipos: [] e não cria nada', () => {
        const f = fichaCom(['resistencia']);
        expect(contarEstadosEQueda(f, { condicoes: [{ id: 'queimado', stacks: 1 }] })).toEqual([]);
        expect(f.combate.adaptacaoTipos).toBeUndefined();
        expect(contarEstadosEQueda(null)).toEqual([]);
        expect(contarEstadosEQueda({})).toEqual([]);
    });
    it('cada condição nova conta 1 e a foto é guardada', () => {
        const f = base(['resistencia']);
        contarEstadosEQueda(f, { condicoes: [{ id: 'queimado', stacks: 2 }, { id: 'lento', stacks: 1 }] });
        expect(f.combate.adaptacaoTipos.estados).toEqual({ queimado: 1, lento: 1 });
        expect(f.combate.adaptacaoTipos.fotoEstados).toEqual({ queimado: 2, lento: 1 });
    });
    it('mesma foto: não reconta (idempotente)', () => {
        const f = base(['resistencia']);
        const c = [{ id: 'queimado', stacks: 2 }];
        contarEstadosEQueda(f, { condicoes: c });
        contarEstadosEQueda(f, { condicoes: c });
        contarEstadosEQueda(f, { condicoes: c });
        expect(f.combate.adaptacaoTipos.estados).toEqual({ queimado: 1 });
    });
    it('subida de stacks conta mais uma aplicação; descida não', () => {
        const f = base(['resistencia']);
        contarEstadosEQueda(f, { condicoes: [{ id: 'queimado', stacks: 1 }] });
        contarEstadosEQueda(f, { condicoes: [{ id: 'queimado', stacks: 3 }] });
        expect(f.combate.adaptacaoTipos.estados.queimado).toBe(2);
        contarEstadosEQueda(f, { condicoes: [{ id: 'queimado', stacks: 1 }] });
        expect(f.combate.adaptacaoTipos.estados.queimado).toBe(2);
        expect(f.combate.adaptacaoTipos.fotoEstados).toEqual({ queimado: 1 });
        contarEstadosEQueda(f, { condicoes: [] });
        expect(f.combate.adaptacaoTipos.fotoEstados).toEqual({});
        contarEstadosEQueda(f, { condicoes: [{ id: 'queimado', stacks: 1 }] });
        expect(f.combate.adaptacaoTipos.estados.queimado).toBe(3);
    });
    it('chega a 6 aplicações e fica imune (com coletarEfeitos)', () => {
        const f = base(['resistencia']);
        for (let i = 0; i < 6; i += 1) { contarEstadosEQueda(f, { condicoes: [{ id: 'queimado', stacks: 1 }] }); contarEstadosEQueda(f, { condicoes: [] }); }
        expect(f.combate.adaptacaoTipos.estados.queimado).toBe(6);
        expect(imuneAoEstado(f, 'queimado')).toBe(true);
    });
    it('sem resistencia nem queda: só atualiza a foto, não conta', () => {
        const f = base(['acerto']);
        contarEstadosEQueda(f, { condicoes: [{ id: 'queimado', stacks: 1 }] });
        expect(f.combate.adaptacaoTipos.estados).toBeUndefined();
        expect(f.combate.adaptacaoTipos.fotoEstados).toEqual({ queimado: 1 });
    });
    it('condições inválidas (sem id, null) são ignoradas; condicoes não-array não quebra', () => {
        const f = base(['resistencia']);
        expect(() => contarEstadosEQueda(f, { condicoes: [null, {}, { stacks: 3 }] })).not.toThrow();
        expect(() => contarEstadosEQueda(f, { condicoes: 'x' })).not.toThrow();
        expect(f.combate.adaptacaoTipos.estados).toBeUndefined();
    });
    it('queda: Vida 0 marca caido, imunes = elementos contados, imunesEstados = condições contadas; avisa', () => {
        const f = base(['queda'], { niveis: { 'basicos:fogo': 1, 'astrais:vida': 1 }, estados: { lento: 1 } });
        const t = contarEstadosEQueda(f, { condicoes: [], vidaAtual: 0 });
        expect(t).toHaveLength(1);
        expect(t[0]).toContain('2 elemento(s), 1 condição(ões)');
        const d = f.combate.adaptacaoTipos;
        expect(d.caido).toBe(true);
        expect(d.imunes).toEqual({ 'basicos:fogo': true, 'astrais:vida': true });
        expect(d.imunesEstados).toEqual({ lento: true });
        expect(resistenciaInfinita(f, 'Vida').percentual).toBe(100);
        expect(imuneAoEstado(f, 'lento')).toBe(true);
    });
    it('queda: condição aplicada no mesmo passo da queda também entra', () => {
        const f = base(['queda']);
        contarEstadosEQueda(f, { condicoes: [{ id: 'queimado', stacks: 1 }], vidaAtual: -10 });
        expect(f.combate.adaptacaoTipos.imunesEstados).toEqual({ queimado: true });
    });
    it('queda: já caído não reavisa; Vida volta > 0 e desmarca; cair de novo soma o que veio depois', () => {
        const f = base(['queda'], { niveis: { 'basicos:fogo': 1 } });
        contarEstadosEQueda(f, { vidaAtual: 0 });
        expect(contarEstadosEQueda(f, { vidaAtual: 0 })).toEqual([]);
        contarEstadosEQueda(f, { vidaAtual: 50 });
        expect(f.combate.adaptacaoTipos.caido).toBe(false);
        expect(f.combate.adaptacaoTipos.imunes).toEqual({ 'basicos:fogo': true });
        f.combate.adaptacaoTipos.niveis['avancados:gelo'] = 1;
        expect(contarEstadosEQueda(f, { vidaAtual: 0 })).toHaveLength(1);
        expect(f.combate.adaptacaoTipos.imunes).toEqual({ 'basicos:fogo': true, 'avancados:gelo': true });
    });
    it('queda desligada: Vida 0 não faz nada', () => {
        const f = base(['resistencia'], { niveis: { 'basicos:fogo': 1 } });
        expect(contarEstadosEQueda(f, { vidaAtual: 0 })).toEqual([]);
        expect(f.combate.adaptacaoTipos.caido).toBeUndefined();
        expect(f.combate.adaptacaoTipos.imunes).toBeUndefined();
    });
    it('Vida desconhecida (null, undefined, "", texto) não conta como queda', () => {
        [null, undefined, '', 'abc'].forEach((v) => {
            const f = base(['queda'], { niveis: { 'basicos:fogo': 1 } });
            expect(contarEstadosEQueda(f, { vidaAtual: v })).toEqual([]);
            expect(f.combate.adaptacaoTipos.caido).toBeUndefined();
        });
    });
    it('Vida "0" em texto conta como queda', () => {
        const f = base(['queda']);
        expect(contarEstadosEQueda(f, { vidaAtual: '0' })).toHaveLength(1);
    });
});

describe('análise da luta', () => {
    it('sem análise: null', () => {
        expect(analiseDaLuta({})).toBeNull();
        expect(analiseDaLuta(null)).toBeNull();
        expect(analiseDaLuta({ combate: { adaptacaoAnalise: { dificuldade: 0 } } })).toBeNull();
    });
    it('comecarAnalise valida e limita 1..99', () => {
        const f = {};
        expect(comecarAnalise(f, 0)).toBe(false);
        expect(comecarAnalise(f, -3)).toBe(false);
        expect(comecarAnalise(f, 'abc')).toBe(false);
        expect(comecarAnalise(f, NaN)).toBe(false);
        expect(comecarAnalise(null, 3)).toBe(false);
        expect(f.combate).toBeUndefined();
        expect(comecarAnalise(f, 3.9)).toBe(true);
        expect(f.combate.adaptacaoAnalise).toEqual({ dificuldade: 3, gastas: 0 });
        expect(comecarAnalise(f, 1000)).toBe(true);
        expect(f.combate.adaptacaoAnalise.dificuldade).toBe(99);
        expect(comecarAnalise(f, '2')).toBe(true);
        expect(analiseDaLuta(f)).toEqual({ dificuldade: 2, gastas: 0, concluida: false });
    });
    it('gasta uma a uma até concluir; depois devolve null', () => {
        const f = {};
        comecarAnalise(f, 2);
        expect(gastarAcaoNaAnalise(f)).toEqual({ concluida: false, gastas: 1, dificuldade: 2 });
        expect(gastarAcaoNaAnalise(f)).toEqual({ concluida: true, gastas: 2, dificuldade: 2 });
        expect(analiseDaLuta(f)).toEqual({ dificuldade: 2, gastas: 2, concluida: true });
        expect(gastarAcaoNaAnalise(f)).toBeNull();
        expect(f.combate.adaptacaoAnalise.gastas).toBe(2);
    });
    it('dificuldade 1 conclui na primeira', () => {
        const f = {};
        comecarAnalise(f, 1);
        expect(gastarAcaoNaAnalise(f).concluida).toBe(true);
    });
    it('sem análise: gastar devolve null', () => {
        expect(gastarAcaoNaAnalise({ combate: {} })).toBeNull();
    });
    it('gastas gravadas acima da dificuldade: concluída e limitada', () => {
        expect(analiseDaLuta({ combate: { adaptacaoAnalise: { dificuldade: 3, gastas: 7 } } })).toEqual({ dificuldade: 3, gastas: 3, concluida: true });
    });
    it('cancelarAnalise', () => {
        const f = {};
        expect(cancelarAnalise(f)).toBe(false);
        expect(cancelarAnalise(null)).toBe(false);
        comecarAnalise(f, 2);
        expect(cancelarAnalise(f)).toBe(true);
        expect(f.combate.adaptacaoAnalise).toBeUndefined();
        expect(cancelarAnalise(f)).toBe(false);
    });
});

describe('zerarAdaptacaoInfinita', () => {
    it('apaga a luta e a análise e só os campos infinitos de adaptacaoTipos', () => {
        const f = fichaCom(['acerto'], {
            adaptacaoInfinita: { turnos: 2 }, adaptacaoAnalise: { dificuldade: 2, gastas: 1 },
            adaptacaoTipos: { marco: 'k1', golpes: { fogo: 2 }, ultimo: { ts: 1, tipos: ['fogo'] }, fotoEstados: { lento: 1 }, caido: true, niveis: { 'basicos:fogo': 2 }, total: 2, estados: { lento: 1 }, imunes: { a: true }, imunesEstados: { lento: true } },
        });
        expect(zerarAdaptacaoInfinita(f)).toBe(true);
        expect(f.combate.adaptacaoInfinita).toBeUndefined();
        expect(f.combate.adaptacaoAnalise).toBeUndefined();
        expect(f.combate.adaptacaoTipos).toEqual({ marco: 'k1', golpes: { fogo: 2 }, ultimo: { ts: 1, tipos: ['fogo'] }, fotoEstados: { lento: 1 }, caido: true });
        expect(f.combate.adaptacaoRegras).toEqual({ acerto: true });
        CAMPOS_INFINITOS_EM_TIPOS.forEach(k => expect(f.combate.adaptacaoTipos[k]).toBeUndefined());
    });
    it('nada para zerar: false (e segunda chamada false)', () => {
        const f = fichaCom(['acerto'], { adaptacaoTipos: { marco: 'k1' } });
        expect(zerarAdaptacaoInfinita(f)).toBe(false);
        expect(zerarAdaptacaoInfinita(null)).toBe(false);
        expect(zerarAdaptacaoInfinita({})).toBe(false);
        const g = fichaCom([], { adaptacaoInfinita: {} });
        expect(zerarAdaptacaoInfinita(g)).toBe(true);
        expect(zerarAdaptacaoInfinita(g)).toBe(false);
    });
    it('só total presente em adaptacaoTipos já conta como "tinha"', () => {
        const f = fichaCom([], { adaptacaoTipos: { marco: 'k1', total: 0 } });
        expect(zerarAdaptacaoInfinita(f)).toBe(true);
        expect(f.combate.adaptacaoTipos).toEqual({ marco: 'k1' });
    });
});

describe('resumoDaAdaptacaoInfinita e rotuloDaChave', () => {
    it('ficha vazia: tudo zerado', () => {
        expect(resumoDaAdaptacaoInfinita({})).toEqual({ elementos: [], estados: [], turnos: 0, atingido: 0, imunesDot: [], dot: {}, imunesQueda: [], caido: false });
        expect(resumoDaAdaptacaoInfinita(null).elementos).toEqual([]);
    });
    it('estado, faltam e ordem por golpes', () => {
        const f = fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 1, 'primordiais:trevas': 4, 'basicos:raio': 4, 'absolutos:cosmos': 6, 'astrais:vida': 2, 'basicos:agua': 0 } }));
        const r = resumoDaAdaptacaoInfinita(f);
        const por = Object.fromEntries(r.elementos.map(e => [e.chave, e]));
        expect(por['basicos:fogo']).toMatchObject({ estado: 'contando', faltam: 1, golpes: 1 });
        expect(por['primordiais:trevas']).toMatchObject({ estado: 'resistente', faltam: 1 });
        expect(por['basicos:raio']).toMatchObject({ estado: 'imune', faltam: null });
        expect(por['absolutos:cosmos']).toMatchObject({ estado: 'resistente', faltam: null });
        expect(por['astrais:vida']).toMatchObject({ estado: 'contando', faltam: null, linha: null });
        expect(por['basicos:agua']).toBeUndefined();
        expect(r.elementos[0].chave).toBe('absolutos:cosmos');
        for (let i = 1; i < r.elementos.length; i += 1) expect(r.elementos[i - 1].golpes).toBeGreaterThanOrEqual(r.elementos[i].golpes);
    });
    it('imune pela queda aparece como imune mesmo com 0 golpes? só se estiver em niveis', () => {
        const f = fichaCom(['queda'], tipos({ niveis: { 'astrais:vida': 1 }, imunes: { 'astrais:vida': true } }));
        expect(resumoDaAdaptacaoInfinita(f).elementos[0]).toMatchObject({ chave: 'astrais:vida', estado: 'imune' });
    });
    it('estados com nomeDoEstado, turnos, atingido, dot, imunes e caido', () => {
        const f = fichaCom(['resistencia'], { ...tipos({ estados: { queimado: 3, lento: 5, x: 0 }, imunesEstados: { lento: true }, caido: true }), adaptacaoInfinita: { turnos: 4, atingido: 2, dot: { queimado: 1 }, imuneDot: { sangrando: true } } });
        const r = resumoDaAdaptacaoInfinita(f, id => id.toUpperCase());
        expect(r.estados).toEqual([{ id: 'lento', rotulo: 'LENTO', vezes: 5 }, { id: 'queimado', rotulo: 'QUEIMADO', vezes: 3 }]);
        expect(r).toMatchObject({ turnos: 4, atingido: 2, dot: { queimado: 1 }, imunesDot: ['sangrando'], imunesQueda: ['lento'], caido: true });
    });
    it('rotuloDaChave', () => {
        expect(rotuloDaChave('fisico:fisico')).toBe('Físico (ataques básicos)');
        expect(rotuloDaChave('basicos:fogo')).toBe('Fogo');
        expect(rotuloDaChave('basicos_verdadeiros:fogo')).toBe('Fogo Verdadeiro');
        expect(rotuloDaChave('avancados_verdadeiros:gelo')).toMatch(/Verdadeiro$/);
        expect(rotuloDaChave('primordiais:ether')).toBe('Éter');
        expect(rotuloDaChave('outro:plasma_azul')).toBe('Plasma azul');
        expect(() => rotuloDaChave(null)).not.toThrow();
        expect(() => rotuloDaChave('')).not.toThrow();
    });
});

describe('Adaptação por tipo leva o elemento e conta o nível (core/adaptacaoTipo.js)', () => {
    let n = 0;
    const dano = (extra = {}) => { n += 1; return { tipo: 'dano', _chave: `k${String(1000 + n)}`, ts: 5000 + n, nome: 'Vilao', alvoNome: 'Heroi', ...extra }; };
    it('golpesRecebidos carrega o elemento ("" sem elemento)', () => {
        const a = dano({ elemento: 'Fogo Verdadeiro' });
        const b = dano({ elemento: undefined });
        const g = golpesRecebidos([a, b], [a._chave, b._chave], 'Heroi');
        expect(g.map(x => x.elemento)).toEqual(['Fogo Verdadeiro', '']);
    });
    it('com regra de contagem: niveis, total e ultimo.nivel', () => {
        const f = fichaCom(['resistencia'], tipos());
        const a = dano({ elemento: 'Fogo Verdadeiro' });
        const b = dano({ elemento: 'Escuridão' });
        const golpes = golpesRecebidos([a, b], [a._chave, b._chave], 'Heroi');
        expect(registrarGolpesRecebidos(f, golpes)).toBe(true);
        const d = f.combate.adaptacaoTipos;
        expect(d.niveis).toEqual({ 'basicos_verdadeiros:fogo': 1, 'primordiais:trevas': 1 });
        expect(d.total).toBe(2);
        expect(d.ultimo.nivel).toBe('primordiais:trevas');
        // O mesmo golpe nunca conta duas vezes.
        registrarGolpesRecebidos(f, golpes);
        expect(d.total).toBe(2);
    });
    it('regra ca também conta o total', () => {
        const f = fichaCom(['ca'], tipos());
        registrarGolpesRecebidos(f, golpesRecebidos([dano({ elemento: 'Raio' })], [`k${1000 + n}`], 'Heroi'));
        expect(f.combate.adaptacaoTipos.total).toBe(1);
    });
    it('sem regra de contagem: nem niveis, nem total, nem ultimo.nivel', () => {
        const f = fichaCom(['acerto'], tipos());
        const a = dano({ elemento: 'Fogo' });
        registrarGolpesRecebidos(f, golpesRecebidos([a], [a._chave], 'Heroi'));
        const d = f.combate.adaptacaoTipos;
        expect(d.golpes).toEqual({ fogo: 1 });
        expect(d.niveis).toBeUndefined();
        expect(d.total).toBeUndefined();
        expect(d.ultimo).not.toHaveProperty('nivel');
    });
    it('fichaSemContarOGolpe desconta o nível do golpe que está sendo recebido, sem mutar a original', () => {
        const f = fichaCom(['resistencia'], tipos({ golpes: { fogo: 2 }, niveis: { 'basicos:fogo': 2, 'basicos:raio': 3 }, ultimo: { ts: 77, tipos: ['fogo'], nivel: 'basicos:fogo' } }));
        expect(resistenciaInfinita(f, 'Fogo').percentual).toBe(50);
        const sem = fichaSemContarOGolpe(f, { ts: 77 });
        expect(sem.combate.adaptacaoTipos.niveis).toEqual({ 'basicos:fogo': 1, 'basicos:raio': 3 });
        expect(sem.combate.adaptacaoTipos.golpes).toEqual({ fogo: 1 });
        expect(f.combate.adaptacaoTipos.niveis['basicos:fogo']).toBe(2);
        expect(resistenciaInfinita(sem, 'Fogo')).toBeNull();
    });
    it('fichaSemContarOGolpe: outro ts, sem nivel ou niveis ausentes não mexe nos niveis', () => {
        const f = fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 2 }, ultimo: { ts: 77, tipos: ['fogo'], nivel: 'basicos:fogo' } }));
        expect(fichaSemContarOGolpe(f, { ts: 78 })).toBe(f);
        const semNivel = fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 2 }, ultimo: { ts: 77, tipos: ['fogo'] } }));
        expect(fichaSemContarOGolpe(semNivel, { ts: 77 }).combate.adaptacaoTipos.niveis).toEqual({ 'basicos:fogo': 2 });
        const semNiveis = fichaCom(['resistencia'], tipos({ ultimo: { ts: 77, tipos: ['fogo'], nivel: 'basicos:fogo' } }));
        expect(fichaSemContarOGolpe(semNiveis, { ts: 77 }).combate.adaptacaoTipos.niveis).toBeUndefined();
    });
    it('fichaSemContarOGolpe nunca deixa negativo', () => {
        const f = fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 0 }, ultimo: { ts: 9, tipos: [], nivel: 'basicos:fogo' } }));
        expect(fichaSemContarOGolpe(f, { ts: 9 }).combate.adaptacaoTipos.niveis['basicos:fogo']).toBe(0);
    });
});

describe('getPassosReducaoDano: passo da Adaptação Infinita', () => {
    it('Resistente 50% e Imune 100% entram com origem adaptacao', () => {
        const res = getPassosReducaoDano(fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 2 } })), 'Fogo', 'Fogo');
        expect(res).toContainEqual(expect.objectContaining({ origem: 'adaptacao', percentual: 50 }));
        const imu = getPassosReducaoDano(fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 4 } })), 'Fogo', 'Fogo');
        expect(imu).toContainEqual(expect.objectContaining({ origem: 'adaptacao', percentual: 100 }));
        expect(aplicarReducoesSequenciais(1000, imu).final).toBe(0);
        expect(aplicarReducoesSequenciais(1000, res).final).toBe(500);
    });
    it('golpe sem elemento (null) usa a contagem de físico', () => {
        const p = getPassosReducaoDano(fichaCom(['resistencia'], tipos({ niveis: { 'fisico:fisico': 4 } })), null, '');
        expect(p).toContainEqual(expect.objectContaining({ origem: 'adaptacao', percentual: 100 }));
    });
    it('sem regra ou elemento diferente: sem o passo', () => {
        expect(getPassosReducaoDano(fichaCom([], tipos({ niveis: { 'basicos:fogo': 4 } })), 'Fogo', 'Fogo').some(p => String(p.nome).includes('Infinita'))).toBe(false);
        expect(getPassosReducaoDano(fichaCom(['resistencia'], tipos({ niveis: { 'basicos:fogo': 4 } })), 'Raio', 'Raio').some(p => String(p.nome).includes('Infinita'))).toBe(false);
    });
    it('Dano Verdadeiro ignora a Adaptação Infinita', () => {
        const p = getPassosReducaoDano(fichaCom(['resistencia'], tipos({ niveis: { 'fisico:fisico': 4 } })), true, '');
        expect(p.some(x => String(x.nome).includes('Infinita'))).toBe(false);
    });
    it('queda: imune a um elemento já usado', () => {
        const p = getPassosReducaoDano(fichaCom(['queda'], tipos({ imunes: { 'astrais:vida': true } })), 'Vida', 'Vida');
        expect(p).toContainEqual(expect.objectContaining({ origem: 'adaptacao', percentual: 100 }));
    });
});

describe('abasSexta: classificacao traz o resumo com uma regra ligada', () => {
    const est = (f) => ({ meuNome: 'Ana', isMestre: false, minhaFicha: f, personagens: {} });
    it('com regras: adaptacaoInfinita com regras, turnos, elementos e condições', async () => {
        const f = { bio: {}, vida: { base: 1, atual: 1 }, poderes: [], inventario: [], ataquesElementais: [], combate: { adaptacaoRegras: { acerto: true, resistencia: true }, adaptacaoInfinita: { turnos: 2 }, adaptacaoTipos: { marco: 'k', niveis: { 'basicos:fogo': 2 }, estados: { queimado: 3 } } } };
        const r = await executarLerAba({ aba: 'classificacao' }, est(f));
        expect(r.erro).toBeUndefined();
        const ai = r.conteudo.adaptacaoInfinita;
        expect(ai).toBeTruthy();
        expect(ai.regras.sort()).toEqual(['acerto', 'resistencia']);
        expect(ai.turnos).toBe(2);
        expect(ai.elementos).toEqual(['Fogo: resistente (2)']);
        expect(ai.condicoes).toEqual(['Queimado: 3x']);
    });
    it('sem regras: sem adaptacaoInfinita', async () => {
        const f = { bio: {}, vida: { base: 1, atual: 1 }, poderes: [], inventario: [], ataquesElementais: [], combate: {} };
        const r = await executarLerAba({ aba: 'classificacao' }, est(f));
        expect(r.conteudo.adaptacaoInfinita).toBeUndefined();
    });
});

describe('estadoDaLuta', () => {
    it('objeto seguro', () => {
        expect(estadoDaLuta(null)).toEqual({});
        expect(estadoDaLuta({ combate: { adaptacaoInfinita: [1] } })).toEqual({});
        expect(estadoDaLuta({ combate: { adaptacaoInfinita: { turnos: 1 } } })).toEqual({ turnos: 1 });
    });
});

describe('portador que converte o elemento recebido (converter_elemento)', () => {
    // A contagem usa o elemento ORIGINAL do Feed (golpesRecebidos > elemento) e core/converterElemento.js diz que a Adaptação por tipo
    // "continua olhando o elemento original". A Adaptação Infinita deveria proteger contra o elemento que ela contou.
    const conv = (escopo) => ({ atributo: 'converter_elemento', propriedade: 'base', valor: 1, escopo });
    const comConversor = (niveis) => fichaCom(['resistencia'], tipos({ niveis }), { poderes: [{ id: 'pc', nome: 'Conversor', ativa: true, efeitos: [conv('agua')] }] });
    it('4 golpes de Fogo contados: um golpe de Fogo (convertido em Água) fica Imune', () => {
        const p = getPassosReducaoDano(comConversor({ 'basicos:fogo': 4 }), 'Fogo', 'Fogo');
        expect(p).toContainEqual(expect.objectContaining({ origem: 'adaptacao', percentual: 100 }));
    });
});

// +8 literal no total: o Acerto e a CA sobem exatamente 8 por turno (fora da redução).
import { calcularCA, calcularAcerto } from './engine.js';
describe('+8 literal no Acerto e na CA', () => {
    it('calcularCA de Resistência sobe 8 por turno atingido', () => {
        const base = fichaCom(['ca'], { adaptacaoInfinita: { atingido: 0 } });
        const com = fichaCom(['ca'], { adaptacaoInfinita: { atingido: 2 } });
        expect(calcularCA(com, 'resistencia') - calcularCA(base, 'resistencia')).toBe(16);
        expect(calcularCA(com, 'evasiva') - calcularCA(base, 'evasiva')).toBe(0);
    });
    it('calcularAcerto sobe 8 por turno (no bônus e no total)', () => {
        const args = (f) => ({ qD: 0, fD: 20, prof: 0, usarProf: false, bonus: 0, sels: ['forca'], minhaFicha: f, itensEquipados: [] });
        const sem = calcularAcerto(args(fichaCom(['acerto'], { adaptacaoInfinita: { turnos: 0 } })));
        const com = calcularAcerto(args(fichaCom(['acerto'], { adaptacaoInfinita: { turnos: 3 } })));
        expect(com.acertoBonus - sem.acertoBonus).toBe(24);
        expect(com.acertoTotal - sem.acertoTotal).toBe(24);
    });
});
