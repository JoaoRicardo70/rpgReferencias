import { describe, it, expect } from 'vitest';
import {
    tiposDoGolpe, adaptacaoTipoDaFicha, listarAdaptacoes, resistenciaAdaptada, atingidosPeloGolpe, golpesRecebidos,
    registrarGolpesRecebidos, marcarInicioDaAdaptacao, zerarAdaptacaoTipos, fichaSemContarOGolpe, CAMINHO_ADAPTACAO_TIPOS,
} from './adaptacaoTipo';
import { getPassosReducaoDano } from './reducaoDano';
import { reduzirDanoNoAlvo } from './alvoCombate';
import { dispararEventoNaFicha } from './gatilhosAplicar';
import { escalarPorFator } from './estagios';
import { ATRIBUTOS_AGRUPADOS, getPropriedadesDoAtributo } from './efeitos-constants';

// QA - Adaptacao por tipo de ataque (core/adaptacaoTipo.js).

const ef = (valor, extra = {}) => ({ atributo: 'adaptacao_tipo', propriedade: 'base', valor, nome: 'Conversao', ...extra });
const teto = (valor) => ({ atributo: 'adaptacao_tipo_teto', propriedade: 'base', valor });
const fichaCom = (efeitos, extra = {}) => ({ iniciativa: 5, poderes: [{ id: 1, nome: 'Adapt', ativa: true, efeitos }], combate: {}, ...extra });
const comDados = (f, golpes, extra = {}) => ({ ...f, combate: { ...f.combate, adaptacaoTipos: { marco: 'k0001', golpes, ...extra } } });
let n = 0;
const dano = (extra = {}) => { n += 1; return { tipo: 'dano', _chave: `k${String(1000 + n)}`, ts: 5000 + n, nome: 'Vilao', ...extra }; };

describe('tiposDoGolpe', () => {
    it('sem elemento e sem tipo de dano e Fisico', () => {
        expect(tiposDoGolpe(null, [])).toEqual(['fisico']);
        expect(tiposDoGolpe(undefined, undefined)).toEqual(['fisico']);
        expect(tiposDoGolpe('', null)).toEqual(['fisico']);
        expect(tiposDoGolpe('fisico', [])).toEqual(['fisico']);
    });
    it('elemento vira a chave dele; tipos de dano ganham o prefixo dano:', () => {
        expect(tiposDoGolpe('Raio', [])).toEqual(['raio']);
        expect(tiposDoGolpe(null, ['cortante'])).toEqual(['dano:cortante']);
        const t = tiposDoGolpe('Fogo', ['magico', 'cortante']);
        expect(t[0]).toBe('fogo');
        expect([...t].sort()).toEqual(['dano:cortante', 'dano:magico', 'fogo']);
    });
    it('tipo de dano invalido e ignorado e cai em Fisico', () => {
        expect(tiposDoGolpe(null, ['inventado'])).toEqual(['fisico']);
    });
    it('Fisico explicito com tipo de dano: so o tipo de dano', () => {
        expect(tiposDoGolpe('fisico', ['cortante'])).toEqual(['dano:cortante']);
    });
});

describe('adaptacaoTipoDaFicha: efeito, teto e maior valor', () => {
    it('sem efeito: null', () => {
        expect(adaptacaoTipoDaFicha({})).toBeNull();
        expect(adaptacaoTipoDaFicha(null)).toBeNull();
        expect(adaptacaoTipoDaFicha(fichaCom([]))).toBeNull();
    });
    it('efeito com valor zero ou negativo nao vale', () => {
        expect(adaptacaoTipoDaFicha(fichaCom([ef(0)]))).toBeNull();
        expect(adaptacaoTipoDaFicha(fichaCom([ef(-5)]))).toBeNull();
    });
    it('teto padrao 50', () => {
        expect(adaptacaoTipoDaFicha(fichaCom([ef(10)]))).toMatchObject({ porGolpe: 10, teto: 50, nome: 'Conversao' });
    });
    it('teto proprio, ate 100 (imune); acima de 100 e limitado a 100', () => {
        expect(adaptacaoTipoDaFicha(fichaCom([ef(10), teto(80)])).teto).toBe(80);
        expect(adaptacaoTipoDaFicha(fichaCom([ef(10), teto(100)])).teto).toBe(100);
        expect(adaptacaoTipoDaFicha(fichaCom([ef(10), teto(250)])).teto).toBe(100);
    });
    it('teto zero ou negativo e ignorado: volta ao padrao 50', () => {
        expect(adaptacaoTipoDaFicha(fichaCom([ef(10), teto(0)])).teto).toBe(50);
        expect(adaptacaoTipoDaFicha(fichaCom([ef(10), teto(-30)])).teto).toBe(50);
    });
    it('vale o MAIOR efeito, sem somar (porGolpe e teto)', () => {
        const r = adaptacaoTipoDaFicha(fichaCom([ef(10, { nome: 'Fraca' }), ef(25, { nome: 'Forte' }), ef(5), teto(60), teto(90), teto(70)]));
        expect(r.porGolpe).toBe(25);
        expect(r.teto).toBe(90);
        expect(r.nome).toBe('Forte');
    });
    it('porGolpe acima de 100 e limitado a 100', () => {
        expect(adaptacaoTipoDaFicha(fichaCom([ef(400)])).porGolpe).toBe(100);
    });
    it('nome vazio cai em "Adaptação"', () => {
        expect(adaptacaoTipoDaFicha(fichaCom([ef(10, { nome: '' })])).nome).toBe('Adaptação');
    });
    it('Poder desligado nao vale; Poder passivo (efeitosPassivos) vale mesmo desligado', () => {
        const desligado = { poderes: [{ id: 1, nome: 'P', ativa: false, efeitos: [ef(10)] }] };
        expect(adaptacaoTipoDaFicha(desligado)).toBeNull();
        const passivo = { poderes: [{ id: 1, nome: 'P', ativa: false, efeitosPassivos: [ef(10)] }] };
        expect(adaptacaoTipoDaFicha(passivo)).not.toBeNull();
    });
    it('Item so vale equipado', () => {
        const item = (equipado) => ({ inventario: [{ id: 1, nome: 'Anel', equipado, efeitosPassivos: [ef(10)] }] });
        expect(adaptacaoTipoDaFicha(item(false))).toBeNull();
        expect(adaptacaoTipoDaFicha(item(true))).toMatchObject({ porGolpe: 10 });
    });
    it('efeito de Item e de Poder juntos: vale o maior, sem somar', () => {
        const f = { poderes: [{ id: 1, ativa: true, efeitos: [ef(10)] }], inventario: [{ id: 2, equipado: true, efeitosPassivos: [ef(30)] }] };
        expect(adaptacaoTipoDaFicha(f).porGolpe).toBe(30);
    });
});

describe('resistenciaAdaptada', () => {
    const base = fichaCom([ef(10)]);
    it('null sem dados, sem golpes ou sem efeito', () => {
        expect(resistenciaAdaptada(base, 'raio', [])).toBeNull();
        expect(resistenciaAdaptada(comDados(base, undefined), 'raio', [])).toBeNull();
        expect(resistenciaAdaptada(comDados({ combate: {} }, { raio: 3 }), 'raio', [])).toBeNull();
        expect(resistenciaAdaptada(null, 'raio', [])).toBeNull();
    });
    it('N golpes x % por golpe', () => {
        expect(resistenciaAdaptada(comDados(base, { raio: 3 }), 'raio', []).percentual).toBe(30);
        expect(resistenciaAdaptada(comDados(base, { raio: 1 }), 'Raio', []).percentual).toBe(10);
    });
    it('trava no teto padrao 50 e no teto proprio', () => {
        expect(resistenciaAdaptada(comDados(base, { raio: 9 }), 'raio', []).percentual).toBe(50);
        expect(resistenciaAdaptada(comDados(fichaCom([ef(10), teto(100)]), { raio: 50 }), 'raio', []).percentual).toBe(100);
    });
    it('so conta o MESMO tipo: outro tipo nao tem resistencia', () => {
        expect(resistenciaAdaptada(comDados(base, { raio: 3 }), 'fogo', [])).toBeNull();
        expect(resistenciaAdaptada(comDados(base, { raio: 3 }), null, [])).toBeNull();
    });
    it('golpe sem elemento conta como Fisico', () => {
        expect(resistenciaAdaptada(comDados(base, { fisico: 2 }), null, []).percentual).toBe(20);
    });
    it('golpe com varios tipos: vale a maior resistencia, sem somar', () => {
        const f = comDados(base, { raio: 1, 'dano:cortante': 4, 'dano:magico': 2 });
        const r = resistenciaAdaptada(f, 'raio', ['cortante', 'magico']);
        expect(r.percentual).toBe(40);
        expect(r.tipo).toBe('dano:cortante');
    });
    it('golpes acumulados invalidos (negativo, texto, NaN) contam como zero', () => {
        expect(resistenciaAdaptada(comDados(base, { raio: -3 }), 'raio', [])).toBeNull();
        expect(resistenciaAdaptada(comDados(base, { raio: 'abc' }), 'raio', [])).toBeNull();
        expect(resistenciaAdaptada(comDados(base, { raio: NaN }), 'raio', [])).toBeNull();
    });
    it('nome traz o efeito e o rotulo do tipo', () => {
        expect(resistenciaAdaptada(comDados(base, { raio: 1 }), 'raio', []).nome).toBe('Conversao (Raio)');
        expect(resistenciaAdaptada(comDados(base, { fisico: 1 }), null, []).nome).toBe('Conversao (Físico)');
        expect(resistenciaAdaptada(comDados(base, { 'dano:cortante': 1 }), null, ['cortante']).nome).toBe('Conversao (Cortante)');
    });
    it('nao muta a lista de tipos nem a ficha recebida', () => {
        const f = comDados(base, { raio: 1 });
        const copia = JSON.stringify(f);
        const tipos = ['magico', 'cortante'];
        resistenciaAdaptada(f, 'raio', tipos);
        expect(JSON.stringify(f)).toBe(copia);
        expect(tipos).toEqual(['magico', 'cortante']);
    });
});

describe('listarAdaptacoes', () => {
    it('vazio sem dados; ignora tipos com zero golpes', () => {
        expect(listarAdaptacoes(fichaCom([ef(10)]))).toEqual([]);
        expect(listarAdaptacoes(null)).toEqual([]);
        expect(listarAdaptacoes(comDados(fichaCom([ef(10)]), { raio: 0, fogo: 1 })).map(a => a.tipo)).toEqual(['fogo']);
    });
    it('ordena por golpes e calcula % com teto', () => {
        const l = listarAdaptacoes(comDados(fichaCom([ef(10)]), { fogo: 1, raio: 9, 'dano:cortante': 2 }));
        expect(l.map(a => a.tipo)).toEqual(['raio', 'dano:cortante', 'fogo']);
        expect(l[0]).toMatchObject({ golpes: 9, percentual: 50, rotulo: 'Raio' });
    });
    it('sem o efeito (desligado) o acumulado aparece com 0%', () => {
        const l = listarAdaptacoes(comDados({ combate: {} }, { raio: 3 }));
        expect(l).toEqual([expect.objectContaining({ tipo: 'raio', golpes: 3, percentual: 0 })]);
    });
});

describe('atingidosPeloGolpe: quem foi atingido', () => {
    it('so entrada de dano', () => {
        expect(atingidosPeloGolpe(null, [])).toEqual([]);
        expect(atingidosPeloGolpe({ tipo: 'acerto', alvoNome: 'Heroi' }, [])).toEqual([]);
        expect(atingidosPeloGolpe(undefined, [])).toEqual([]);
    });
    it('alvosAplicados e alvoNome, sem repetir no Set final do Acerto', () => {
        const e = dano({ alvosAplicados: { a: 'Heroi', b: 'Aliado' }, alvoNome: 'Goblin' });
        expect(atingidosPeloGolpe(e, []).sort()).toEqual(['Aliado', 'Goblin', 'Heroi']);
    });
    it('ignora valores nao textuais e vazios', () => {
        const e = dano({ alvosAplicados: { a: 3, b: '', c: null, d: 'Goblin' }, alvoNome: 7 });
        expect(atingidosPeloGolpe(e, [])).toEqual(['Goblin']);
    });
    it('quem o Acerto atingiu (alvosArea com acertou)', () => {
        const acerto = { tipo: 'acerto', ts: 4000, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: true }, b: { nome: 'Aliado', acertou: false }, c: null } };
        const e = dano({ golpeAcertoTs: 4000, ts: 4100 });
        expect(atingidosPeloGolpe(e, [acerto, e])).toEqual(['Heroi']);
    });
    it('Acerto de outro autor ou de outro ts nao vale', () => {
        const e = dano({ golpeAcertoTs: 4000, ts: 4100 });
        const outroAutor = { tipo: 'acerto', ts: 4000, nome: 'Outro', alvosArea: { a: { nome: 'Heroi', acertou: true } } };
        const outroTs = { tipo: 'acerto', ts: 3999, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: true } } };
        expect(atingidosPeloGolpe(e, [outroAutor, outroTs, e])).toEqual([]);
    });
    it('Acerto com mais de 10 minutos nao conta; exatamente 10 min ainda conta', () => {
        const dezMin = 10 * 60 * 1000;
        const acerto = { tipo: 'acerto', ts: 1000, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: true } } };
        expect(atingidosPeloGolpe(dano({ golpeAcertoTs: 1000, ts: 1000 + dezMin + 1 }), [acerto])).toEqual([]);
        expect(atingidosPeloGolpe(dano({ golpeAcertoTs: 1000, ts: 1000 + dezMin }), [acerto])).toEqual(['Heroi']);
    });
    it('feed invalido nao quebra', () => {
        expect(atingidosPeloGolpe(dano({ alvoNome: 'Heroi' }), null)).toEqual(['Heroi']);
        expect(atingidosPeloGolpe(dano({ golpeAcertoTs: 1 }), undefined)).toEqual([]);
    });
    describe('formula livre (Manual)', () => {
        const manual = (extra = {}) => dano({ atributosUsados: 'Manual', golpeAcertoTs: 4000, ts: 4100, _chave: 'k2000', ...extra });
        const acerto = { tipo: 'acerto', ts: 4000, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: true } } };
        it('sem alvo proprio e sem Dano anterior do mesmo Acerto: usa o Acerto', () => {
            const e = manual();
            expect(atingidosPeloGolpe(e, [acerto, e])).toEqual(['Heroi']);
        });
        it('com alvo proprio: so o alvo escolhido, nao o do Acerto', () => {
            const e = manual({ alvoNome: 'Goblin' });
            expect(atingidosPeloGolpe(e, [acerto, e])).toEqual(['Goblin']);
        });
        it('o Acerto ja teve o Dano dele: o Manual nao atinge ninguem pelo Acerto', () => {
            const primeiro = dano({ nome: 'Vilao', golpeAcertoTs: 4000, ts: 4050, _chave: 'k1500' });
            const e = manual();
            expect(atingidosPeloGolpe(e, [acerto, primeiro, e])).toEqual([]);
        });
        it('Dano anterior de OUTRO autor nao bloqueia o Manual', () => {
            const outro = dano({ nome: 'Outro', golpeAcertoTs: 4000, _chave: 'k1500' });
            const e = manual();
            expect(atingidosPeloGolpe(e, [acerto, outro, e])).toEqual(['Heroi']);
        });
        it('Dano POSTERIOR do mesmo Acerto nao bloqueia o Manual (so o anterior)', () => {
            const depois = dano({ golpeAcertoTs: 4000, _chave: 'k2500' });
            const e = manual();
            expect(atingidosPeloGolpe(e, [acerto, e, depois])).toEqual(['Heroi']);
        });
    });
});

describe('golpesRecebidos: o que conta para um nome', () => {
    it('conta alvosAplicados e alvoNome; devolve chave, ts e tipos ordenado', () => {
        const a = dano({ _chave: 'k0020', alvoNome: 'Heroi', elemento: 'raio' });
        const b = dano({ _chave: 'k0010', alvosAplicados: { x: 'Heroi' }, tiposDano: ['cortante'] });
        const r = golpesRecebidos([a, b], ['k0020', 'k0010'], 'Heroi');
        expect(r.map(g => g.chave)).toEqual(['k0010', 'k0020']);
        expect(r[0].tipos).toEqual(['dano:cortante']);
        expect(r[1].tipos).toEqual(['raio']);
    });
    it('nao conta quem nao foi atingido, nem chaves fora da lista', () => {
        const a = dano({ alvoNome: 'Aliado' });
        const b = dano({ alvoNome: 'Heroi' });
        expect(golpesRecebidos([a, b], [a._chave], 'Heroi')).toEqual([]);
        expect(golpesRecebidos([a, b], [], 'Heroi')).toEqual([]);
    });
    it('dano em si mesmo nao conta (inclusive com caixa/espacos diferentes)', () => {
        const a = dano({ nome: 'Heroi', alvoNome: 'Heroi' });
        const b = dano({ nome: ' HEROI ', alvosAplicados: { x: 'Heroi' } });
        expect(golpesRecebidos([a, b], [a._chave, b._chave], 'Heroi')).toEqual([]);
    });
    it('nomes com caracteres sanitizados casam (Dr.Goblin == Dr_Goblin)', () => {
        const a = dano({ alvoNome: 'Dr.Goblin' });
        expect(golpesRecebidos([a], [a._chave], 'Dr_Goblin')).toHaveLength(1);
        const b = dano({ alvosAplicados: { x: 'Dr_Goblin' } });
        expect(golpesRecebidos([b], [b._chave], 'Dr.Goblin')).toHaveLength(1);
        const c = dano({ alvoNome: 'A/B#C$D[E]' });
        expect(golpesRecebidos([c], [c._chave], 'A_B_C_D_E_')).toHaveLength(1);
    });
    it('nome vazio nunca casa', () => {
        const a = dano({ alvoNome: '' });
        expect(golpesRecebidos([a], [a._chave], '')).toEqual([]);
    });
    it('golpe que errou (acertou:false no Acerto) nao conta', () => {
        const acerto = { tipo: 'acerto', ts: 4000, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: false } } };
        const e = dano({ golpeAcertoTs: 4000, ts: 4100 });
        expect(golpesRecebidos([acerto, e], [e._chave], 'Heroi')).toEqual([]);
    });
    it('golpe em area com varios atingidos conta para cada um', () => {
        const acerto = { tipo: 'acerto', ts: 4000, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: true }, b: { nome: 'Aliado', acertou: true } } };
        const e = dano({ golpeAcertoTs: 4000, ts: 4100 });
        expect(golpesRecebidos([acerto, e], [e._chave], 'Heroi')).toHaveLength(1);
        expect(golpesRecebidos([acerto, e], [e._chave], 'Aliado')).toHaveLength(1);
    });
    it('cada reuso (nova entrada de dano) conta como um golpe', () => {
        const acerto = { tipo: 'acerto', ts: 4000, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: true } } };
        const e1 = dano({ golpeAcertoTs: 4000, ts: 4100, _chave: 'k3001' });
        const e2 = dano({ golpeAcertoTs: 4000, ts: 4200, _chave: 'k3002' });
        expect(golpesRecebidos([acerto, e1, e2], ['k3001', 'k3002'], 'Heroi')).toHaveLength(2);
    });
    it('feed invalido nao quebra', () => {
        expect(golpesRecebidos(null, ['k1'], 'Heroi')).toEqual([]);
        expect(golpesRecebidos([null, undefined, 3], ['k1'], 'Heroi')).toEqual([]);
    });
});

describe('registrarGolpesRecebidos e marco', () => {
    const g = (chave, tipos = ['raio'], ts = 10) => ({ chave, ts, tipos });
    it('sem dados ou sem marco nao registra', () => {
        const f = fichaCom([ef(10)]);
        expect(registrarGolpesRecebidos(f, [g('k9')])).toBe(false);
        expect(f.combate.adaptacaoTipos).toBeUndefined();
        const f2 = { combate: { adaptacaoTipos: { golpes: {} } } };
        expect(registrarGolpesRecebidos(f2, [g('k9')])).toBe(false);
    });
    it('conta cada tipo do golpe, avanca marco e guarda o ultimo', () => {
        const f = { combate: { adaptacaoTipos: { marco: 'k0100' } } };
        expect(registrarGolpesRecebidos(f, [g('k0101', ['raio', 'dano:magico'], 77)])).toBe(true);
        expect(f.combate.adaptacaoTipos).toMatchObject({ marco: 'k0101', golpes: { raio: 1, 'dano:magico': 1 }, ultimo: { ts: 77, tipos: ['raio', 'dano:magico'] } });
    });
    it('o mesmo golpe nunca conta duas vezes (chave <= marco)', () => {
        const f = { combate: { adaptacaoTipos: { marco: 'k0100' } } };
        registrarGolpesRecebidos(f, [g('k0101')]);
        expect(registrarGolpesRecebidos(f, [g('k0101')])).toBe(false);
        expect(registrarGolpesRecebidos(f, [g('k0100'), g('k0050')])).toBe(false);
        expect(f.combate.adaptacaoTipos.golpes.raio).toBe(1);
    });
    it('varios golpes na mesma chamada contam um a um', () => {
        const f = { combate: { adaptacaoTipos: { marco: 'k0100' } } };
        registrarGolpesRecebidos(f, [g('k0101'), g('k0102'), g('k0103', ['fogo'])]);
        expect(f.combate.adaptacaoTipos.golpes).toEqual({ raio: 2, fogo: 1 });
        expect(f.combate.adaptacaoTipos.marco).toBe('k0103');
    });
    it('lista vazia, nula ou itens nulos nao mudam nada', () => {
        const f = { combate: { adaptacaoTipos: { marco: 'k0100' } } };
        expect(registrarGolpesRecebidos(f, [])).toBe(false);
        expect(registrarGolpesRecebidos(f, null)).toBe(false);
        expect(registrarGolpesRecebidos(f, [null, undefined])).toBe(false);
    });
    it('limite de 9999 golpes por tipo', () => {
        const f = { combate: { adaptacaoTipos: { marco: 'k0100', golpes: { raio: 9999 } } } };
        registrarGolpesRecebidos(f, [g('k0101')]);
        expect(f.combate.adaptacaoTipos.golpes.raio).toBe(9999);
    });
    it('marcarInicio cria combate e preserva o acumulado', () => {
        const f = {};
        marcarInicioDaAdaptacao(f, 'k5');
        expect(f.combate.adaptacaoTipos).toEqual({ marco: 'k5' });
        f.combate.adaptacaoTipos.golpes = { raio: 2 };
        marcarInicioDaAdaptacao(f, 'k9');
        expect(f.combate.adaptacaoTipos).toEqual({ marco: 'k9', golpes: { raio: 2 } });
    });
    it('zerar remove tudo e informa; sem dados devolve false', () => {
        const f = { combate: { adaptacaoTipos: { marco: 'k1', golpes: { raio: 1 } } } };
        expect(zerarAdaptacaoTipos(f)).toBe(true);
        expect(f.combate.adaptacaoTipos).toBeUndefined();
        expect(zerarAdaptacaoTipos(f)).toBe(false);
        expect(zerarAdaptacaoTipos({})).toBe(false);
        expect(zerarAdaptacaoTipos(null)).toBe(false);
    });
});

describe('fimDeLuta zera a adaptacao', () => {
    it('zera e informa o caminho combate/adaptacaoTipos', () => {
        const f = comDados(fichaCom([ef(10)]), { raio: 2 });
        const r = dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, { cenaId: 'c1', nome: 'Heroi' });
        expect(f.combate.adaptacaoTipos).toBeUndefined();
        expect(r.caminhos).toContain(CAMINHO_ADAPTACAO_TIPOS);
        expect(CAMINHO_ADAPTACAO_TIPOS).toBe('combate/adaptacaoTipos');
    });
    it('sem dados: nao inclui o caminho', () => {
        const f = fichaCom([ef(10)]);
        const r = dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, { cenaId: 'c1', nome: 'Heroi' });
        expect(r.caminhos).not.toContain(CAMINHO_ADAPTACAO_TIPOS);
    });
    it('outros eventos (turnoInicio) nao zeram', () => {
        const f = comDados(fichaCom([ef(10)]), { raio: 2 });
        dispararEventoNaFicha(f, { tipo: 'turnoInicio' }, { cenaId: 'c1', nome: 'Heroi' });
        expect(f.combate.adaptacaoTipos.golpes.raio).toBe(2);
    });
});

describe('fichaSemContarOGolpe', () => {
    const f = comDados(fichaCom([ef(10)]), { raio: 3, 'dano:magico': 1 }, { ultimo: { ts: 99, tipos: ['raio', 'dano:magico'] } });
    it('desconta 1 dos tipos do golpe com o mesmo ts, sem mutar o original', () => {
        const copia = JSON.stringify(f);
        const r = fichaSemContarOGolpe(f, { ts: 99 });
        expect(r.combate.adaptacaoTipos.golpes).toEqual({ raio: 2, 'dano:magico': 0 });
        expect(JSON.stringify(f)).toBe(copia);
    });
    it('ts diferente, sem golpe ou sem ultimo: devolve a mesma ficha', () => {
        expect(fichaSemContarOGolpe(f, { ts: 100 })).toBe(f);
        expect(fichaSemContarOGolpe(f, null)).toBe(f);
        expect(fichaSemContarOGolpe(f, {})).toBe(f);
        const semUltimo = comDados(fichaCom([ef(10)]), { raio: 3 });
        expect(fichaSemContarOGolpe(semUltimo, { ts: 99 })).toBe(semUltimo);
    });
    it('nunca fica negativo', () => {
        const g = comDados(fichaCom([ef(10)]), { raio: 0 }, { ultimo: { ts: 5, tipos: ['raio'] } });
        expect(fichaSemContarOGolpe(g, { ts: 5 }).combate.adaptacaoTipos.golpes.raio).toBe(0);
    });
    it('o golpe sendo recebido nao reduz a si mesmo; o seguinte sim', () => {
        const noDefesa = fichaSemContarOGolpe(f, { ts: 99 });
        expect(resistenciaAdaptada(noDefesa, 'raio', []).percentual).toBe(20);
        expect(resistenciaAdaptada(f, 'raio', []).percentual).toBe(30);
        expect(resistenciaAdaptada(fichaSemContarOGolpe(f, { ts: 120 }), 'raio', []).percentual).toBe(30);
    });
    it('com 1 golpe contado e ele mesmo sendo recebido, a resistencia some', () => {
        const g = comDados(fichaCom([ef(10)]), { raio: 1 }, { ultimo: { ts: 5, tipos: ['raio'] } });
        expect(resistenciaAdaptada(fichaSemContarOGolpe(g, { ts: 5 }), 'raio', [])).toBeNull();
    });
});

describe('getPassosReducaoDano com adaptacao', () => {
    const f = comDados(fichaCom([ef(10)]), { raio: 3 });
    it('inclui o passo "Conversao (Raio)" com origem adaptacao', () => {
        const passos = getPassosReducaoDano(f, 'raio', 'Raio');
        expect([...passos]).toEqual([{ nome: 'Conversao (Raio)', percentual: 30, origem: 'adaptacao' }]);
    });
    it('posicao: depois da Reducao da ficha e dos efeitos, antes da Afinidade', () => {
        const ficha = {
            ...f,
            reducoesDano: [{ id: 'a', nome: 'Armadura', percentual: 20, elementos: ['todos'], tipo: 'passiva' }],
            afinidades: { resistencias: ['raio'] },
            poderes: [{ id: 1, ativa: true, efeitos: [ef(10), { atributo: 'reducao_dano', propriedade: 'base', valor: 10, nome: 'Efeito', escopo: 'raio' }] }],
        };
        const nomes = getPassosReducaoDano(ficha, 'raio', 'Raio').map(p => p.nome);
        expect(nomes).toEqual(['Armadura', 'Efeito', 'Conversao (Raio)', 'RESISTENTE']);
    });
    it('sem golpes do tipo: nenhum passo', () => {
        expect(getPassosReducaoDano(f, 'fogo', 'Fogo')).toHaveLength(0);
    });
    it('Dano Verdadeiro ignora a adaptacao', () => {
        expect(getPassosReducaoDano(f, true, 'Raio')).toHaveLength(0);
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha: f }, 1000, 'raio', { verdadeiro: true }).final).toBe(1000);
    });
    it('tipo de dano que atravessa defesas energeticas (Necrotico) ignora a adaptacao e a lista como atravessada', () => {
        const passos = getPassosReducaoDano(f, 'raio', 'Raio', '', ['necrotico']);
        expect(passos.filter(p => p.origem === 'adaptacao')).toHaveLength(0);
        expect(passos.atravessadas).toContain('Conversao (Raio)');
    });
    it('reduzirDanoNoAlvo aplica a % ao dano', () => {
        const r = reduzirDanoNoAlvo({ isPersonagem: true, ficha: f }, 1000, 'raio');
        expect(r.final).toBe(700);
        expect(r.texto).toContain('Conversao (Raio)');
        expect(r.detalhe[0]).toMatchObject({ percentual: 30, antes: 1000, depois: 700 });
    });
    it('reduzirDanoNoAlvo: imunidade (100%) zera o dano', () => {
        const imune = comDados(fichaCom([ef(100), teto(100)]), { raio: 1 });
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha: imune }, 1000, 'raio').final).toBe(0);
    });
    it('Dominio Simples do atacante: resistencia comum some; imunidade vira Resistencia de 50%', () => {
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha: f }, 1000, 'raio', { dominioSimples: true }).final).toBe(1000);
        const imune = comDados(fichaCom([ef(100), teto(100)]), { raio: 1 });
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha: imune }, 1000, 'raio', { dominioSimples: true }).final).toBe(500);
    });
    it('golpe de outro tipo nao e reduzido', () => {
        expect(reduzirDanoNoAlvo({ isPersonagem: true, ficha: f }, 1000, 'fogo').final).toBe(1000);
    });
    it('adaptacao desligada (Poder desligado): sem passo, mesmo com golpes acumulados', () => {
        const off = comDados({ poderes: [{ id: 1, ativa: false, efeitos: [ef(10)] }], combate: {} }, { raio: 3 });
        expect(getPassosReducaoDano(off, 'raio', 'Raio')).toHaveLength(0);
    });
});

describe('cadastro do efeito', () => {
    it('grupo proprio com os dois atributos', () => {
        const grupo = ATRIBUTOS_AGRUPADOS.find(g => g.options.includes('adaptacao_tipo'));
        expect(grupo).toBeTruthy();
        expect(grupo.options).toEqual(['adaptacao_tipo', 'adaptacao_tipo_teto']);
        const outros = ATRIBUTOS_AGRUPADOS.filter(g => g !== grupo && g.options.some(o => o.startsWith('adaptacao_tipo')));
        expect(outros).toHaveLength(0);
    });
    it('so propriedade base', () => {
        expect(getPropriedadesDoAtributo('adaptacao_tipo')).toEqual(['base']);
        expect(getPropriedadesDoAtributo('adaptacao_tipo_teto')).toEqual(['base']);
    });
    it('nao escalam com o estagio', () => {
        const efs = [{ atributo: 'adaptacao_tipo', valor: 10 }, { atributo: 'adaptacao_tipo_teto', valor: 80 }, { atributo: 'forca', valor: 10 }];
        const r = escalarPorFator(efs, 3);
        expect(r[0].valor).toBe(10);
        expect(r[1].valor).toBe(80);
        expect(r[2].valor).toBe(30);
    });
});

describe('golpe cancelado e formatos de alvosAplicados', () => {
    it('golpe cancelado por contra-ataque (Acerto com cancelado:true, acertou:false) nao conta', () => {
        const acerto = { tipo: 'acerto', ts: 4000, nome: 'Vilao', golpeCancelado: 'Aliado', alvosArea: { a: { nome: 'Heroi', acertou: false, cancelado: true } } };
        const e = dano({ golpeAcertoTs: 4000, ts: 4100 });
        expect(golpesRecebidos([acerto, e], [e._chave], 'Heroi')).toEqual([]);
    });
    it('alvosAplicados como lista (array) tambem vale', () => {
        const e = dano({ alvosAplicados: ['Heroi', 'Aliado'] });
        expect(golpesRecebidos([e], [e._chave], 'Aliado')).toHaveLength(1);
    });
    it('Acerto + alvo aplicado do mesmo nome contam um unico golpe (sem duplicar)', () => {
        const acerto = { tipo: 'acerto', ts: 4000, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: true } } };
        const e = dano({ golpeAcertoTs: 4000, ts: 4100, alvosAplicados: { x: 'Heroi' } });
        expect(golpesRecebidos([acerto, e], [e._chave], 'Heroi')).toHaveLength(1);
    });
});

describe('fimDeLuta em ficha alheia: camposParaGravar', () => {
    it('o caminho combate/adaptacaoTipos vai como null (apaga no Firebase)', async () => {
        const { camposParaGravar } = await import('./gatilhosAplicar');
        const f = comDados(fichaCom([ef(10)]), { raio: 2 });
        const r = dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, { cenaId: 'c1', nome: 'Goblin' });
        const campos = camposParaGravar(f, r.caminhos);
        expect(campos).toHaveProperty('combate/adaptacaoTipos', null);
    });
});

describe('ficha malformada', () => {
    it('listas que chegam como objeto, texto ou número não derrubam a leitura do efeito', () => {
        ['x', 5, {}, null, undefined, [null, 3]].forEach((ruim) => {
            const ficha = { poderes: ruim, inventario: ruim, seresSelados: ruim, passivas: ruim, combate: { adaptacaoTipos: { marco: 'a', golpes: { raio: 2 } } } };
            expect(adaptacaoTipoDaFicha(ficha)).toBeNull();
            expect(resistenciaAdaptada(ficha, 'raio', [])).toBeNull();
        });
    });
});
