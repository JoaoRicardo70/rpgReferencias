import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Fake fiel ao Realtime DB: `update` (salvarCamposPersonagem) aparece no store na hora; a transação da Vida
// (aplicarDanoDireto, applyLocally:false) só é registrada no "servidor" e NÃO muda o store.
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
import * as sync from './firebase-sync';
import { aplicarEfeitosDaHabilidade, habilidadeAgride, motivoNaoAgredir } from './habilidadesEfeitos';
import { normalizarHabilidade } from '../core/habilidadesPoder';
import { FATOR_EXIBICAO_VITAIS } from '../core/vitals';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';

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
const montar = ({ meuNome = 'Aria', isMestre = false, minha = nova(), personagens = {} } = {}) => {
    useStore.setState({ meuNome, isMestre, minhaFicha: minha, personagens: { [meuNome]: minha, ...personagens }, cenario: {}, divisorPoderMesa: undefined });
    Object.entries(personagens).forEach(([n, f]) => { servidor.vida[n] = f.vida.atual; });
};
const eu = () => useStore.getState().minhaFicha;
const p = (n) => useStore.getState().personagens[n];
const comoEu = () => ({
    nome: useStore.getState().meuNome, souEuMesmo: true,
    updateFicha: useStore.getState().updateFicha, salvar: vi.fn(),
});
const comoNpc = (nome) => ({ nome, souEuMesmo: false, updateFicha: (fn) => useStore.getState().updateFichaAlvo(nome, fn), salvar: vi.fn() });
const aplicar = (h, alvos, usuario = comoEu(), rng) => aplicarEfeitosDaHabilidade({ hab: h, poder, alvos, usuario, rng });
const junto = (l) => l.join(' · ');
const penalidade = { buffs: [{ atributo: 'forca', propriedade: 'base', valor: -3 }] };
const bonus = { buffs: [{ atributo: 'forca', propriedade: 'base', valor: 3 }] };
const imune = { combate: { imunidadeTotal: { turnosRestantes: 2 } } };

beforeEach(() => { vi.clearAllMocks(); servidor.vida = {}; servidor.store = useStore; window.confirm = vi.fn(() => true); window.prompt = vi.fn(() => null); });
afterEach(() => { vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {}, isMestre: false }); });

describe('habilidadeAgride / motivoNaoAgredir', () => {
    it('dano, estado e bonus negativo agridem; cura, escudo e bonus nao', () => {
        expect(habilidadeAgride(hab({ dano: { valor: '1' } }))).toBe(true);
        expect(habilidadeAgride(hab({ estados: [{ id: 'lento' }] }))).toBe(true);
        expect(habilidadeAgride(hab({ suporte: penalidade }))).toBe(true);
        expect(habilidadeAgride(hab({ suporte: bonus }))).toBe(false);
        expect(habilidadeAgride(hab({ suporte: { cura: { fixo: 5 }, escudo: { valor: 5 } } }))).toBe(false);
        expect(habilidadeAgride(null)).toBe(false);
    });
    it('PvP: fora de combate bloqueia; combate, NPC, Mestre, si mesmo e desconhecido liberam', () => {
        montar({ personagens: { Bruno: nova(), Golem: nova({ isNPC: true }) } });
        expect(motivoNaoAgredir('Aria', 'Bruno')).toContain('durante um combate');
        expect(motivoNaoAgredir('Aria', 'Golem')).toBe('');
        expect(motivoNaoAgredir('Golem', 'Bruno')).toBe('');
        expect(motivoNaoAgredir('Aria', 'Aria')).toBe('');
        expect(motivoNaoAgredir('Aria', 'Ninguem')).toBe('');
        useStore.setState({ isMestre: true });
        expect(motivoNaoAgredir('Aria', 'Bruno')).toBe('');
        montar({ minha: nova({ iniciativa: 10 }), personagens: { Bruno: nova({ iniciativa: 5 }) } });
        expect(motivoNaoAgredir('Aria', 'Bruno')).toBe('');
    });
});

describe('dano', () => {
    it('fixo em NPC: grava so Vida/Fadiga/elemento (transacao), numero fica com o Mestre', () => {
        montar({ personagens: { Golem: nova({ isNPC: true }) } });
        const r = aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        expect(sync.aplicarDanoDireto).toHaveBeenCalledWith('Golem', 4700 * F, expect.objectContaining({ base: 5000 * F }));
        expect(servidor.vida.Golem).toBe(4700 * F);
        expect(sync.aplicarFadigaDireta).toHaveBeenCalled();
        expect(junto(r.textos)).toContain('💥 Dano: 300');
        expect(junto(r.textos)).toContain('Golem sofreu o golpe');
        expect(junto(r.textos)).not.toContain('sofreu 300');
        expect(junto(r.textosMestre)).toContain('Golem: 300');
    });
    it('em mim mesmo: sem disputa, numero publico, grava na minha ficha com elemento e fadiga', () => {
        montar();
        const usuario = comoEu();
        const r = aplicar(hab({ alvo: 'si', dano: { valor: '1.000', elemento: 'Fogo' } }), ['Aria'], usuario);
        expect(eu().vida.atual).toBe(4000 * F);
        expect(eu().combate.ultimoElementoRecebido).toBe('Fogo');
        expect(eu().combate.fadigaExtra).toBeGreaterThanOrEqual(0);
        expect(usuario.salvar).toHaveBeenCalled();
        expect(junto(r.textos)).toContain('Aria sofreu 1000 de dano');
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('dado: rolagem publica, valor que chegou so para o Mestre', () => {
        montar({ personagens: { Golem: nova({ isNPC: true }) } });
        const r = aplicar(hab({ dano: { valor: '4d10+20' } }), ['Golem'], comoEu(), () => 0);
        expect(junto(r.textos)).toContain('4d10+20 = 24');
        expect(junto(r.textos)).toContain('Golem sofreu o golpe');
        expect(junto(r.textosMestre)).toMatch(/Golem: \d+/);
        expect(servidor.vida.Golem).toBeLessThan(5000 * F);
    });
    it('Reducoes do alvo valem; Dano Verdadeiro ignora', () => {
        const comReducao = () => nova({ isNPC: true, reducoesDano: [{ id: 'r', nome: 'Couraça', percentual: 50, elemento: 'todos', alvos: ['todos'] }] });
        montar({ personagens: { Golem: comReducao(), Titan: comReducao() } });
        aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        aplicar(hab({ dano: { valor: '300', verdadeiro: true } }), ['Titan']);
        expect(servidor.vida.Golem).toBe(4850 * F);
        expect(servidor.vida.Titan).toBe(4700 * F);
    });
    it('escudo absorve antes da Vida (outro personagem)', () => {
        montar({ personagens: { Golem: nova({ isNPC: true, escudos: [{ id: 'e', nome: 'Casca', valor: 100, tipo: 'escudo' }] }) } });
        const r = aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        expect(servidor.vida.Golem).toBe(4800 * F);
        expect(p('Golem').escudos).toBeUndefined();
        expect(junto(r.textos)).toContain('🛡️');
    });
    it('disputa que anula o golpe: nada e gravado', () => {
        const forte = nova({ isNPC: true });
        forte.mana = stat(100 * F, 1e14); forte.aura = stat(100 * F, 1e14); forte.chakra = stat(100 * F, 1e14); forte.corpo = stat(100 * F, 1e14); forte.vida = stat(5000 * F, 1e14);
        montar({ personagens: { Colosso: forte } });
        const r = aplicar(hab({ dano: { valor: '300' } }), ['Colosso']);
        expect(junto(r.textos)).toContain('não surtiu efeito');
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('Imunidade total no alvo: Vida intacta', () => {
        montar({ personagens: { Golem: nova({ isNPC: true, ...imune }) } });
        const r = aplicar(hab({ dano: { valor: '300' } }), ['Golem']);
        expect(servidor.vida.Golem).toBe(5000 * F);
        expect(junto(r.textos)).toContain('Imunidade total');
    });
    it('dano maior que a Vida para em zero', () => {
        montar({ personagens: { Golem: nova({ isNPC: true }) } });
        aplicar(hab({ dano: { valor: '9999999' } }), ['Golem']);
        expect(servidor.vida.Golem).toBe(0);
    });
    it('PvP bloqueia so o jogador; NPC na mesma Habilidade leva', () => {
        montar({ personagens: { Bruno: nova(), Golem: nova({ isNPC: true }) } });
        const r = aplicar(hab({ alvo: 'varios', dano: { valor: '100' }, estados: [{ id: 'lento' }] }), ['Bruno', 'Golem']);
        expect(servidor.vida.Bruno).toBe(5000 * F);
        expect(p('Bruno').condicoes).toBeUndefined();
        expect(servidor.vida.Golem).toBe(4900 * F);
        expect(junto(r.textos)).toContain('Bruno: Jogadores só podem atacar');
    });
    it('alvos repetidos ou sem ficha nao duplicam nem quebram; lista vazia nao grava', () => {
        montar({ personagens: { Golem: nova({ isNPC: true }) } });
        aplicar(hab({ dano: { valor: '100' } }), ['Golem', 'Golem', 'Fantasma', '']);
        expect(sync.aplicarDanoDireto).toHaveBeenCalledTimes(1);
        vi.clearAllMocks();
        expect(() => aplicar(hab({ dano: { valor: '100' }, suporte: bonus }), [])).not.toThrow();
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
    });
});

describe('quem grava onde (Mestre conduzindo um NPC)', () => {
    it('no proprio NPC usa updateFicha do NPC; em mim usa a minha; em outro so campos parciais', () => {
        montar({ meuNome: 'Narrador', isMestre: true, personagens: { Golem: nova({ isNPC: true }), Bruno: nova() } });
        const usuario = comoNpc('Golem');
        aplicar(hab({ alvo: 'varios', estados: [{ id: 'lento' }] }), ['Golem', 'Narrador', 'Bruno'], usuario);
        expect(p('Golem').condicoes).toBeTruthy();
        expect(eu().condicoes).toBeTruthy();
        expect(p('Bruno').condicoes).toBeTruthy();
        expect(usuario.salvar).toHaveBeenCalledTimes(1);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(sync.salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        const [nome, campos] = sync.salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Bruno');
        Object.keys(campos).forEach(k => expect(['condicoes', 'duracaoEstados']).toContain(k));
    });
    it('dano do NPC no personagem do proprio Mestre grava na ficha dele', () => {
        montar({ meuNome: 'Narrador', isMestre: true, personagens: { Golem: nova({ isNPC: true }) } });
        aplicar(hab({ dano: { valor: '300' } }), ['Narrador'], comoNpc('Golem'));
        expect(eu().vida.atual).toBe(4700 * F);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
    });
});

describe('estados', () => {
    it('teste de resistencia: passa com CD baixa, falha com CD alta', () => {
        montar({ personagens: { Golem: nova({ isNPC: true }), Troll: nova({ isNPC: true }) } });
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const resistiu = aplicar(hab({ estados: [{ id: 'lento', teste: { atributo: 'forca', cd: 1 } }] }), ['Golem']);
        const falhou = aplicar(hab({ estados: [{ id: 'lento', teste: { atributo: 'forca', cd: 60 } }] }), ['Troll']);
        expect(junto(resistiu.textos)).toContain('resistiu');
        expect(p('Golem').condicoes).toBeUndefined();
        expect(junto(falhou.textos)).toContain('Troll ficou com');
        expect(p('Troll').condicoes).toBeTruthy();
    });
    it('Imunidade total barra estado em outro', () => {
        montar({ personagens: { Golem: nova({ isNPC: true, ...imune }) } });
        const r = aplicar(hab({ estados: [{ id: 'lento' }] }), ['Golem']);
        expect(p('Golem').condicoes).toBeUndefined();
        expect(junto(r.textos)).toContain('Imunidade total');
    });
});

describe('cura, escudo e bonus', () => {
    it('cura remota e soma transacional, limitada ao maximo', () => {
        montar({ personagens: { Bruno: nova() } });
        const r = aplicar(hab({ suporte: { cura: { fixo: 200 } } }), ['Bruno']);
        const max = getVidaMaxBrutaNpc(p('Bruno'));
        expect(sync.aplicarDanoDireto).toHaveBeenCalledWith('Bruno', Math.min(max, 5200 * F), { base: 5000 * F, max });
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(junto(r.textos)).toContain('Bruno: curou 200');
    });
    it('% da Vida em outro esconde o numero; em mim mostra', () => {
        const ferido = () => nova({ vida: stat(100 * F) });
        montar({ minha: ferido(), personagens: { Bruno: ferido() } });
        const r = aplicar(hab({ alvo: 'varios', suporte: { cura: { percVida: 10 }, escudo: { percVida: 10 } } }), ['Bruno', 'Aria']);
        const linhaBruno = r.textos.find(t => t.startsWith('✨ Bruno'));
        expect(linhaBruno).toBe('✨ Bruno: curado + escudo');
        expect(junto(r.textosMestre)).toMatch(/Bruno: cura [\d.]+, escudo [\d.]+/);
        expect(r.textos.find(t => t.startsWith('✨ Aria'))).toMatch(/curou [\d.]+ \+ escudo de [\d.]+/);
    });
    it('"em mim": alvo recebe o dano e eu recebo o escudo e o bonus', () => {
        montar({ personagens: { Golem: nova({ isNPC: true }) } });
        aplicar(hab({ dano: { valor: '100' }, suporte: { ...bonus, escudo: { valor: 50, tipo: 'vidaTemporaria' } }, suporteEmMim: true }), ['Golem']);
        expect(eu().escudos).toEqual([expect.objectContaining({ valor: 50, tipo: 'vidaTemporaria' })]);
        expect(eu().buffsTemporarios).toHaveLength(1);
        expect(p('Golem').escudos).toBeUndefined();
        expect(p('Golem').buffsTemporarios).toBeUndefined();
    });
    it('bonus em outro grava so os campos do suporte', () => {
        montar({ personagens: { Bruno: nova() } });
        aplicar(hab({ suporte: bonus }), ['Bruno']);
        expect(sync.salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(Object.keys(sync.salvarCamposPersonagem.mock.calls[0][1])).toEqual(['buffsTemporarios']);
        expect(eu().buffsTemporarios).toBeUndefined();
    });
    it('penalidade: PvP e Imunidade total barram', () => {
        montar({ personagens: { Bruno: nova(), Golem: nova({ isNPC: true, ...imune }), Troll: nova({ isNPC: true }) } });
        aplicar(hab({ alvo: 'varios', suporte: penalidade }), ['Bruno', 'Golem', 'Troll']);
        expect(p('Bruno').buffsTemporarios).toBeUndefined();
        expect(p('Golem').buffsTemporarios).toBeUndefined();
        expect(p('Troll').buffsTemporarios).toHaveLength(1);
    });
    it('bonus positivo em jogador fora de combate e permitido', () => {
        montar({ personagens: { Bruno: nova() } });
        aplicar(hab({ suporte: bonus }), ['Bruno']);
        expect(p('Bruno').buffsTemporarios).toHaveLength(1);
    });
});

describe('dano + cura / escudo no MESMO alvo', () => {
    it('remoto: a cura parte da Vida ja ferida e nao apaga o dano', () => {
        montar({ personagens: { Golem: nova({ isNPC: true }) } });
        aplicar(hab({ dano: { valor: '1000' }, suporte: { cura: { fixo: 200 } } }), ['Golem']);
        expect(p('Golem').vida.atual).toBe(5000 * F); // o store ainda nao viu a transacao
        expect(servidor.vida.Golem).toBe(4200 * F);
    });
    it('remoto com Vida cheia: dano e depois cura menor', () => {
        const cheio = nova({ isNPC: true });
        cheio.vida.atual = getVidaMaxBrutaNpc(cheio);
        const max = cheio.vida.atual;
        montar({ personagens: { Golem: cheio } });
        aplicar(hab({ dano: { valor: '1000' }, suporte: { cura: { fixo: 200 } } }), ['Golem']);
        expect(servidor.vida.Golem).toBe(max - 800 * F);
    });
    it('em mim: dano e cura somam', () => {
        montar();
        aplicar(hab({ alvo: 'si', dano: { valor: '1000' }, suporte: { cura: { fixo: 200 } } }), ['Aria']);
        expect(eu().vida.atual).toBe(4200 * F);
    });
    it('remoto: o escudo novo nao ressuscita o escudo consumido pelo dano', () => {
        montar({ personagens: { Golem: nova({ isNPC: true, escudos: [{ id: 'velho', nome: 'Casca', valor: 100, tipo: 'escudo' }] }) } });
        aplicar(hab({ dano: { valor: '300' }, suporte: { escudo: { valor: 50 } } }), ['Golem']);
        expect(p('Golem').escudos.map(e => e.valor)).toEqual([50]);
    });
});
