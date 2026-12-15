import { describe, it, expect, beforeEach } from 'vitest';
import useStore, { fichaPadrao } from './useStore';

const clone = (x) => JSON.parse(JSON.stringify(x));
const S = () => useStore.getState();
const carregar = (dados, dono) => { S().carregarDadosFicha(dados, dono); return S().minhaFicha; };
const combateSujo = () => ({
    usosPoderes: { p1: { n: 3, cena: 'c9' } }, recargasHab: { x: 2 },
    fadigaTurnos: 7, fadigaExtra: 4, adaptacaoLigada: true, adaptacaoTurnos: 5, furiaMax: 9,
    leis: [{ id: 'l1' }], copias: [{ id: 'c1' }],
});
const prepararHeroi = () => {
    S().setMeuNome('');
    S().setMinhaFicha(clone(fichaPadrao));
    S().carregarDadosFicha({ nome: 'Heroi', combate: combateSujo() }, 'Heroi');
};

describe('carregarDadosFicha: combate ao carregar ficha de OUTRO dono sem combate', () => {
    beforeEach(() => { prepararHeroi(); });

    it('pre-condicao: Heroi tem combate sujo e fichaDono = Heroi', () => {
        expect(S().fichaDono).toBe('Heroi');
        expect(S().minhaFicha.combate.fadigaTurnos).toBe(7);
    });
    it('outro dono sem combate: volta ao padrao, sem vazar usosPoderes/recargasHab/fadiga', () => {
        const f = carregar({ nome: 'Aliado' }, 'Aliado');
        expect(f.combate).toEqual(fichaPadrao.combate);
        expect(f.combate).not.toHaveProperty('usosPoderes');
        expect(f.combate).not.toHaveProperty('recargasHab');
        expect(f.combate.fadigaTurnos).toBe(0);
        expect(f.combate.fadigaExtra).toBe(0);
        expect(f.combate.adaptacaoLigada).toBe(false);
        expect(f.combate.leis).toEqual([]);
        expect(f.combate.copias).toEqual([]);
        expect(S().fichaDono).toBe('Aliado');
    });
    it('o combate restaurado e uma copia nova, nao compartilhada com fichaPadrao.combate', () => {
        const f = carregar({ nome: 'Aliado' }, 'Aliado');
        expect(f.combate).not.toBe(fichaPadrao.combate);
        expect(f.combate.leis).not.toBe(fichaPadrao.combate.leis);
        S().updateFicha((x) => { x.combate.fadigaTurnos = 11; x.combate.leis.push({ id: 'z' }); x.combate.usosPoderes = { a: 1 }; });
        expect(fichaPadrao.combate.fadigaTurnos).toBe(0);
        expect(fichaPadrao.combate.leis).toEqual([]);
        expect(fichaPadrao.combate).not.toHaveProperty('usosPoderes');
    });
    it('duas trocas seguidas geram objetos distintos', () => {
        const a = carregar({ nome: 'A' }, 'Aliado').combate;
        const b = carregar({ nome: 'B' }, 'Outro').combate;
        expect(a).not.toBe(b);
        expect(b).toEqual(fichaPadrao.combate);
    });
    it('outro dono COM combate: substitui (mescla com padrao), sem herdar chaves do anterior', () => {
        const f = carregar({ nome: 'Aliado', combate: { fadigaTurnos: 2 } }, 'Aliado');
        expect(f.combate).toEqual({ ...fichaPadrao.combate, fadigaTurnos: 2 });
        expect(f.combate).not.toHaveProperty('usosPoderes');
    });
    it('combate vazio {} e truthy: mescla com padrao (nao herda)', () => {
        const f = carregar({ nome: 'Aliado', combate: {} }, 'Aliado');
        expect(f.combate).toEqual(fichaPadrao.combate);
    });
    it('dados null: nao faz nada', () => {
        S().carregarDadosFicha(null, 'Aliado');
        expect(S().fichaDono).toBe('Heroi');
        expect(S().minhaFicha.combate.fadigaTurnos).toBe(7);
    });
});

describe('carregarDadosFicha: mesmo dono ou fichaDono vazio mantem combate', () => {
    beforeEach(() => { prepararHeroi(); });

    it('mesmo dono, payload parcial sem combate: combate em memoria permanece', () => {
        const f = carregar({ nome: 'Heroi', iniciativa: 3 }, 'Heroi');
        expect(f.combate.fadigaTurnos).toBe(7);
        expect(f.combate.usosPoderes).toEqual({ p1: { n: 3, cena: 'c9' } });
        expect(f.combate.recargasHab).toEqual({ x: 2 });
    });
    it('mesmo dono com combate: substitui por padrao + payload (descarta o antigo)', () => {
        const f = carregar({ nome: 'Heroi', combate: { fadigaTurnos: 1 } }, 'Heroi');
        expect(f.combate).toEqual({ ...fichaPadrao.combate, fadigaTurnos: 1 });
    });
    it('fichaDono vazio (ficha anonima em memoria): combate fica', () => {
        useStore.setState({ fichaDono: '' });
        const f = carregar({ nome: 'Aliado' }, 'Aliado');
        expect(f.combate.fadigaTurnos).toBe(7);
        expect(S().fichaDono).toBe('Aliado');
    });
    it('sem dono e sem meuNome: nada muda no combate e fichaDono segue', () => {
        useStore.setState({ fichaDono: 'Heroi', meuNome: '' });
        const f = carregar({ nome: 'X' });
        expect(f.combate.fadigaTurnos).toBe(7);
        expect(S().fichaDono).toBe('Heroi');
    });
});

describe('carregarDadosFicha: dono omitido usa meuNome', () => {
    beforeEach(() => { prepararHeroi(); });

    it('meuNome diferente de fichaDono, sem dono: reseta combate', () => {
        useStore.setState({ meuNome: 'Aliado' });
        const f = carregar({ nome: 'Aliado' });
        expect(f.combate).toEqual(fichaPadrao.combate);
        expect(S().fichaDono).toBe('Aliado');
    });
    it('meuNome igual a fichaDono, sem dono: mantem combate', () => {
        useStore.setState({ meuNome: 'Heroi' });
        const f = carregar({ nome: 'Heroi' });
        expect(f.combate.fadigaTurnos).toBe(7);
    });
    it('argumento dono prevalece sobre meuNome', () => {
        useStore.setState({ meuNome: 'Heroi' });
        const f = carregar({ nome: 'Aliado' }, 'Aliado');
        expect(f.combate).toEqual(fichaPadrao.combate);
    });
});

describe('apos setMeuNome para outro nome (fichaDono vira vazio)', () => {
    beforeEach(() => { prepararHeroi(); });

    it('setMeuNome descarta a ficha; carga sem combate fica com padrao', () => {
        S().setMeuNome('Aliado');
        expect(S().fichaDono).toBe('');
        expect(S().minhaFicha.combate).toEqual(fichaPadrao.combate);
        const f = carregar({ nome: 'Aliado' });
        expect(f.combate).toEqual(fichaPadrao.combate);
        expect(f.combate).not.toHaveProperty('usosPoderes');
        expect(S().fichaDono).toBe('Aliado');
    });
    it('setMeuNome para o mesmo nome nao descarta', () => {
        S().setMeuNome('Heroi');
        expect(S().fichaDono).toBe('Heroi');
        expect(S().minhaFicha.combate.fadigaTurnos).toBe(7);
    });
    it('apos setMeuNome, a ficha descartada nao e a mesma referencia que fichaPadrao', () => {
        S().setMeuNome('Aliado');
        expect(S().minhaFicha.combate).not.toBe(fichaPadrao.combate);
    });
});

describe('fluxo de rollback (TrocaRapidaMestre): carregar B e recarregar A', () => {
    beforeEach(() => { prepararHeroi(); });

    it('A -> B (sem combate) -> A (ficha completa com combate): A volta integro', () => {
        const fichaA = clone(S().minhaFicha);
        S().resetFicha();
        S().setMeuNome('Aliado');
        const b = carregar({ nome: 'Aliado' }, 'Aliado');
        expect(b.combate).toEqual(fichaPadrao.combate);
        S().setMeuNome('Heroi');
        const a = carregar(clone(fichaA), 'Heroi');
        expect(a.combate).toEqual(fichaA.combate);
        expect(a.combate.usosPoderes).toEqual({ p1: { n: 3, cena: 'c9' } });
        expect(S().fichaDono).toBe('Heroi');
    });
    it('rollback direto sem setMeuNome entre as cargas: A restaurado e B nao vaza', () => {
        const fichaA = clone(S().minhaFicha);
        carregar({ nome: 'Aliado', combate: { fadigaTurnos: 1, usosPoderes: { b: { n: 1 } } } }, 'Aliado');
        const a = carregar(clone(fichaA), 'Heroi');
        expect(a.combate.usosPoderes).toEqual({ p1: { n: 3, cena: 'c9' } });
        expect(a.combate.fadigaTurnos).toBe(7);
    });
    it('rollback com ficha de A sem combate: A fica com padrao (nao herda de B)', () => {
        carregar({ nome: 'Aliado', combate: { fadigaTurnos: 4, usosPoderes: { b: { n: 1 } } } }, 'Aliado');
        const a = carregar({ nome: 'Heroi' }, 'Heroi');
        expect(a.combate).toEqual(fichaPadrao.combate);
    });
});

describe('migracao de poder.habilidades com combate resetado', () => {
    beforeEach(() => { prepararHeroi(); });
    const poderLegado = () => ({ id: 7, nome: 'Olho', categoria: 'ocular', ativa: true,
        habilidades: [{ id: 'h1', nome: 'Limbo', descricao: '', tipo: 'acao', usosMax: 2, recargaTurnos: 3 }] });

    it('outro dono sem combate + poder legado: migra sem lancar e sem vazar contadores do anterior', () => {
        let f;
        expect(() => { f = carregar({ nome: 'Aliado', poderes: [poderLegado()] }, 'Aliado'); }).not.toThrow();
        expect(f.poderes.map(p => p.id)).toEqual([7, 'hbm_7_h1']);
        expect(f.poderes[0]).not.toHaveProperty('habilidades');
        expect(f.combate).toEqual(fichaPadrao.combate);
        expect(f.combate.usosPoderes || {}).toEqual({});
    });
    it('outro dono com combate legado: contadores migram para usosPoderes (hab_ -> hbm_)', () => {
        const f = carregar({ nome: 'Aliado', poderes: [poderLegado()],
            combate: { usosPoderes: { hab_7_h1: { n: 1, cena: 'c1' } }, recargasHab: { hab_7_h1: 2 } } }, 'Aliado');
        expect(f.combate.usosPoderes).toEqual({ hbm_7_h1: { n: 1, cena: 'c1' } });
        expect(f.combate).not.toHaveProperty('recargasHab');
        expect(f.poderes[1].recargaRestante).toBe(2);
        expect(f.combate.fadigaTurnos).toBe(0);
    });
    it('mesmo dono sem combate + poder legado: migra e mantem o combate em memoria', () => {
        const f = carregar({ nome: 'Heroi', poderes: [poderLegado()] }, 'Heroi');
        expect(f.poderes.map(p => p.id)).toEqual([7, 'hbm_7_h1']);
        expect(f.combate.fadigaTurnos).toBe(7);
        expect(f.combate.usosPoderes).toEqual({ p1: { n: 3, cena: 'c9' } });
    });
});
