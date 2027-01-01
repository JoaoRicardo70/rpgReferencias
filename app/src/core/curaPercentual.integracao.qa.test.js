import { describe, it, expect } from 'vitest';
import { normalizarSuporte } from './suporte';
import { normalizarBuff, descreverBuff } from './combos';
import { normalizarEfeitoEntropia, descreverEfeitoEntropia } from './entropia';
import { normalizarPoder } from './sextaFeiraCriacao';
import { resumirEfeitoParaCartao } from './efeitoResumo';
import { completarRascunho, rascunhoDoPoder, rascunhoDifere, rascunhoTemAlteracao } from './rascunhoPoder';
import { PACOTES_PODERES, poderesDoPacote, efeitosQueFaltam, adicionarPoderesNaFicha } from './pacotesPoderes';

const antigo = (valor, extra = {}) => ({ nome: 'Cura', atributo: 'vida', propriedade: 'efetividade_cura', valor, ...extra });
const novo = (valor) => ({ nome: 'Cura', atributo: 'vida', propriedade: 'cura_percentual', valor });

describe('validadores convertem o formato antigo', () => {
    it('normalizarSuporte mantém o buff como cura_percentual', () => {
        const s = normalizarSuporte({ buffs: [antigo(3)] });
        expect(s.buffs).toHaveLength(1);
        expect(s.buffs[0]).toMatchObject({ propriedade: 'cura_percentual', valor: 300 });
    });
    it('normalizarBuff / descreverBuff', () => {
        const b = normalizarBuff(antigo(3));
        expect(b).toMatchObject({ propriedade: 'cura_percentual', valor: 300 });
        expect(descreverBuff(b)).toBe('cura +300% (x4)');
    });
    it('normalizarEfeitoEntropia / descreverEfeitoEntropia', () => {
        const e = normalizarEfeitoEntropia(antigo('3'));
        expect(e).toMatchObject({ propriedade: 'cura_percentual', valor: 300 });
        expect(descreverEfeitoEntropia(e)).toBe('cura +300% (x4)');
    });
    it('normalizarPoder converte em vez de virar base', () => {
        const r = normalizarPoder({ nome: 'X', efeitos: [antigo(31)], efeitosPassivos: [antigo(0.5)] });
        const obj = r.objeto || r;
        expect(obj.efeitos[0]).toMatchObject({ propriedade: 'cura_percentual', valor: '3100' });
        expect(obj.efeitosPassivos[0]).toMatchObject({ propriedade: 'cura_percentual', valor: '50' });
    });
    it('resumo do cartão igual nos dois formatos', () => {
        expect(resumirEfeitoParaCartao(antigo(31))).toBe('[CURA] +3.100% (x32)');
        expect(resumirEfeitoParaCartao(novo(3100))).toBe('[CURA] +3.100% (x32)');
    });
});

describe('rascunho de poder antigo', () => {
    const poder = () => ({ id: 7, nome: 'Velho', efeitos: [antigo(31)], efeitosPassivos: [antigo(0.5)] });
    it('abre em cura_percentual', () => {
        const r = completarRascunho(rascunhoDoPoder(poder(), []));
        expect(r.efeitos[0]).toMatchObject({ propriedade: 'cura_percentual', valor: 3100 });
        expect(r.efeitosPassivos[0]).toMatchObject({ propriedade: 'cura_percentual', valor: 50 });
    });
    it('sem mexer, não há alteração', () => {
        const p = poder();
        const original = rascunhoDoPoder(p, []);
        for (const r of [original, completarRascunho(original)]) {
            expect(rascunhoDifere(r, rascunhoDoPoder(p, []))).toBe(false);
            expect(rascunhoTemAlteracao(r, [p], [])).toBe(false);
        }
    });
    it('mudar o valor conta como alteração', () => {
        const p = poder();
        const r = completarRascunho(rascunhoDoPoder(p, []));
        r.efeitos = [{ ...r.efeitos[0], valor: 300 }];
        expect(rascunhoTemAlteracao(r, [p], [])).toBe(true);
    });
});

describe('pacotes', () => {
    const verde = () => poderesDoPacote(PACOTES_PODERES[0]).find(p => p.nome === 'Fênix Verde');
    const curas = (p) => [...(p.efeitos || []), ...(p.efeitosPassivos || [])].filter(e => /cura/.test(e.propriedade));
    it('Fênix Verde do pacote tem cura_percentual 3100', () => {
        expect(curas(verde())).toHaveLength(1);
        expect(curas(verde())[0].propriedade).toBe('cura_percentual');
        expect(Number(curas(verde())[0].valor)).toBe(3100);
    });
    it.each(['efeitos', 'efeitosPassivos'])('quem tem o antigo 31 em %s (outro nome) não ganha outro', (lista) => {
        const naFicha = { id: 1, nome: 'Fênix Verde', descricao: 'minha', [lista]: [antigo(31, { nome: 'Minha cura' })] };
        const faltam = efeitosQueFaltam(naFicha, verde());
        expect(curas(faltam)).toHaveLength(0);
        const ficha = { poderes: [JSON.parse(JSON.stringify(naFicha))] };
        adicionarPoderesNaFicha(ficha, [verde()]);
        expect(curas(ficha.poderes[0])).toHaveLength(1);
        expect(curas(ficha.poderes[0])[0]).toMatchObject({ propriedade: 'efetividade_cura', valor: 31 });
    });
    it('controle: sem cura na ficha, recebe a do pacote', () => {
        const faltam = efeitosQueFaltam({ id: 1, nome: 'Fênix Verde' }, verde());
        expect(curas(faltam)).toHaveLength(1);
    });
});
