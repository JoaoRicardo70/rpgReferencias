import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mesmo fake do habilidadesEfeitos.qa.test.js: `update` aparece no store na hora; a transacao da Vida so vai para o "servidor".
const servidor = vi.hoisted(() => ({ vida: {}, store: null }));
vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn((nome, novo, opcoes = {}) => {
        const atual = servidor.vida[nome] ?? Number(opcoes.base);
        servidor.vida[nome] = Number.isFinite(Number(opcoes.base)) ? Math.max(0, atual + (novo - Number(opcoes.base))) : novo;
    }),
    salvarCamposPersonagem: vi.fn((nome, campos) => {
        const ficha = JSON.parse(JSON.stringify(servidor.store.getState().personagens[nome]));
        Object.entries(campos).forEach(([caminho, valor]) => {
            const partes = caminho.split('/');
            const ultima = partes.pop();
            const no = partes.reduce((o, k) => { if (!o[k]) o[k] = {}; return o[k]; }, ficha);
            if (valor === null) delete no[ultima]; else no[ultima] = JSON.parse(JSON.stringify(valor));
        });
        servidor.store.setState(s => ({ personagens: { ...s.personagens, [nome]: ficha } }));
    }),
}));

import useStore from '../stores/useStore';
import { aplicarEfeitosDaHabilidade } from './habilidadesEfeitos';
import { normalizarHabilidade } from '../core/habilidadesPoder';
import { FATOR_EXIBICAO_VITAIS } from '../core/vitals';
import { registrarEstadosDaMesa } from '../core/condicoes';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual, base = 100000000) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const nova = (extra = {}) => {
    const f = {
        vida: stat(0), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
        poderes: [], inventario: [], passivas: [], combate: {}, ...extra,
    };
    if (!extra.vida) f.vida.atual = 5000 * F;
    return f;
};
const poder = { id: 'p1', nome: 'Arsenal' };
const hab = (extra) => normalizarHabilidade({ id: 'h1', nome: 'Rajada', tipo: 'acao', ...extra });
const montar = ({ meuNome = 'Heroi', minha = nova(), personagens = {} } = {}) => {
    useStore.setState({ meuNome, isMestre: false, minhaFicha: minha, personagens: { [meuNome]: minha, ...personagens }, cenario: { ativa: 'cena1' }, divisorPoderMesa: undefined });
    Object.entries(personagens).forEach(([n, f]) => { servidor.vida[n] = f.vida.atual; });
};
const p = (n) => useStore.getState().personagens[n];
const comoEu = () => ({ nome: useStore.getState().meuNome, souEuMesmo: true, updateFicha: useStore.getState().updateFicha, salvar: vi.fn() });
const aplicar = (h, alvos, usuario = comoEu(), rng) => aplicarEfeitosDaHabilidade({ hab: h, poder, alvos, usuario, rng });
const stacksDormindo = (n) => ((p(n).condicoes || []).find(c => c.id === 'dormindo') || {}).stacks || 0;
const dormindo = (stacks) => nova({ npc: true, isNPC: true, condicoes: [{ id: 'dormindo', stacks }] });

beforeEach(() => { vi.clearAllMocks(); servidor.vida = {}; servidor.store = useStore; window.confirm = vi.fn(() => true); window.prompt = vi.fn(() => null); });
afterEach(() => { vi.restoreAllMocks(); registrarEstadosDaMesa({}); useStore.setState({ personagens: {}, cenario: {}, isMestre: false }); });

describe('habilidadesEfeitos: dano acorda Dormindo', () => {
    it('dano em alvo remoto com 1 stack: acorda', () => {
        montar({ personagens: { Golem: dormindo(1) } });
        const r = aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        expect(p('Golem').condicoes).toBeUndefined();
        expect(JSON.stringify(r)).toContain('acordou');
    });
    it('3 stacks: perde 1 (e so 1, nao duplica)', () => {
        montar({ personagens: { Golem: dormindo(3) } });
        aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        expect(stacksDormindo('Golem')).toBe(2);
    });
    it('dano e estados na mesma Habilidade: acorda primeiro e depois os estados somam sobre o que sobrou', () => {
        montar({ personagens: { Golem: dormindo(3) } });
        aplicar(hab({ dano: { valor: '300' }, estados: [{ id: 'dormindo', stacks: 1 }] }), ['Golem']);
        expect(stacksDormindo('Golem')).toBe(3); // 3 - 1 + 1
    });
    it('dano + dormindo em quem estava acordado: fica dormindo com 1 (nao acorda com o proprio golpe)', () => {
        montar({ personagens: { Golem: nova({ isNPC: true }) } });
        aplicar(hab({ dano: { valor: '300' }, estados: [{ id: 'dormindo', stacks: 1 }] }), ['Golem']);
        expect(stacksDormindo('Golem')).toBe(1);
    });
    it('dano + dormindo em quem tinha 1 stack: acorda e volta a dormir com 1', () => {
        montar({ personagens: { Golem: dormindo(1) } });
        aplicar(hab({ dano: { valor: '300' }, estados: [{ id: 'dormindo', stacks: 1 }] }), ['Golem']);
        expect(stacksDormindo('Golem')).toBe(1);
    });
    it('dano em si mesmo (autoInfligido) nao acorda', () => {
        const minha = nova({ condicoes: [{ id: 'dormindo', stacks: 1 }] });
        montar({ minha });
        aplicar(hab({ alvo: 'si', dano: { valor: '300' } }), ['Heroi']);
        expect((useStore.getState().minhaFicha.condicoes || []).find(c => c.id === 'dormindo')?.stacks).toBe(1);
    });
    it('Imunidade total: nao acorda', () => {
        montar({ personagens: { Golem: nova({ isNPC: true, condicoes: [{ id: 'dormindo', stacks: 1 }], combate: { imunidadeTotal: { turnosRestantes: 2 } } }) } });
        aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        expect(stacksDormindo('Golem')).toBe(1);
    });
    it('Habilidade so com estado (sem dano): nao tira stack', () => {
        montar({ personagens: { Golem: dormindo(2) } });
        aplicar(hab({ estados: [{ id: 'dormindo', stacks: 1 }] }), ['Golem']);
        expect(stacksDormindo('Golem')).toBe(3);
    });
});

describe('habilidadesEfeitos: danoAtingido soma so no alvo', () => {
    beforeEach(() => { registrarEstadosDaMesa({ cond_1: { nome: 'Marca', mecanica: { danoAtingido: '1d1' } } }); });

    it('alvo remoto com a condicao recebe dano + dado por carga e o texto aparece', () => {
        montar({ personagens: { Golem: nova({ isNPC: true, condicoes: [{ id: 'cond_1', stacks: 2 }] }) } });
        const sem = nova({ isNPC: true });
        const vidaAntes = 5000 * F;
        const r = aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        const tudo = JSON.stringify(r);
        expect(tudo).toContain('+2 de dano');
        // 300 + 2 = 302 de dano exibido
        expect(servidor.vida.Golem).toBe(vidaAntes - 302 * F);
        expect(sem.vida.atual).toBe(vidaAntes);
    });
    it('alvo sem a condicao recebe so o dano da Habilidade', () => {
        montar({ personagens: { Golem: nova({ isNPC: true }) } });
        aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        expect(servidor.vida.Golem).toBe(5000 * F - 300 * F);
    });
    it('quem usa em si mesmo nao soma (proprio)', () => {
        const minha = nova({ condicoes: [{ id: 'cond_1', stacks: 3 }] });
        montar({ minha });
        aplicar(hab({ alvo: 'si', dano: { valor: '300' } }), ['Heroi']);
        expect(useStore.getState().minhaFicha.vida.atual).toBe(5000 * F - 300 * F);
    });
    it('quem usa em varios: soma so no alvo que tem a condicao', () => {
        montar({ personagens: { Golem: nova({ isNPC: true, condicoes: [{ id: 'cond_1', stacks: 1 }] }), Troll: nova({ isNPC: true }) } });
        aplicar(hab({ alvo: 'varios', dano: { valor: '300' } }), ['Golem', 'Troll']);
        expect(servidor.vida.Golem).toBe(5000 * F - 301 * F);
        expect(servidor.vida.Troll).toBe(5000 * F - 300 * F);
    });
    it('alvo com Imunidade total nao soma nem sofre', () => {
        montar({ personagens: { Golem: nova({ isNPC: true, condicoes: [{ id: 'cond_1', stacks: 1 }], combate: { imunidadeTotal: { turnosRestantes: 2 } } }) } });
        aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        expect(servidor.vida.Golem).toBe(5000 * F);
    });
});

describe('habilidadesEfeitos: alvo e a minha propria ficha (usuario e outro)', () => {
    const comoNpc = (nome) => ({ nome, souEuMesmo: false, updateFicha: (fn) => useStore.getState().updateFichaAlvo(nome, fn), salvar: vi.fn() });
    const stacksMinha = () => ((useStore.getState().minhaFicha.condicoes || []).find(c => c.id === 'dormindo') || {}).stacks || 0;
    it('dano + dormindo em quem sou eu: acorda 1 e depois soma (3 - 1 + 1 = 3)', () => {
        const minha = nova({ condicoes: [{ id: 'dormindo', stacks: 3 }] });
        montar({ minha, personagens: { Golem: nova({ isNPC: true }) } });
        aplicar(hab({ dano: { valor: '300' }, estados: [{ id: 'dormindo', stacks: 1 }] }), ['Heroi'], comoNpc('Golem'));
        expect(stacksMinha()).toBe(3);
    });
    it('so dano em quem sou eu: tira 1 stack', () => {
        const minha = nova({ condicoes: [{ id: 'dormindo', stacks: 3 }] });
        montar({ minha, personagens: { Golem: nova({ isNPC: true }) } });
        aplicar(hab({ dano: { valor: '300' } }), ['Heroi'], comoNpc('Golem'));
        expect(stacksMinha()).toBe(2);
    });
});
