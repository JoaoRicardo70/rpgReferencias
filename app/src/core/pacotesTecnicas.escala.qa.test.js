import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { PACOTES_TECNICAS, tecnicasDoPacote, modelosDesatualizados, itemParaModelo } from './pacotesTecnicas';
import { montarModelo } from './modelosCapacidade';
import { custoPadraoDaTecnica } from './custoPadrao';
import { getNivelLimiteDados } from './limiteDados';

const pacote = PACOTES_TECNICAS[0];
const brutos = pacote.bruto;
const tecnicas = tecnicasDoPacote(pacote);
const dado = (q, f) => `${q}d${f}`;

// Transcrição anterior ao reescalonamento, fora do repositório: sem ela, as comparações são puladas.
const CAMINHO = '/tmp/transc/natsuElementos.original.json';
const originais = fs.existsSync(CAMINHO) ? JSON.parse(fs.readFileSync(CAMINHO, 'utf8')).ataquesElementais : null;

describe('pacote reescalonado', () => {
    it('técnicas e pacote bruto estão alinhados', () => {
        expect(tecnicas.map(t => t.nome)).toEqual(brutos.map(t => t.nome));
    });
    it('toda técnica de dano (não suporte) respeita o teto do nível por golpe', () => {
        const acima = tecnicas.filter(t => t.tipoMecanica !== 'suporte').filter((t) => {
            const n = getNivelLimiteDados(t.elemento);
            return n && t.dadosExtraQtd * t.dadosExtraFaces > n.limite;
        });
        expect(acima.map(t => t.nome)).toEqual([]);
    });
    it('o JSON bruto não depende do corte do importador para caber no teto', () => {
        for (const [i, b] of brutos.entries()) {
            expect([b.nome, tecnicas[i].dadosExtraQtd]).toEqual([b.nome, b.danoQtd]);
        }
    });
    it.skipIf(!originais)('nunca fica abaixo dos dados da ficha original', () => {
        expect(originais).toHaveLength(brutos.length);
        brutos.forEach((b, i) => {
            const o = originais[i];
            expect(b.nome).toBe(o.nome);
            expect([b.nome, b.danoQtd * b.danoFaces >= o.danoQtd * o.danoFaces]).toEqual([b.nome, true]);
        });
    });
    it.skipIf(!originais)('suporte mantém os dados', () => {
        const suportes = brutos.map((b, i) => [b, originais[i]]).filter(([b]) => b.tipoMecanica === 'suporte');
        expect(suportes.length).toBeGreaterThan(0);
        for (const [b, o] of suportes) expect([b.nome, b.danoQtd, b.danoFaces]).toEqual([o.nome, o.danoQtd, o.danoFaces]);
    });
    it('o dado antigo ("na ficha era NdM") não sobra na descrição nem nas notas', () => {
        let comNota = 0;
        for (const t of tecnicas) {
            const m = /na ficha era (\d+d\d+)/.exec(t.notasIA || '');
            if (!m) continue;
            comNota++;
            const antigo = new RegExp(`(?<!\\d)${m[1]}(?!\\d)`);
            const resto = t.notasIA.split('\n').filter(l => !l.includes('na ficha era')).join('\n');
            expect([t.nome, antigo.test(t.descricao), antigo.test(resto)]).toEqual([t.nome, false, false]);
            expect(m[1]).not.toBe(dado(t.dadosExtraQtd, t.dadosExtraFaces));
        }
        expect(comNota).toBeGreaterThan(0);
    });
});

describe('vários golpes', () => {
    const multi = brutos.map((b, i) => ({ b, t: tecnicas[i] })).filter(({ b }) => Number(b.golpes) > 1);
    it('há itens com golpes', () => expect(multi.length).toBeGreaterThan(0));
    it('custo manual = padrão calculado pelo total dos dados', () => {
        for (const { b, t } of multi) {
            const p = custoPadraoDaTecnica({ ...t, dadosExtraQtd: Math.round(t.dadosExtraQtd * b.golpes) });
            expect([t.nome, t.custoManual, t.custoValor]).toEqual([t.nome, true, p.custo]);
            expect(t.notasIA).toContain(`Custo pelo total dos golpes (${b.golpes}x): ${p.custo}%.`);
        }
    });
});

describe('modelosDesatualizados', () => {
    const criar = () => tecnicas.reduce((mapa, t, i) => {
        const m = montarModelo({ item: itemParaModelo(t), tipo: 'tecnica', modelos: mapa, agora: 1000 + i });
        expect(m.ok).toBe(true);
        return { ...mapa, [m.modelo.id]: m.modelo };
    }, {});
    const mapa = criar();
    const idDe = (nome) => Object.values(mapa).find(m => m.item.nome === nome).id;
    const alterar = (nome, campos) => {
        const id = idDe(nome);
        return { ...mapa, [id]: { ...mapa[id], item: { ...mapa[id].item, ...campos } } };
    };

    it('[] logo depois de criar os modelos do pacote', () => {
        expect(modelosDesatualizados(tecnicas, mapa).map(d => d.tecnica.nome)).toEqual([]);
    });
    it.each([['dadosExtraQtd', 1], ['dadosExtraFaces', 4], ['custoValor', 99], ['elemento', 'Fogo'], ['descricao', 'editada']])('sinaliza modelo com %s diferente', (campo, valor) => {
        const alvo = tecnicas.find(t => t.nome === 'Akatsuki');
        const r = modelosDesatualizados(tecnicas, alterar(alvo.nome, { [campo]: valor }));
        expect(r.map(d => d.tecnica.nome)).toEqual(['Akatsuki']);
        expect(r[0].modelo.id).toBe(idDe('Akatsuki'));
    });
    it('ignora modelos de poder e técnicas sem modelo', () => {
        const poder = { mod_1: { id: 'mod_1', tipo: 'poder', item: { nome: 'Akatsuki', categoria: 'habilidade' } } };
        expect(modelosDesatualizados(tecnicas, poder)).toEqual([]);
        expect(modelosDesatualizados(tecnicas, {})).toEqual([]);
        expect(modelosDesatualizados(tecnicas, null)).toEqual([]);
        expect(modelosDesatualizados(null, mapa)).toEqual([]);
    });
    it('atualizar com `anterior` mantém id e criadoEm e deixa em dia', () => {
        const velho = alterar('Akatsuki', { dadosExtraQtd: 5 });
        const [{ tecnica, modelo }] = modelosDesatualizados(tecnicas, velho);
        const m = montarModelo({ item: itemParaModelo(tecnica), tipo: 'tecnica', modelos: velho, anterior: modelo, agora: 9999 });
        expect(m.ok).toBe(true);
        expect(m.modelo).toMatchObject({ id: modelo.id, criadoEm: modelo.criadoEm, atualizadoEm: 9999 });
        expect(modelosDesatualizados(tecnicas, { ...velho, [m.modelo.id]: m.modelo })).toEqual([]);
    });
});
