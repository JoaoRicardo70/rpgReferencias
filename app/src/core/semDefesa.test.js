import { describe, it, expect } from 'vitest';
import { aplicarSemDefesa, ignoraADefesa, lerSemDefesa, semDefesaDoGolpe, textoSemDefesa } from './semDefesa.js';
import { temAcertoAutomatico } from './efeitosCondicionais.js';
import { normalizarItem, normalizarMagia, normalizarPoder, descreverExtrasProposta } from './sextaFeiraCriacao.js';
import { rascunhoDoPoder } from './rascunhoPoder.js';
import { blocosDaTecnica, blocosDoItem, blocosDoPoder } from './fichaTecnica.js';

const contra = (tipoDefesa) => ({ tipoDefesa });
const golpe = (extra) => ({ id: 'p', nome: 'Golpe', ativa: true, efeitos: [], ...extra });

describe('Indesviável e Imbloqueável', () => {
    it('Habilidade ligada: acerta só a defesa marcada', () => {
        const f = { poderes: [golpe({ indesviavel: true })] };
        expect(temAcertoAutomatico(f, contra('evasiva'))).toBe(true);
        expect(temAcertoAutomatico(f, contra('resistencia'))).toBe(false);
        expect(temAcertoAutomatico(f)).toBe(false);
        expect(temAcertoAutomatico({ poderes: [golpe({ indesviavel: true, ativa: false })] }, contra('evasiva'))).toBe(false);
    });
    it('as duas marcas: sempre acerta, mesmo sem saber a defesa', () => {
        const f = { poderes: [golpe({ indesviavel: true, imbloqueavel: true })] };
        [contra('evasiva'), contra('resistencia'), null].forEach(a => expect(temAcertoAutomatico(f, a)).toBe(true));
    });
    it('Técnica e arma equipadas contam; desequipadas, de suporte ou outro item não', () => {
        const t = { id: 't', nome: 'Raio', equipado: true, imbloqueavel: true };
        const a = { id: 'a', nome: 'Lança', tipo: 'arma', equipado: true, indesviavel: true };
        expect(semDefesaDoGolpe({ ataquesElementais: [t], inventario: [a] })).toEqual({ indesviavel: true, imbloqueavel: true });
        expect(semDefesaDoGolpe({ ataquesElementais: [{ ...t, equipado: false }], inventario: [{ ...a, equipado: false }] })).toEqual({});
        expect(semDefesaDoGolpe({ ataquesElementais: [{ ...t, tipoMecanica: 'suporte' }], inventario: [{ ...a, tipo: 'armadura' }] })).toEqual({});
    });
    it('as caixas do golpe da vez valem sem nada na ficha', () => {
        expect(temAcertoAutomatico({}, contra('resistencia'), { semDefesa: { imbloqueavel: true } })).toBe(true);
        expect(ignoraADefesa({}, 'evasiva', { imbloqueavel: true })).toBe(false);
        expect(ignoraADefesa(null, 'evasiva')).toBe(false);
    });
    it('grava só o que está marcado', () => {
        expect(lerSemDefesa({ indesviavel: 'sim', imbloqueavel: true })).toEqual({ imbloqueavel: true });
        expect(aplicarSemDefesa({ nome: 'x', indesviavel: true }, {})).toEqual({ nome: 'x' });
        expect(textoSemDefesa({ indesviavel: true, imbloqueavel: true })).toBe('Indesviável e Imbloqueável');
    });
    it('Sexta-Feira cria, o formulário abre e o cartão mostra', () => {
        const p = normalizarPoder({ nome: 'X', categoria: 'habilidade', indesviavel: true }).objeto;
        expect(p.indesviavel).toBe(true);
        expect(p).not.toHaveProperty('imbloqueavel');
        expect(descreverExtrasProposta(p)).toContain('🎯 Indesviável');
        expect(rascunhoDoPoder(p).semDefesa).toEqual({ indesviavel: true });
        const m = normalizarMagia({ nome: 'X', elemento: 'Raio', imbloqueavel: 'true' }).objeto;
        expect(m.imbloqueavel).toBe(true);
        expect(normalizarItem({ nome: 'X', tipo: 'arma', indesviavel: true }).objeto.indesviavel).toBe(true);
        expect(normalizarItem({ nome: 'X', tipo: 'armadura', indesviavel: true }).objeto.indesviavel).toBeUndefined();
        [blocosDoPoder(p), blocosDoItem({ tipo: 'arma', indesviavel: true })].forEach(b => expect(b.find(x => x.rotulo === 'Defesa').valor).toBe('Indesviável'));
        expect(blocosDaTecnica(m).find(x => x.rotulo === 'Defesa').valor).toBe('Imbloqueável');
    });
});
