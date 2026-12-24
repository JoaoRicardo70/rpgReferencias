import { describe, it, expect } from 'vitest';
import { aplicarAcoesNoRascunho, camposParaGravar } from './gatilhosAplicar';

const vital = (base, atual) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const ignora = [{ atributo: 'ignora_contrato', propriedade: 'base', valor: 1 }];
const ficha = (poderes, extra = {}) => ({
    iniciativa: 0, vida: vital(1000000, 1000), mana: vital(100000000, 1000), aura: vital(100000000, 1000), chakra: vital(100000000, 1000), corpo: vital(100000000, 1000),
    poderes, inventario: [], ataquesElementais: [], contadores: [], ...extra,
});
const P = (id, extra = {}) => ({ id, nome: `Poder ${id}`, ativa: false, grupoExclusivo: 'Posturas', ...extra });
const armada = () => ({ armaEspiritual: { nome: 'Lamina', contrato: true, acessoArma: true, equipada: true }, inventario: [{ id: 1, tipo: 'arma', nome: 'Espada', equipado: true }] });
const fazer = (f, acao) => aplicarAcoesNoRascunho(f, [acao], { nome: 'Heroi', cenaId: 'c1' });

describe('ligarPoder por gatilho', () => {
    it('grava o ativa de quem saiu, dispara poderDesligou dele e cita no texto', () => {
        const f = ficha([P('a'), P('b', {
            ativa: true,
            gatilhos: [{ id: 'g', nome: 'Saida', evento: { tipo: 'poderDesligou', poderId: 'b' }, acoes: [{ tipo: 'mensagem', texto: 'saiu-b' }] }],
        })]);
        const r = fazer(f, { tipo: 'ligarPoder', poderId: 'a' });
        expect(f.poderes.map(p => p.ativa)).toEqual([true, false]);
        expect(r.caminhos).toEqual(expect.arrayContaining(['poderes/0/ativa', 'poderes/1/ativa']));
        const campos = camposParaGravar(f, r.caminhos);
        expect(campos['poderes/1/ativa']).toBe(false);
        const textos = r.textos.join(' | ');
        expect(textos).toContain('(desligou Poder b)');
        expect(textos).toContain('saiu-b');
    });
    it('não cita o item secreto', () => {
        const f = ficha([P('a'), P('b', { ativa: true, secreta: true, nome: 'Segredo' })]);
        const r = fazer(f, { tipo: 'ligarPoder', poderId: 'a' });
        expect(f.poderes[1].ativa).toBe(false);
        expect(r.textos.join(' ')).not.toContain('Segredo');
        expect(r.textos.join(' ')).not.toContain('desligou');
    });
    it('grava o escudo e o bloqueio do que saiu', () => {
        const f = ficha([P('a'), P('b', { ativa: true, bloqueioDepois: { turnos: 1, energias: ['mana'] } })], { escudos: [{ id: 'e', nome: 'E', valor: 5, tipo: 'escudo', poderId: 'b' }] });
        const r = fazer(f, { tipo: 'ligarPoder', poderId: 'a' });
        expect(r.caminhos).toEqual(expect.arrayContaining(['escudos', 'combate/bloqueios']));
        expect(camposParaGravar(f, r.caminhos).escudos).toBeNull();
    });
    it('sair quem ignorava o contrato grava o equipado da arma', () => {
        const f = ficha([P('a'), P('b', { ativa: true, efeitos: ignora })], armada());
        const r = fazer(f, { tipo: 'ligarPoder', poderId: 'a' });
        expect(f.inventario[0].equipado).toBe(false);
        expect(camposParaGravar(f, r.caminhos)['inventario/0/equipado']).toBe(false);
    });
});

describe('desligarPoder por gatilho', () => {
    it('grava inventario/i/equipado quando o contrato volta', () => {
        const f = ficha([P('c', { ativa: true, efeitos: ignora })], armada());
        const r = fazer(f, { tipo: 'desligarPoder', poderId: 'c' });
        expect(f.inventario[0].equipado).toBe(false);
        expect(r.caminhos).toContain('inventario/0/equipado');
        expect(camposParaGravar(f, r.caminhos)['inventario/0/equipado']).toBe(false);
    });
    it('sem contrato nada do inventário é gravado', () => {
        const f = ficha([P('c', { ativa: true })], { inventario: [{ id: 1, tipo: 'arma', equipado: true }] });
        const r = fazer(f, { tipo: 'desligarPoder', poderId: 'c' });
        expect(r.caminhos.filter(c => c.startsWith('inventario'))).toEqual([]);
    });
    it('Técnica desequipada na cascata entra nos caminhos', () => {
        const f = ficha([P('c', { ativa: true })], { ataquesElementais: [{ id: 't', nome: 'T', equipado: true, requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 'c' } }] }] });
        const r = fazer(f, { tipo: 'desligarPoder', poderId: 'c' });
        expect(r.caminhos).toContain('ataquesElementais/0/equipado');
    });
});
