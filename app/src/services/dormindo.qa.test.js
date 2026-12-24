import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

import { salvarCamposPersonagem, aplicarDanoDireto } from './firebase-sync';
import { gravarDanoEmPersonagem, gravarVidaDoAlvo, aplicarDanoEmPersonagem, cargasPerdidasComDano } from './danoAlvo';
import { criarPosGolpe, danoComEstadosDoAlvo } from './posGolpe';
import useStore from '../stores/useStore';
import { registrarEstadosDaMesa } from '../core/condicoes';

const F = 1000;
const ficha = (extra = {}) => ({ vida: { atual: 500 * F }, poderes: [], inventario: [], passivas: [], ...extra });
const dorme = (stacks = 1, extra = {}) => ficha({ condicoes: [{ id: 'dormindo', stacks }], ...extra });
const personagem = (f, nome = 'Heroi') => ({ isPersonagem: true, personagemNome: nome, nome, ficha: f });
const GATILHO = { id: 'g1', nome: 'Gatilho', evento: { tipo: 'danoQueZeraria' }, condicoes: ['vida_maior_que:1'], limite: { max: 1, por: 'cena' }, acoes: [{ tipo: 'anularDano' }, { tipo: 'definirVida', valor: 1 }] };
const comGatilho = (extra = {}) => ficha({ poderes: [{ id: 'p1', nome: 'Poder', ativa: true, gatilhos: [GATILHO] }], ...extra });
const camposGravados = () => salvarCamposPersonagem.mock.calls.map(c => c[1]);

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ personagens: {}, cenario: { ativa: 'cena1' } });
});
afterEach(() => { registrarEstadosDaMesa({}); });

describe('cargasPerdidasComDano', () => {
    it('sem o estado devolve null', () => {
        expect(cargasPerdidasComDano(ficha({ condicoes: [{ id: 'lento', stacks: 1 }] }), 'Heroi')).toBeNull();
        expect(cargasPerdidasComDano(null)).toBeNull();
        expect(cargasPerdidasComDano({})).toBeNull();
    });
    it('1 stack: apaga condicoes (null) e nao inclui duracaoEstados se a ficha nao tinha', () => {
        const r = cargasPerdidasComDano(dorme(1), 'Heroi');
        expect(r.campos).toEqual({ condicoes: null });
        expect(r.textos).toEqual(['😴 Heroi acordou']);
    });
    it('1 stack com duracao: apaga as duas', () => {
        const r = cargasPerdidasComDano(dorme(1, { duracaoEstados: { dormindo: 3 } }), 'Heroi');
        expect(r.campos).toEqual({ condicoes: null, duracaoEstados: null });
    });
    it('3 stacks: fica com 2 e mantem a duracao', () => {
        const r = cargasPerdidasComDano(dorme(3, { duracaoEstados: { dormindo: 3 } }), 'Heroi');
        expect(r.campos).toEqual({ condicoes: [{ id: 'dormindo', stacks: 2 }], duracaoEstados: { dormindo: 3 } });
        expect(r.textos).toEqual([]);
    });
    it('nao muta a ficha original', () => {
        const f = dorme(2, { duracaoEstados: { dormindo: 3 } });
        const copia = JSON.stringify(f);
        cargasPerdidasComDano(f, 'Heroi');
        expect(JSON.stringify(f)).toBe(copia);
    });
});

describe('gravarDanoEmPersonagem sem gatilhos', () => {
    it('dano acorda 1 stack: grava so condicoes e devolve o texto', () => {
        const r = gravarDanoEmPersonagem('Heroi', dorme(1), 400 * F, { nomeNoFeed: 'Heroi' });
        expect(camposGravados()).toEqual([{ condicoes: null }]);
        expect(r.textos).toEqual(['😴 Heroi acordou']);
        expect(aplicarDanoDireto).toHaveBeenCalledWith('Heroi', 400 * F, expect.anything());
    });
    it('3 stacks: perde so 1', () => {
        gravarDanoEmPersonagem('Heroi', dorme(3), 400 * F);
        expect(camposGravados()).toEqual([{ condicoes: [{ id: 'dormindo', stacks: 2 }] }]);
    });
    it('usa a ficha mais fresca do store quando ela existe', () => {
        useStore.setState({ personagens: { Heroi: dorme(2) } });
        gravarDanoEmPersonagem('Heroi', dorme(1), 400 * F);
        expect(camposGravados()).toEqual([{ condicoes: [{ id: 'dormindo', stacks: 1 }] }]);
    });
    it('sem dano (vida igual) nao acorda', () => {
        gravarDanoEmPersonagem('Heroi', dorme(1), 500 * F);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('golpeou: escudo absorveu tudo, vida igual, ainda acorda', () => {
        const r = gravarDanoEmPersonagem('Heroi', dorme(1), 500 * F, { golpeou: true, nomeNoFeed: 'Heroi' });
        expect(camposGravados()).toEqual([{ condicoes: null }]);
        expect(r.textos).toEqual(['😴 Heroi acordou']);
    });
    it.each([['semAcordar', { semAcordar: true }], ['autoInfligido', { autoInfligido: true }]])('%s nao acorda', (_n, opt) => {
        const r = gravarDanoEmPersonagem('Heroi', dorme(1), 400 * F, { golpeou: true, ...opt });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(r.textos).toEqual([]);
    });
    it('Imunidade total nao acorda', () => {
        gravarDanoEmPersonagem('Heroi', dorme(1, { combate: { imunidadeTotal: { turnosRestantes: 1 } } }), 400 * F, { golpeou: true });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('sem o estado, nada de campos extras (transparente)', () => {
        const r = gravarDanoEmPersonagem('Heroi', ficha({ condicoes: [{ id: 'lento', stacks: 1 }] }), 400 * F);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(r).toEqual({ textos: [], vidaFinalBruta: 400 * F });
    });
    it('condicao da mesa com perdeCargaComDano tambem perde carga', () => {
        registrarEstadosDaMesa({ cond_1: { nome: 'Transe', mecanica: { perdeCargaComDano: true } } });
        const r = gravarDanoEmPersonagem('Heroi', ficha({ condicoes: [{ id: 'cond_1', stacks: 1 }] }), 400 * F, { nomeNoFeed: 'Heroi' });
        expect(camposGravados()).toEqual([{ condicoes: null }]);
        expect(r.textos).toEqual(['❔ Transe terminou']);
    });
});

describe('gravarDanoEmPersonagem com gatilhos', () => {
    it('o dano acorda e grava condicoes junto dos campos do gatilho', () => {
        const f = comGatilho({ condicoes: [{ id: 'dormindo', stacks: 1 }] });
        useStore.setState({ personagens: { Heroi: f } });
        const r = gravarDanoEmPersonagem('Heroi', f, 400 * F, { nomeNoFeed: 'Heroi' });
        const campos = Object.assign({}, ...camposGravados());
        expect(campos).toHaveProperty('condicoes', null);
        expect(r.textos).toContain('😴 Heroi acordou');
    });
    it('semAcordar com gatilhos: condicoes nao e tocada', () => {
        const f = comGatilho({ condicoes: [{ id: 'dormindo', stacks: 2 }] });
        useStore.setState({ personagens: { Heroi: f } });
        gravarDanoEmPersonagem('Heroi', f, 400 * F, { nomeNoFeed: 'Heroi', semAcordar: true });
        const campos = Object.assign({}, ...camposGravados());
        expect(campos).not.toHaveProperty('condicoes');
    });
    it('autoInfligido com gatilhos: nao acorda', () => {
        const f = comGatilho({ condicoes: [{ id: 'dormindo', stacks: 2 }] });
        useStore.setState({ personagens: { Heroi: f } });
        gravarDanoEmPersonagem('Heroi', f, 400 * F, { nomeNoFeed: 'Heroi', autoInfligido: true });
        const campos = Object.assign({}, ...camposGravados());
        expect(campos).not.toHaveProperty('condicoes');
    });
});

describe('aplicarDanoEmPersonagem / gravarVidaDoAlvo', () => {
    it('escudo que absorve tudo ainda acorda (golpeou)', () => {
        const f = dorme(1, { escudos: [{ id: 'e', nome: 'Domo', valor: 10000, tipo: 'escudo' }] });
        useStore.setState({ personagens: { Heroi: f } });
        const r = aplicarDanoEmPersonagem('Heroi', f, 50, 50 * F, {});
        expect(r.sobra).toBe(0);
        const campos = Object.assign({}, ...camposGravados());
        expect(campos).toHaveProperty('condicoes', null);
        expect(r.textos).toContain('😴 Heroi acordou');
    });
    it('autoInfligido nao acorda', () => {
        const f = dorme(1);
        useStore.setState({ personagens: { Heroi: f } });
        aplicarDanoEmPersonagem('Heroi', f, 50, 50 * F, { autoInfligido: true });
        expect(camposGravados().some(c => 'condicoes' in c)).toBe(false);
    });
    it('gravarVidaDoAlvo respeita alvo.semAcordar', () => {
        gravarVidaDoAlvo('pj:Heroi', { ...personagem(dorme(1)), semAcordar: true }, 400 * F);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        gravarVidaDoAlvo('pj:Heroi', personagem(dorme(1)), 400 * F);
        expect(camposGravados()).toEqual([{ condicoes: null }]);
    });
    it('gravarVidaDoAlvo em NPC sem ficha nao quebra', () => {
        expect(gravarVidaDoAlvo('npc1', { isPersonagem: false }, 10)).toEqual({ textos: [], vidaFinalBruta: 10 });
    });
});

describe('posGolpe.aplicar: Dormindo', () => {
    const adormecer = (stacks = 1, extra = {}) => ({ id: 'dormindo', stacks, ...extra });

    it('golpe que adormece NAO acorda com o proprio dano', () => {
        const alvo = personagem(ficha());
        const p = criarPosGolpe({ estados: [adormecer(1)], nomeAtacante: 'Vilao' });
        expect(p.aplicar('pj:Heroi', alvo, 100)).toBe(100);
        expect(camposGravados()).toEqual([{ condicoes: [{ id: 'dormindo', stacks: 1, fonte: 'Vilao' }] }]);
        const g = p.alvoParaGravar('pj:Heroi', alvo);
        expect(g.semAcordar).toBe(true);
        expect(g.estadosNovos.condicoes).toEqual([{ id: 'dormindo', stacks: 1, fonte: 'Vilao' }]);
        gravarVidaDoAlvo('pj:Heroi', g, 400 * F);
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
    });
    it('golpe em quem dorme tira 1 stack e grava uma unica vez', () => {
        const alvo = personagem(dorme(3));
        const p = criarPosGolpe({ nomeAtacante: 'Vilao' });
        p.aplicar('pj:Heroi', alvo, 100);
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(camposGravados()[0]).toEqual({ condicoes: [{ id: 'dormindo', stacks: 2 }] });
        const g = p.alvoParaGravar('pj:Heroi', alvo);
        expect(g.semAcordar).toBe(true);
        expect(g.estadosNovos.condicoes).toEqual([{ id: 'dormindo', stacks: 2 }]);
        gravarVidaDoAlvo('pj:Heroi', g, 400 * F);
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
    });
    it('1 stack: acorda (apaga) e o texto vai para o resumo', () => {
        const alvo = personagem(dorme(1));
        const p = criarPosGolpe({ nomeAtacante: 'Vilao' });
        p.aplicar('pj:Heroi', alvo, 100);
        expect(camposGravados()).toEqual([{ condicoes: null }]);
        expect(p.resultado().textos).toContain('😴 Heroi acordou');
    });
    it('golpe que adormece quem ja dorme: tira 1 e soma os do golpe (2 - 1 + 1 = 2)', () => {
        const alvo = personagem(dorme(2));
        const p = criarPosGolpe({ estados: [adormecer(1)], nomeAtacante: 'Vilao' });
        p.aplicar('pj:Heroi', alvo, 100);
        const g = p.alvoParaGravar('pj:Heroi', alvo);
        expect(g.estadosNovos.condicoes.find(c => c.id === 'dormindo').stacks).toBe(2);
        const ultima = camposGravados().pop();
        expect(ultima.condicoes.find(c => c.id === 'dormindo').stacks).toBe(2);
        gravarVidaDoAlvo('pj:Heroi', g, 400 * F);
        expect(camposGravados().pop().condicoes.find(c => c.id === 'dormindo').stacks).toBe(2);
    });
    it('golpe sem dano nao acorda (dano 0)', () => {
        const p = criarPosGolpe({ nomeAtacante: 'Vilao' });
        p.aplicar('pj:Heroi', personagem(dorme(1)), 0);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(p.alvoParaGravar('pj:Heroi', personagem(dorme(1))).semAcordar).toBeUndefined();
    });
    it('alvo sem Dormindo e golpe sem estados: alvoParaGravar devolve o mesmo alvo', () => {
        const alvo = personagem(ficha());
        const p = criarPosGolpe({});
        p.aplicar('pj:Heroi', alvo, 100);
        expect(p.alvoParaGravar('pj:Heroi', alvo)).toBe(alvo);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('alvo-NPC sem ficha: nada quebra nem grava', () => {
        const p = criarPosGolpe({ estados: [adormecer(1)], aoAcertar: [{ tipo: 'estenderDebuffAlvo', modo: 'fixo', valor: 2 }] });
        const npc = { isPersonagem: false, nome: 'Boneco' };
        expect(p.aplicar('npc1', npc, 100)).toBe(100);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(p.alvoParaGravar('npc1', npc)).toBe(npc);
    });
    it('Imunidade total: nada acontece', () => {
        const alvo = personagem(dorme(1, { combate: { imunidadeTotal: { turnosRestantes: 1 } } }));
        const p = criarPosGolpe({ estados: [adormecer(1)] });
        expect(p.aplicar('pj:Heroi', alvo, 100)).toBe(0);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('condicao da mesa com perdeCargaComDano e tratada como Dormindo', () => {
        registrarEstadosDaMesa({ cond_1: { nome: 'Transe', mecanica: { perdeCargaComDano: true } } });
        const alvo = personagem(ficha());
        const p = criarPosGolpe({ estados: [{ id: 'cond_1', stacks: 2 }] });
        p.aplicar('pj:Heroi', alvo, 100);
        expect(p.alvoParaGravar('pj:Heroi', alvo).semAcordar).toBe(true);
        expect(camposGravados()).toEqual([{ condicoes: [{ id: 'cond_1', stacks: 2 }] }]);
    });
    it('dois alvos no mesmo golpe (area): cada um tem o seu controle', () => {
        const a = personagem(dorme(2), 'Heroi'); const b = personagem(ficha(), 'Aliado');
        const p = criarPosGolpe({});
        p.aplicar('pj:Heroi', a, 50); p.aplicar('pj:Aliado', b, 50);
        expect(p.alvoParaGravar('pj:Heroi', a).semAcordar).toBe(true);
        expect(p.alvoParaGravar('pj:Aliado', b)).toBe(b);
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
    });
});

describe('posGolpe.aplicar: estenderDebuffAlvo', () => {
    const estender = (valor, extra = {}) => ({ tipo: 'estenderDebuffAlvo', modo: 'fixo', valor, origem: 'Maldicao', ...extra });
    const lentoPrazo = (turnos) => ficha({ condicoes: [{ id: 'lento', stacks: 1 }], duracaoEstados: { lento: turnos } });

    it('prolonga os estados negativos com prazo e grava duracaoEstados', () => {
        const p = criarPosGolpe({ aoAcertar: [estender(3)], nomeAtacante: 'Vilao' });
        p.aplicar('pj:Heroi', personagem(lentoPrazo(2)), 100);
        expect(camposGravados()).toEqual([{ duracaoEstados: { lento: 5 } }]);
        expect(p.resultado().textos.join(' ')).toContain('+3 turno(s)');
    });
    it('sem dano nao prolonga', () => {
        const p = criarPosGolpe({ aoAcertar: [estender(3)] });
        p.aplicar('pj:Heroi', personagem(lentoPrazo(2)), 0);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('estado permanente (sem prazo) fica como esta', () => {
        const p = criarPosGolpe({ aoAcertar: [estender(3)] });
        p.aplicar('pj:Heroi', personagem(ficha({ condicoes: [{ id: 'lento', stacks: 1 }] })), 100);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('apenasCritico so vale no critico', () => {
        const sem = criarPosGolpe({ aoAcertar: [estender(3, { apenasCritico: true })], critico: false });
        sem.aplicar('pj:Heroi', personagem(lentoPrazo(2)), 100);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        const com = criarPosGolpe({ aoAcertar: [estender(3, { apenasCritico: true })], critico: true });
        com.aplicar('pj:Heroi', personagem(lentoPrazo(2)), 100);
        expect(camposGravados()).toEqual([{ duracaoEstados: { lento: 5 } }]);
    });
    it('limite 99', () => {
        const p = criarPosGolpe({ aoAcertar: [estender(20)] });
        p.aplicar('pj:Heroi', personagem(lentoPrazo(90)), 100);
        expect(camposGravados()).toEqual([{ duracaoEstados: { lento: 99 } }]);
    });
    it('o estado que o proprio golpe poe NAO e prolongado', () => {
        const alvo = personagem(ficha({ condicoes: [{ id: 'queimado', stacks: 1 }], duracaoEstados: { queimado: 1 } }));
        const p = criarPosGolpe({ aoAcertar: [estender(4)], estados: [{ id: 'lento', stacks: 1, duracao: 2 }], nomeAtacante: 'Vilao' });
        p.aplicar('pj:Heroi', alvo, 100);
        const g = p.alvoParaGravar('pj:Heroi', alvo);
        expect(g.estadosNovos.duracaoEstados).toEqual({ queimado: 5, lento: 2 });
    });
    it('buffs negativos com prazo tambem sao prolongados (ficha do store)', () => {
        const neg = { id: 'b1', nome: 'Enfraquecido', fonte: 'Vilao', efeitos: [{ atributo: 'evasiva', propriedade: 'base', valor: -3 }], restantes: 2 };
        const f = ficha({ buffsTemporarios: [neg] });
        useStore.setState({ personagens: { Heroi: f } });
        const p = criarPosGolpe({ aoAcertar: [estender(3)], nomeAtacante: 'Vilao' });
        p.aplicar('pj:Heroi', personagem(f), 100);
        const campos = Object.assign({}, ...camposGravados());
        expect(campos.buffsTemporarios[0].restantes).toBe(5);
    });
});

describe('danoComEstadosDoAlvo', () => {
    it('soma o dano dos estados do alvo e devolve o texto', () => {
        registrarEstadosDaMesa({ cond_1: { nome: 'Marca', mecanica: { danoAtingido: '1d1' } } });
        const r = danoComEstadosDoAlvo(100, ficha({ condicoes: [{ id: 'cond_1', stacks: 3 }] }), 'Heroi');
        expect(r.dano).toBe(103);
        expect(r.texto).toContain('Heroi: +3 de dano');
    });
    it('sem nome do alvo nao ha prefixo', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { danoAtingido: '1d1' } } });
        const r = danoComEstadosDoAlvo(100, ficha({ condicoes: [{ id: 'cond_1', stacks: 1 }] }));
        expect(r.texto.startsWith('+1 de dano')).toBe(true);
    });
    it.each([[0], [-5], [NaN], [undefined]])('dano %s nao muda', (d) => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { danoAtingido: '1d1' } } });
        const r = danoComEstadosDoAlvo(d, ficha({ condicoes: [{ id: 'cond_1', stacks: 1 }] }), 'Heroi');
        expect(r.dano).toBe(d);
        expect(r.texto).toBe('');
    });
    it('sem ficha, sem estado ou com Imunidade total nada muda', () => {
        registrarEstadosDaMesa({ cond_1: { mecanica: { danoAtingido: '1d1' } } });
        expect(danoComEstadosDoAlvo(100, null)).toEqual({ dano: 100, texto: '' });
        expect(danoComEstadosDoAlvo(100, ficha())).toEqual({ dano: 100, texto: '' });
        expect(danoComEstadosDoAlvo(100, ficha({ condicoes: [{ id: 'cond_1', stacks: 1 }], combate: { imunidadeTotal: { turnosRestantes: 1 } } }))).toEqual({ dano: 100, texto: '' });
    });
});
