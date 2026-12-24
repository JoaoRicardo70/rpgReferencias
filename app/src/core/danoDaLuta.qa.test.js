import { describe, it, expect } from 'vitest';
import { registrarDanoDaLuta, zerarDanoDaLuta, danoDaLuta, CAMINHO_DANO_DA_LUTA } from './danoDaLuta';
import { aplicarDanoNaVida } from './danoVida';
import { dispararEventoNaFicha, camposParaGravar, camposDeGatilhosAlterados } from './gatilhosAplicar';
import { getVidaMaxBrutaNpc } from './gavetaNpc';
import { coletarGatilhos, normalizarGatilhos, descreverAcaoGatilho } from './gatilhos';

const VIDA = 1000000000;
const vital = (base, atual = base) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', regeneracao: 0 });
const CURA = (valor = 50) => ({ tipo: 'curar', modo: 'percDanoDaLuta', valor });
const gat = (acoes, evento = 'fimDeLuta') => ({ id: 'g1', nome: 'Recompor', evento: { tipo: evento }, acoes });
const ficha = (acoes = [CURA()], extra = {}) => ({
    iniciativa: 10, vida: vital(VIDA), mana: vital(1000000), aura: vital(1000000), chakra: vital(1000000), corpo: vital(1000000),
    poderes: acoes ? [{ id: 'p', nome: 'Poder', ativa: true, gatilhos: [gat(acoes)] }] : [], inventario: [], passivas: [], combate: {}, ...extra,
});
const reg = (f, n = 100) => registrarDanoDaLuta(f, n, coletarGatilhos(f));

describe('registrarDanoDaLuta', () => {
    it('soma em quem tem o gatilho, em combate', () => {
        const f = ficha();
        expect(reg(f, 100)).toBe(true);
        reg(f, 50);
        expect(f.combate.danoDaLuta).toBe(150);
    });
    it('dentro de tabela e de escolha', () => {
        const tabela = { tipo: 'rolarTabela', dado: '1d4', resultados: [{ ate: 4, texto: 't', acoes: [CURA()] }] };
        const escolha = { tipo: 'pedirEscolha', pergunta: '?', opcoes: [{ texto: 'a', acoes: [{ tipo: 'limparCondicoes' }] }, { texto: 'b', acoes: [CURA()] }] };
        [tabela, escolha].forEach((a) => {
            const f = ficha([a]);
            expect(coletarGatilhos(f)).toHaveLength(1);
            expect(reg(f)).toBe(true);
        });
    });
    it('sem o gatilho, fora de combate, sem perda ou sem ficha: nada', () => {
        [ficha([{ tipo: 'curar', modo: 'percMax', valor: 10 }]), ficha(null), ficha([CURA()], { iniciativa: 0 })].forEach((f) => {
            expect(reg(f)).toBe(false);
            expect(f.combate.danoDaLuta).toBeUndefined();
        });
        [0, -5, NaN, undefined].forEach(n => expect(reg(ficha(), n === undefined ? 0 : n)).toBe(false));
        expect(registrarDanoDaLuta(null, 5, [])).toBe(false);
    });
    it('cria combate se faltar; zerar e leitura tolerantes', () => {
        const f = ficha(); delete f.combate;
        reg(f, 7);
        expect(danoDaLuta(f)).toBe(7);
        expect(zerarDanoDaLuta(f)).toBe(true);
        expect(zerarDanoDaLuta(f)).toBe(false);
        expect(zerarDanoDaLuta(null)).toBe(false);
        expect(danoDaLuta({ combate: { danoDaLuta: -3 } })).toBe(0);
        expect(danoDaLuta({ combate: { danoDaLuta: 'x' } })).toBe(0);
    });
});

describe('aplicarDanoNaVida', () => {
    it('soma a Vida perdida e devolve o caminho para gravar em outra ficha', () => {
        const f = ficha();
        const r = aplicarDanoNaVida(f, 1000, { nome: 'Vilao' });
        expect(danoDaLuta(f)).toBe(VIDA - f.vida.atual);
        expect(danoDaLuta(f)).toBeGreaterThan(0);
        expect(r.caminhos).toContain(CAMINHO_DANO_DA_LUTA);
        expect(camposParaGravar(f, r.caminhos)[CAMINHO_DANO_DA_LUTA]).toBe(f.combate.danoDaLuta);
    });
    it('nao conta dano em si, golpe anulado, imunidade total nem o excesso alem da Vida', () => {
        const emSi = ficha(); aplicarDanoNaVida(emSi, 1000, { autoInfligido: true });
        expect(danoDaLuta(emSi)).toBe(0);
        const anulado = ficha([CURA()], {});
        anulado.poderes.push({ id: 'n', nome: 'Negar', ativa: true, gatilhos: [gat([{ tipo: 'anularDano' }], 'danoQueZeraria')] });
        const r = aplicarDanoNaVida(anulado, 5000000, {});
        expect(anulado.vida.atual).toBe(VIDA);
        expect(danoDaLuta(anulado)).toBe(0);
        expect(r.caminhos).not.toContain(CAMINHO_DANO_DA_LUTA);
        const god = ficha([CURA()], { combate: { imunidadeTotal: { turnosRestantes: 1 } } }); aplicarDanoNaVida(god, 1000, {});
        expect(danoDaLuta(god)).toBe(0);
        const morto = ficha(); aplicarDanoNaVida(morto, 9e9, {});
        expect(danoDaLuta(morto)).toBe(VIDA);
    });
});

describe('inicio e fim de luta', () => {
    const ferida = () => ficha([CURA(50)], { vida: vital(VIDA, VIDA - 400000000), combate: { danoDaLuta: 400000000 } });
    it('fimDeLuta cura a % e zera, gravando null na outra ficha', () => {
        const f = ferida();
        const r = dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, { nome: 'Vilao' });
        expect(f.vida.atual).toBe(VIDA - 200000000);
        expect(danoDaLuta(f)).toBe(0);
        expect(r.caminhos).toContain(CAMINHO_DANO_DA_LUTA);
        expect(camposParaGravar(f, r.caminhos)[CAMINHO_DANO_DA_LUTA]).toBeNull();
        expect(r.textos.join(' ')).toContain('curou 200.000');
    });
    it('sem dano: nao cura nada', () => {
        const f = ficha([CURA(50)], { vida: vital(VIDA, VIDA / 2) });
        const r = dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, {});
        expect(f.vida.atual).toBe(VIDA / 2);
        expect(r.textos.join(' ')).not.toContain('curou');
    });
    it('a cura nao passa do maximo', () => {
        const max = getVidaMaxBrutaNpc(ficha());
        const f = ficha([CURA(500)], { vida: vital(VIDA, max - 1000), combate: { danoDaLuta: 400000000 } });
        dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, {});
        expect(f.vida.atual).toBe(max);
    });
    it('inicioDeLuta zera', () => {
        const f = ferida();
        const r = dispararEventoNaFicha(f, { tipo: 'inicioDeLuta' }, {});
        expect(danoDaLuta(f)).toBe(0);
        expect(r.caminhos).toContain(CAMINHO_DANO_DA_LUTA);
    });
    it('camposDeGatilhosAlterados leva o contador (e null quando some)', () => {
        const antes = ficha();
        const depois = ficha([CURA()], { combate: { danoDaLuta: 9 } });
        expect(camposDeGatilhosAlterados(antes, depois)[CAMINHO_DANO_DA_LUTA]).toBe(9);
        expect(camposDeGatilhosAlterados(depois, antes)[CAMINHO_DANO_DA_LUTA]).toBeNull();
    });
    it('o modo e aceito pela normalizacao e descrito', () => {
        const r = normalizarGatilhos([gat([CURA(30)])]);
        expect(r.gatilhos[0].acoes[0]).toEqual(CURA(30));
        expect(descreverAcaoGatilho(r.gatilhos[0].acoes[0])).toBe('curar 30% do dano sofrido na luta');
    });
});
