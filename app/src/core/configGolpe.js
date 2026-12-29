// ==========================================
// 🧩 Montagem das Habilidades e Técnicas de um golpe no formato de core/engine.js > calcularDano.
// Usada pelo Dano (components/combate/AtaqueFormContext.jsx) e pela simulação do "Sugerir HP" (core/sugerirHp.js).
// ==========================================
import { elementosInatosDaFicha } from './energiasDaFicha';
import { escalarEfeitosPorEstagio } from './estagios';
import { dadosLimitadosDaTecnica } from './limiteDados';
import { dadosPorAlvosAtingidos, dadosPorCustoExtra, dadosExtraDaFonte } from './danoDados';
import { getMargemCusto, limitarPercComoPoder, limitarPercCusto, podeConjurarComoPoder } from './custoPoder';
import { getNivelDominio, fatorCustoDominio } from './dominios';
import { energiaDaTecnica } from './energiaTecnica.js';

export const temFatores = (p) => !!p && !!p.statusFatores && typeof p.statusFatores === 'object' && Object.keys(p.statusFatores).length > 0;

const dadosExtraDaFicha = (p) => (Array.isArray(p.dadosExtra) ? p.dadosExtra : []);

// `atingidos` (opcional): quantos alvos o Acerto em Área acertou, para o `dadoPorAlvo` (core/danoDados.js).
// `custo` = custoDoGolpe(...).
const dadosCondicionais = (fonte, atingidos, custo) => [dadosPorAlvosAtingidos(fonte, atingidos), custo.dado].filter(Boolean);

// 🔋 Energia escolhida para a fonte neste golpe: `extra` = % acima do Custo mínimo, `pago` = quanto disso sai da energia (conjurando como
// Poder não se paga nada) e `dado` = os dados que esse extra soma (`dadoPorCusto`). Na Técnica, o dado respeita o limite do elemento.
export function custoDoGolpe(ficha, fonte, cfg = {}, { tecnica = false } = {}) {
    const { min, max } = getMargemCusto(fonte);
    const comoPoder = !!cfg.comoPoder && max > 0 && podeConjurarComoPoder(ficha, fonte);
    // ⇄ Técnica: a energia sai da regra de flexível/fixa (core/energiaTecnica.js); 'flexivel' nunca chega ao golpe como energia.
    const energia = tecnica ? energiaDaTecnica(ficha, fonte, cfg.energiaCombustao) : (cfg.energiaCombustao || (fonte && fonte.energiaCombustao) || 'mana');
    // Energia que a ficha não tem (Livre) não cobra nada: sem gasto, sem extra.
    const perc = comoPoder ? limitarPercComoPoder(fonte, cfg.percComoPoder) : (ficha && ficha[energia] ? limitarPercCusto(fonte, cfg.percCusto) : min);
    const extra = Math.max(0, perc - min);
    let maximo = Infinity;
    if (tecnica) {
        const base = dadosLimitadosDaTecnica(fonte, fonte.dadosExtraQtd, fonte.dadosExtraFaces || 20);
        if (base.limite) maximo = base.limite - (base.qtd || 0) * (base.faces || 20);
    }
    return { extra, pago: comoPoder ? 0 : extra, dado: dadosPorCustoExtra(fonte, extra, maximo) };
}

// Fonte sem dano próprio (sem dados nem fatores): os dados por alvo/energia entram sozinhos, sem trazer junto o Status padrão dela.
const soCondicional = (fonte, qtd, extrasProprios, condicionais) => condicionais.length > 0 && (Number(qtd) || 0) <= 0
    && dadosExtraDaFonte({ dadosExtra: extrasProprios }).length === 0 && !temFatores(fonte);

export function montarHabilidadesDoGolpe({ ficha: minhaFicha, poderes: poderesDoGolpe = [], magias: magiasDoGolpe = [], skillCfg = {}, dadosExtraDoPoder = dadosExtraDaFicha, atingidos = 0 }) {
    const elementosInatos = elementosInatosDaFicha(minhaFicha);

    const configHabilidades = poderesDoGolpe.map((p) => {
        const custo = custoDoGolpe(minhaFicha, p, skillCfg[p.id]);
        const condicionais = dadosCondicionais(p, atingidos, custo);
        const extras = [...condicionais, ...dadosExtraDoPoder(p)];
        return {
        id: p.id, nome: p.nome, dadosQtd: p.dadosQtd || 0, dadosFaces: p.dadosFaces || 20, custoPercentual: p.custoPercentual || 0,
        custoPercentualMax: p.custoPercentualMax, semComoPoder: !!p.semComoPoder,
        comoPoder: !!skillCfg[p.id]?.comoPoder, percComoPoder: skillCfg[p.id]?.percComoPoder,
        armaVinculada: p.armaVinculada || '', statusUsados: soCondicional(p, p.dadosQtd, dadosExtraDoPoder(p), condicionais) ? [] : skillCfg[p.id]?.statusUsados || p.statusUsados || (temFatores(p) ? [] : ['forca']),
        // 🎲 Fórmula de dano (core/danoDados.js): outros tipos de dado e N x atributo, só no dano.
        ...(extras.length > 0 ? { dadosExtra: extras } : {}),
        ...(custo.pago > 0 ? { custoExtra: custo.pago } : {}),
        ...(p.statusFatores && typeof p.statusFatores === 'object' && Object.keys(p.statusFatores).length > 0 ? { statusFatores: p.statusFatores } : {}),
        energiaCombustao: skillCfg[p.id]?.energiaCombustao || p.energiaCombustao || 'mana', efeitos: escalarEfeitosPorEstagio(p.efeitos, p),
        vertente: p.vertente || '', elemento: p.elemento || '' 
        };
    });

    const configMagias = magiasDoGolpe.map(m => {
        const efs = [];
        if (m.bonusTipo && m.bonusTipo !== 'nenhum') efs.push({ atributo: 'todos_status', propriedade: m.bonusTipo, valor: m.bonusValor });
        const isInato = elementosInatos.includes((m.elemento || 'Neutro').toLowerCase().trim());
        const fatorDom = isInato ? 1 : fatorCustoDominio(getNivelDominio(minhaFicha, m.elemento || 'Neutro'));
        // 🎲 Limite de dados do nível do elemento (core/limiteDados.js): passou do limite, os dados excedentes não rolam.
        const dadosM = dadosLimitadosDaTecnica(m, m.dadosExtraQtd, m.dadosExtraFaces || 20);
        
        const custo = custoDoGolpe(minhaFicha, m, skillCfg[m.id], { tecnica: true });
        const extrasM = dadosCondicionais(m, atingidos, custo);
        return {
            ...(extrasM.length > 0 ? { dadosExtra: extrasM } : {}),
            ...(custo.pago > 0 ? { custoExtra: custo.pago } : {}),
            // 🎚️ Domínio do elemento: o golpe drena só custo × fator (core/engine.js); o Custo cheio continua valendo para o Poder do golpe.
            ...(fatorDom < 1 ? { fatorCustoDominio: fatorDom } : {}),
            id: m.id, nome: m.nome, dadosQtd: dadosM.qtd, dadosFaces: dadosM.faces || 20, custoPercentual: m.custoValor || 0,
            custoPercentualMax: m.custoValorMax, semComoPoder: !!m.semComoPoder,
            comoPoder: !!skillCfg[m.id]?.comoPoder, percComoPoder: skillCfg[m.id]?.percComoPoder,
            armaVinculada: '', statusUsados: soCondicional(m, dadosM.qtd, [], extrasM) ? [] : skillCfg[m.id]?.statusUsados || m.statusUsados || ['inteligencia'],
            energiaCombustao: energiaDaTecnica(minhaFicha, m, skillCfg[m.id]?.energiaCombustao), efeitos: efs,
            vertente: isInato ? 'elemental' : 'magia', elemento: m.elemento || 'Neutro'
        };
    });

    return configHabilidades.concat(configMagias);
}
